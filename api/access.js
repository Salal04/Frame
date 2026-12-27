// Identity comes from the sealed cookie session.js sets after a real Google sign-in.
import { sql } from './_db.js'
import { unseal, sameSite, body } from './_session.js'

const state = async p => {
  const [u] = await sql`select u.status, u.reject_reason, u.backend_id, u.makes, b.blocked,
    (coalesce(u.appeal_at, u.requested_at) is null or coalesce(u.appeal_at, u.requested_at) < now() - interval '1 day' or (u.status = 'blocked' and u.appeal_at is null)) can_ask
    from users u left join backends b on b.id = u.backend_id where u.email = ${p.email}`
  return { known: true, email: p.email, name: p.name, status: u?.status || 'new', reason: u?.reject_reason, makes: u?.makes, backend: !!u?.backend_id, paused: !!u?.blocked, canAsk: u ? u.can_ask : true }
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  let p
  try { p = JSON.parse(unseal((req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith('frame_req=')).slice(10))) } catch { return res.status(200).json({ known: false }) }
  if (req.method === 'POST') {
    if (!sameSite(req)) return res.status(403).json({ error: 'Not allowed' })
    const q = body(req), cut = (v, n) => String(v || '').trim().slice(0, n)
    const reason = cut(q.reason, 500), makes = cut(q.makes, 40), heard = cut(q.heard, 40)
    if (reason.length < 15 || !makes || !heard) return res.status(400).json({ error: 'Answer all three questions' })
    const before = await state(p)
    if (!before.canAsk) return res.status(429).json({ error: 'You already sent a request. Try again after 24 hours.' })
    let rows = []
    if (before.status === 'new') rows = await sql`insert into users(email, google_sub, name, status, requested_at, request_note, makes, heard_from)
      values(${p.email}, ${p.sub}, ${p.name}, 'requested', now(), ${reason}, ${makes}, ${heard}) on conflict do nothing returning id`
    if (before.status === 'rejected') rows = await sql`update users set status = 'requested', requested_at = now(), request_note = ${reason}, makes = ${makes}, heard_from = ${heard}
      where email = ${p.email} and status = 'rejected' returning id`
    // a blocked account stays blocked: the appeal only shows up for the admin
    if (before.status === 'blocked') rows = await sql`update users set appeal_at = now(), request_note = ${reason}, makes = ${makes}, heard_from = ${heard}
      where email = ${p.email} and status = 'blocked' returning id`
    if (rows[0]) await sql`insert into events(user_id, type) values(${rows[0].id}, 'access_requested')`
  }
  res.status(200).json(await state(p))
}
