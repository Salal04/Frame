import { sql } from './_db.js'
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const cid = process.env.GOOGLE_CLIENT_ID
  if (req.method !== 'POST') return res.status(200).json({ cid })
  const { credential = '', note = '' } = req.body || {}
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential))
  const p = r.ok ? await r.json() : null
  if (!p || p.aud !== cid || p.email_verified !== 'true') return res.status(401).json({ error: 'Google sign-in failed' })
  const email = p.email.toLowerCase()
  const [created] = await sql`insert into users(email, google_sub, name, status, request_note, requested_at)
    values(${email}, ${p.sub}, ${p.name || null}, 'requested', ${String(note).slice(0, 300)}, now()) on conflict do nothing returning id`
  if (created) await sql`insert into events(user_id, type) values(${created.id}, 'access_requested')`
  const [u] = await sql`select u.status, u.reject_reason, u.requested_at, u.backend_id, b.blocked from users u
    left join backends b on b.id = u.backend_id where u.email = ${email} and (u.google_sub is null or u.google_sub = ${p.sub})`
  if (!u) return res.status(403).json({ error: 'Account mismatch' })
  res.status(200).json({ email, status: u.status, reason: u.reject_reason, at: u.requested_at, backend: !!u.backend_id, paused: !!u.blocked })
}
