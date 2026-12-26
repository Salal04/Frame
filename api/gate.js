// The backend's own API. Auth: the backend's secret key.
// GET  → may I run? (kept for gate.py)
// POST {action:'jobs'}  → the users to work for, with their Drive login
// POST {action:'claim'|'done'|'release', userId, key} → plan limit bookkeeping
import crypto from 'node:crypto'
import { sql } from './_db.js'
import { unseal, body } from './_session.js'
import { planOf, claim, finish, release } from './_quota.js'
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const key = (req.headers.authorization || '').replace(/^Bearer /, '')
  const hash = crypto.createHash('sha256').update(key).digest('hex')
  const [b] = await sql`select id, run_user, run_user_at > now() - interval '15 minutes' as fresh from backends where key_hash = ${hash} and not blocked`
  const users = b ? await sql`select id, email, refresh_token from users where backend_id = ${b.id} and status = 'active'
    order by (select max(at) from usage where usage.user_id = users.id and kind = 'build') asc nulls first, id` : []
  if (!users.length) return res.status(403).json({ error: 'blocked' })
  if (req.method === 'GET') return res.status(200).json({ emails: users.map(u => u.email) })

  const q = body(req)
  if (q.action === 'jobs') {
    // a user who pressed Run gets only their own work done; scheduled and admin runs serve everyone, longest waiting first
    const only = b.fresh && users.find(u => u.id === b.run_user)
    await sql`update backends set run_user = null where id = ${b.id}`
    const jobs = []
    for (const u of only ? [only] : users) {
      if (!u.refresh_token) continue
      let refresh_token
      try { refresh_token = unseal(u.refresh_token) } catch { continue }
      jobs.push({ id: u.id, refresh_token, max_minutes: (await planOf(u.id))?.max_minutes ?? null })
    }
    return res.status(200).json({ users: jobs, shared: users.length > 1 })
  }
  const u = users.find(x => x.id === q.userId), k = String(q.key || '').slice(0, 100)
  if (!u || !k) return res.status(400).json({ error: 'Bad request' })
  if (q.action === 'claim') return res.status(200).json(await claim(u.id, 'build', k))
  if (q.action === 'done') await finish(u.id, k)
  else if (q.action === 'release') await release(u.id, k)
  else return res.status(400).json({ error: 'Unknown action' })
  res.status(200).json({ ok: true })
}
