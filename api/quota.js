// The signed-in user counts an "add video" or "schedule upload" against their plan.
import { readCookie, unseal, sameSite, body } from './_session.js'
import { claim } from './_quota.js'
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !sameSite(req)) return res.status(403).json({ error: 'Not allowed' })
  let uid
  try { uid = JSON.parse(unseal(readCookie(req))).uid } catch { return res.status(401).json({ error: 'Please sign in again' }) }
  const { kind, count } = body(req)
  if (!['add', 'upload'].includes(kind)) return res.status(400).json({ error: 'Bad kind' })
  const r = await claim(uid, kind, '', Math.min(100, Math.max(1, +count || 1)))
  res.status(r.ok ? 200 : 429).json(r)
}
