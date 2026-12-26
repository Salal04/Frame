import { useEffect, useState } from 'react'
export default function Notices() {
  const [d, setD] = useState(null)
  const load = method => fetch('/api/notices', { method }).then(r => r.ok ? r.json() : null).then(setD).catch(() => {})
  useEffect(() => { load('GET'); const t = setInterval(() => load('GET'), 120000); return () => clearInterval(t) }, [])
  if (!d) return null
  return <>{d.notices.map(n => <div key={n.id} className={n.kind === 'warning' ? 'err' : 'bar'} role="status">{n.body}</div>)}
    {!d.consent && <div className="bar">Allow the admin to view your generated videos and run logs for safety review and support? <button onClick={() => load('POST')}>I agree</button></div>}</>
}
