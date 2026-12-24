// Backend asks before each run: may I work, and for whom? Auth: the backend's own secret key.
import crypto from 'node:crypto'
import { sql } from './_db.js'
export default async function handler(req, res) {
  const key = (req.headers.authorization || '').replace(/^Bearer /, '')
  const hash = crypto.createHash('sha256').update(key).digest('hex')
  const rows = await sql`select u.email from backends b join users u on u.backend_id = b.id
    where b.key_hash = ${hash} and not b.blocked and u.status = 'active'`
  return rows.length ? res.status(200).json({ emails: rows.map(r => r.email) }) : res.status(403).json({ error: 'blocked' })
}
