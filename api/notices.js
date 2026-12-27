// The signed-in user's account state and messages from the admin.
import { sql } from './_db.js'
import { readCookie, unseal, sameSite } from './_session.js'
import { planOf } from './_quota.js'
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  let uid
  try { uid = JSON.parse(unseal(readCookie(req))).uid } catch { return res.status(401).end() }
  if (req.method === 'POST') {
    if (!sameSite(req)) return res.status(403).end()
    await sql`update users set consent_at = coalesce(consent_at, now()), logs_consent_at = now() where id = ${uid} and status = 'active'`
  }
  const [u] = await sql`select u.email, u.name, u.status, u.consent_at, u.logs_consent_at, u.backend_id, b.blocked from users u
    left join backends b on b.id = u.backend_id where u.id = ${uid ?? 0}`
  if (!u) return res.status(401).end()
  const notices = await sql`select id, kind, body, at, user_id is null as everyone from notices where user_id = ${uid} or user_id is null order by at desc limit 30`
  const p = await planOf(uid)
  res.status(200).json({ consent: u.status !== 'active' || (!!u.consent_at && !!u.logs_consent_at), notices,
    account: { email: u.email, name: u.name, status: u.status, backend: !!u.backend_id, paused: !!u.blocked, plan: p?.name, expires: p?.plan_expires, bonus: p?.bonus } })
}
