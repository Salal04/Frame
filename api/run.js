// GET  → the signed-in user's assigned backend. POST → start its GitHub workflow (never anyone else's).
// Needs env TOKEN_KEY (same value as in the admin panel). GITHUB_TOKEN is the optional fallback token.
import crypto from 'node:crypto'
import { sql } from './_db.js'
import { readCookie, unseal, sameSite } from './_session.js'
import { planOf, used } from './_quota.js'

const WORKFLOW = 'frame-ai.yml'
function openToken(sealed) {
  if (!process.env.TOKEN_KEY) throw new Error('TOKEN_KEY missing')
  const b = Buffer.from(sealed, 'base64')
  const d = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update('github-token:' + process.env.TOKEN_KEY).digest(), b.subarray(0, 12))
  d.setAuthTag(b.subarray(12, 28))
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
}
const github = (repo, token) => async (path, init = {}) => {
  const r = await fetch(`https://api.github.com/repos/${repo}${path}`, { ...init, signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } })
  if (!r.ok) throw new Error(`GitHub ${r.status}`)
  return r
}
// GitHub itself is the truth about whether the backend is busy (scheduled and admin runs included)
async function isBusy(call) {
  const { workflow_runs } = await (await call(`/actions/workflows/${WORKFLOW}/runs?per_page=10`)).json()
  return workflow_runs.some(r => r.status !== 'completed')
}
async function dispatch(call) {
  const { default_branch: ref } = await (await call('')).json()
  const { state } = await (await call(`/actions/workflows/${WORKFLOW}`)).json()
  if (state === 'disabled_inactivity') await call(`/actions/workflows/${WORKFLOW}/enable`, { method: 'PUT' })
  await call(`/actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: JSON.stringify({ ref }) })
}
const tokenOf = b => {
  const t = b.github_token ? openToken(b.github_token) : process.env.GITHUB_TOKEN
  if (!t) throw new Error('GitHub token not set')
  return t
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'GET or POST only' })
  let uid
  try { uid = JSON.parse(unseal(readCookie(req))).uid } catch { return res.status(401).json({ error: 'Please sign in again' }) }
  const [b] = await sql`select b.id, b.github_repo, b.github_token, b.blocked, b.last_run_at from users u
    join backends b on b.id = u.backend_id where u.id = ${uid ?? 0} and u.status = 'active'`
  const info = b && { ready: !b.blocked && !!b.github_repo, paused: b.blocked, last_run_at: b.last_run_at }
  if (req.method === 'GET') {
    let running = false
    if (info?.ready) try { running = await isBusy(github(b.github_repo, tokenOf(b))) } catch (e) { console.error(e.message) }
    const p = await planOf(uid ?? 0)
    const plan = p && { name: p.name, expires: p.plan_expires, bonus: p.bonus, max_minutes: p.max_minutes, rows: [
      ['Videos built today', (await used(uid, 'build')).day, p.daily_builds], ['Videos built this month', (await used(uid, 'build')).month, p.monthly_builds],
      ['Videos added today', (await used(uid, 'add')).day, p.daily_adds], ['Uploads scheduled today', (await used(uid, 'upload')).day, p.daily_uploads]] }
    return res.status(200).json({ backend: info ? { ...info, running } : null, plan })
  }

  if (!sameSite(req)) return res.status(403).json({ error: 'Origin not allowed' })
  if (!info?.ready) return res.status(409).json({ error: 'No working backend is assigned to you. Ask the admin.' })
  const p = await planOf(uid), today = (await used(uid, 'build')), [{ open }] = await sql`select count(*)::int as open from usage where user_id=${uid} and kind='build' and not done`
  const spent = p && ((p.daily_builds !== null && today.day >= p.daily_builds) || (p.monthly_builds !== null && today.month >= p.monthly_builds))
  if (spent && !p.bonus && !open) return res.status(429).json({ error: `Your ${p.name} plan limit is used up. Try later or ask the admin to upgrade.` })
  let call
  try {
    call = github(b.github_repo, tokenOf(b))
    if (await isBusy(call)) return res.status(409).json({ error: 'This backend is already running (shared with other users). Try again when it finishes.' })
  } catch (e) {
    console.error('run check failed', e.message)
    return res.status(502).json({ error: 'Could not reach the backend. Ask the admin to check its GitHub token.' })
  }
  // one start every 2 minutes, claimed in one statement so two clicks cannot both pass
  const [claimed] = await sql`update backends set last_run_at = now(), last_run_note = 'starting (by user)', run_user = ${uid}, run_user_at = now()
    where id = ${b.id} and (last_run_at is null or last_run_at < now() - interval '2 minutes') returning id`
  if (!claimed) return res.status(429).json({ error: 'A run was just started on this backend. Wait 2 minutes.' })
  try { await dispatch(call) }
  catch (e) {
    console.error('run failed', e.message)
    await sql`update backends set last_run_note = ${'failed (by user): ' + e.message}, run_user = null where id = ${b.id}`
    return res.status(502).json({ error: 'Could not start the backend. The admin can see the reason.' })
  }
  await sql`update backends set last_run_note = 'started (by user)' where id = ${b.id}`
  await sql`insert into events(user_id, type) values(${uid}, 'run_started')`
  res.status(200).json({ ok: true })
}
