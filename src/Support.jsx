// Report an error (with the red lines of the log) or any other problem, and follow the admin's answer.
import { useEffect, useState } from 'react'
const wait = h => h >= 48 ? `${Math.round(h / 24)} days` : `${h} hours`

export default function Support({ excerpt, runFile }) {
  const [d, setD] = useState(null), [msg, setMsg] = useState(''), [attach, setAttach] = useState(true), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const load = () => fetch('/api/support').then(r => r.ok ? r.json() : null).then(setD).catch(() => {})
  useEffect(() => { load() }, [])
  const send = async message => {
    setBusy(true); setNote('')
    const r = await fetch('/api/support', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, excerpt: excerpt && attach ? excerpt : '', runFile }) }).catch(() => null)
    const j = await r?.json().catch(() => ({}))
    setNote(r?.ok ? `Report #${j.id} sent. Expected reply within ${wait(j.hours)}.` : j?.error || 'Could not send')
    if (r?.ok) { setMsg(''); load() }
    setBusy(false)
  }
  return <section className="card" style={{ marginTop: 18 }}><h3>Help</h3>
    {d && <p className="muted">On your {d.plan} plan the admin usually replies within {wait(d.hours)}. You get an email when it is solved.</p>}
    {excerpt && <button className="ghost danger" disabled={busy} onClick={() => send('A run shows an error.')}>Report this error</button>}
    <textarea rows="3" maxLength="1000" value={msg} onChange={e => setMsg(e.target.value)} placeholder="Describe any problem" />
    {excerpt && <label><input type="checkbox" checked={attach} onChange={e => setAttach(e.target.checked)} style={{ width: 'auto' }} /> Attach the error lines from the log</label>}
    <button className="cta sm" disabled={busy || !msg.trim()} onClick={() => send(msg)}>Send to admin</button>
    {note && <div className="bar" role="status">{note}</div>}
    {d?.tickets.map(t => <div key={t.id}><b>#{t.id}</b> {t.status === 'solved' ? '✅ Solved' : `⏳ Open (reply expected by ${new Date(t.due_at).toLocaleString()})`} · {t.message.slice(0, 120)}{t.reply && <div className="hint">Admin: {t.reply}</div>}</div>)}
  </section>
}
