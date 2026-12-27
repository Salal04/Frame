// Plan limits. NULL = unlimited. Days and months are counted in Pakistan time.
import { sql } from './_db.js'

const LIMIT = { build: 'daily_builds', add: 'daily_adds', upload: 'daily_uploads', publish: 'daily_uploads' }

export async function planOf(uid) {
  // no plan, or an expired one, falls back to the default plan
  const [r] = await sql`select p.*, u.bonus, u.plan_expires from users u
    join plans p on p.id = coalesce(case when u.plan_expires is null or u.plan_expires >= (now() at time zone 'Asia/Karachi')::date then u.plan_id end,
      (select id from plans where is_default limit 1))
    where u.id = ${uid}`
  return r
}
export async function used(uid, kind) {
  const [r] = await sql`select
    count(*) filter (where at >= date_trunc('day', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi')::int as day,
    count(*)::int as month
    from usage where user_id = ${uid} and kind = ${kind} and not bonus
    and at >= date_trunc('month', now() at time zone 'Asia/Karachi') at time zone 'Asia/Karachi'`
  return r
}
// Returns { ok } or { ok:false, error }. A build that was paused keeps its charge, so resuming it is free.
export async function claim(uid, kind, key = '', count = 1) {
  if (!LIMIT[kind]) return { ok: false, error: 'Unknown kind' }
  const held = kind === 'build' || kind === 'publish'     // charged now, confirmed or given back later
  if (held && (await sql`select 1 from usage where user_id=${uid} and kind=${kind} and key=${key} and not done`).length) return { ok: true }
  const p = await planOf(uid)
  if (!p) return { ok: false, error: 'No plan found. Ask the admin.' }
  const u = await used(uid, kind), day = p[LIMIT[kind]], month = kind === 'build' ? p.monthly_builds : null
  let bonus = false
  if ((day !== null && u.day + count > day) || (month !== null && u.month + count > month)) {
    // gifted videos from the admin are spent only after the plan limit is reached
    const [b] = kind === 'build' ? await sql`update users set bonus = bonus - 1 where id=${uid} and bonus > 0 returning id` : []
    if (!b) return { ok: false, error: `${p.name} plan limit reached: ${day !== null && u.day + count > day ? `${day} ${kind}(s) per day` : `${month} videos per month`}.` }
    bonus = true
  }
  await sql`insert into usage(user_id, kind, key, done, bonus) select ${uid}, ${kind}, ${key}, ${!held}, ${bonus} from generate_series(1, ${count})`
  return { ok: true }
}
export const finish = (uid, key, kind = 'build') => sql`update usage set done = true where user_id=${uid} and kind=${kind} and key=${key} and not done`
export async function release(uid, key, kind = 'build') {
  const rows = await sql`delete from usage where user_id=${uid} and kind=${kind} and key=${key} and not done returning bonus`
  if (rows.some(r => r.bonus)) await sql`update users set bonus = bonus + 1 where id=${uid}`
}
