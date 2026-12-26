// Identity comes from the sealed cookie session.js sets after a real Google sign-in.
import { sql } from './_db.js'
import { unseal, sameSite } from './_session.js'
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  let p
  try { p = JSON.parse(unseal((req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith('frame_req=')).slice(10))) } catch { return res.status(200).json({ known: false }) }
  if (req.method === 'POST') {
    if (!sameSite(req)) return res.status(403).end()
    const [c] = await sql`insert into users(email, google_sub, name, status, requested_at)
      values(${p.email}, ${p.sub}, ${p.name}, 'requested', now()) on conflict do nothing returning id`
    if (c) await sql`insert into events(user_id, type) values(${c.id}, 'access_requested')`
  }
  const [u] = await sql`select u.status, u.reject_reason, u.backend_id, b.blocked from users u
    left join backends b on b.id = u.backend_id where u.email = ${p.email}`
  res.status(200).json({ known: true, email: p.email, status: u?.status || 'new', reason: u?.reject_reason, backend: !!u?.backend_id, paused: !!u?.blocked })
}
