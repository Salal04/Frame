import { useEffect, useState } from 'react'
export default function AccessRequest({ error, onLogin, onClose }) {
  const [d, setD] = useState(null), [open, setOpen] = useState(false)
  // background refresh: failures stay silent and keep the last known stage
  const load = (method = 'GET') => fetch('/api/access', { method }).then(r => r.ok ? r.json() : null).then(x => x && setD(x)).catch(() => {})
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [])
  useEffect(() => { if (error === 'not_invited') { load(); setOpen(true) } }, [error])
  const close = () => { setOpen(false); onClose() }
  const ok = d?.status === 'invited' || d?.status === 'active'
  const sent = d?.known && d.status !== 'new'
  const steps = [['Request sent', true], [ok ? 'Approved' : 'Pending review', ok], ['Backend assigned', ok && d?.backend], ['Ready to use', ok && d?.backend && !d?.paused]]
  const stage = !sent ? null : d.status === 'blocked' ? <p>⛔ This account is blocked.</p>
    : d.status === 'rejected' ? <p>❌ Request not approved. {d.reason}</p>
    : <ul style={{ listStyle: 'none', padding: 0 }}>{steps.map(([t, on]) => <li key={t} style={{ opacity: on ? 1 : 0.5 }}>{on ? '✅' : '⏳'} {t}</li>)}{d.paused && <li>Backend paused by admin</li>}</ul>
  return <section style={{ textAlign: 'center', margin: 16 }}>
    {sent ? <><b>{d.email}</b>{stage}{ok && <button onClick={onLogin}>Sign in</button>}</>
      : <button onClick={() => d?.known ? setOpen(true) : onLogin()}>Request access</button>}
    {open && d?.known && <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: '#0008', display: 'grid', placeItems: 'center', zIndex: 50 }}>
      <div style={{ background: 'Canvas', color: 'CanvasText', padding: 24, borderRadius: 20, width: 'min(360px, 90vw)' }}>
        <h3>{sent ? 'Your request' : 'You are not invited yet'}</h3><p>{d.email}</p>
        {stage || <><p>Send a request and the admin will review it.</p><button onClick={() => load('POST')}>Request for access</button></>}
        <button onClick={close}>Close</button>
      </div>
    </div>}
  </section>
}
