// The signed-in user's problem reports. Reply time comes from their plan.
import { sql } from './_db.js'
import { readCookie, unseal, sameSite, body } from './_session.js'
import { planOf } from './_quota.js'
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  let uid
  try { uid = JSON.parse(unseal(readCookie(req))).uid } catch { return res.status(401).json({ error: 'Please sign in again' }) }
  const [u] = await sql`select 1 from users where id = ${uid} and status = 'active'`
  if (!u) return res.status(401).json({ error: 'Please sign in again' })
  const plan = await planOf(uid), hours = plan?.support_hours || 48
  if (req.method === 'GET') {
    const tickets = await sql`select id, message, status, reply, due_at from tickets where user_id = ${uid} order by at desc limit 10`
    return res.status(200).json({ plan: plan?.name, hours, tickets })
  }
  if (req.method !== 'POST' || !sameSite(req)) return res.status(403).json({ error: 'Not allowed' })
  const q = body(req), message = String(q.message || '').trim().slice(0, 1000)
  if (!message) return res.status(400).json({ error: 'Write what went wrong' })
  const [{ n }] = await sql`select count(*)::int as n from tickets where user_id = ${uid} and status = 'open'`
  if (n >= 5) return res.status(429).json({ error: 'You already have 5 open reports. Please wait for a reply.' })
  const [t] = await sql`insert into tickets(user_id, message, log_excerpt, run_file, due_at)
    values(${uid}, ${message}, ${String(q.excerpt || '').slice(-4000) || null}, ${String(q.runFile || '').slice(0, 80) || null}, now() + make_interval(hours => ${hours}::int))
    returning id`
  await sql`insert into events(user_id, type) values(${uid}, 'ticket_opened')`
  res.status(200).json({ id: t.id, hours })
}
