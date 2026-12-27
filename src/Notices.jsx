// Loads account messages once for the whole app; the banner only shows what cannot wait.
import { useEffect, useState } from 'react'
const SEEN = 'frame.seen'
export const seenId = () => { try { return +localStorage.getItem(SEEN) || 0 } catch { return 0 } }
export function useAccount(signedIn) {
  const [d, setD] = useState(null), [seen, setSeen] = useState(seenId)
  const load = method => fetch('/api/notices', { method }).then(r => r.ok ? r.json() : null).then(x => x && setD(x)).catch(() => {})
  useEffect(() => { load('GET'); const t = setInterval(() => load('GET'), 120000); return () => clearInterval(t) }, [signedIn])
  useEffect(() => { if (!signedIn) setD(null) }, [signedIn])
  const top = Math.max(0, ...(d?.notices || []).map(n => +n.id))
  const read = () => { try { localStorage.setItem(SEEN, top) } catch { /* private mode */ } setSeen(top) }
  return { d, unread: top > seen, seen, read, agree: () => load('POST') }
}
export default function Notices({ account: { d, seen, agree }, onOpen }) {
  if (!d) return null
  const warn = d.notices.find(n => n.kind === 'warning' && +n.id > seen)
  return <>{warn && <div className="err" role="alert" onClick={onOpen}>{warn.body} <b>Open Updates</b></div>}
    {!d.consent && <div className="bar">Allow the admin to view your generated videos and run logs for safety review and support? <button onClick={agree}>I agree</button></div>}</>
}
