import { sql } from './_db.js'
import { readCookie, unseal, sameSite } from './_session.js'
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  let uid
  try { uid = JSON.parse(unseal(readCookie(req))).uid } catch { return res.status(401).end() }
  if (req.method === 'POST') {
    if (!sameSite(req)) return res.status(403).end()
    await sql`update users set consent_at = coalesce(consent_at, now()), logs_consent_at = now() where id = ${uid}`
  }
  const [u] = await sql`select consent_at, logs_consent_at from users where id = ${uid} and status = 'active'`
  if (!u) return res.status(401).end()
  const notices = await sql`select id, kind, body from notices where user_id = ${uid} or user_id is null order by at desc limit 5`
  res.status(200).json({ consent: !!u.consent_at && !!u.logs_consent_at, notices })
}
