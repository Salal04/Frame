import { useEffect, useState } from 'react'
import Pass from './Pass.jsx'

const MAKES = ['Short videos', 'Long YouTube videos', 'Lessons', 'Business promos', 'Something else']
const HEARD = ['YouTube', 'A friend', 'Facebook or Instagram', 'TikTok', 'WhatsApp', 'Google search', 'Other']

export default function AccessRequest({ error, onLogin, onClose }) {
  const [d, setD] = useState(null), [open, setOpen] = useState(() => new URLSearchParams(location.search).has('access'))
  const [reason, setReason] = useState(''), [makes, setMakes] = useState(''), [heard, setHeard] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  // background refresh: failures stay silent and keep the last known stage
  const load = () => fetch('/api/access').then(r => r.ok ? r.json() : null).then(x => x && setD(x)).catch(() => {})
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [])
  useEffect(() => { if (error === 'not_invited') { load(); setOpen(true) } }, [error])
  const close = () => { setOpen(false); onClose() }
  const ok = d?.status === 'invited' || d?.status === 'active'
  const form = d?.known && (d.status === 'new' || ((d.status === 'rejected' || d.status === 'blocked') && d.canAsk))
  const send = async () => {
    setBusy(true); setNote('')
    const r = await fetch('/api/access', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason, makes, heard }) }).catch(() => null)
    const j = await r?.json().catch(() => ({}))
    if (r?.ok) { setD(j); setReason(''); setNote('Sent. This page updates by itself when the admin answers.') } else setNote(j?.error || 'Could not send. Try again.')
    setBusy(false)
  }
  const chips = (title, list, value, set) => <fieldset><legend>{title}</legend><div className="chips">{list.map(x => <button type="button" key={x} className={'chip' + (value === x ? ' on' : '')} aria-pressed={value === x} onClick={() => set(x)}>{x}</button>)}</div></fieldset>
  if (!open) return <button className="cta sm ask-fab" onClick={() => setOpen(true)}>{d?.known && d.status !== 'new' ? 'My access status' : 'Request access'}</button>
  return <div className="ask" role="dialog" aria-modal="true" aria-label="Request access"><div className="ask-in">
    <header><h2>{d?.status === 'blocked' ? 'Ask to be unblocked' : 'Get your studio pass'}</h2><button className="ghost sm" onClick={close}>Close</button></header>
    <div>
      {!d?.known ? <><p>First sign in with Google, so the admin knows which email to approve. Then answer three short questions.</p><button className="cta" onClick={onLogin}>Continue with Google</button></>
        : form ? <>
          {d.status === 'rejected' && <p className="news warning">Last request was not approved. {d.reason}</p>}
          {chips('What do you want to make?', MAKES, makes, setMakes)}
          {chips('Where did you hear about Frame AI?', HEARD, heard, setHeard)}
          <label>{d.status === 'blocked' ? 'Why should the block be removed?' : 'Why do you want access?'}
            <textarea rows="4" maxLength="500" value={reason} onChange={e => setReason(e.target.value)} placeholder="For example: I teach maths and want to turn my lessons into short videos." /></label>
          <button className="cta" disabled={busy || reason.trim().length < 15 || !makes || !heard} onClick={send}>{busy ? 'Sending…' : 'Send request'}</button>
          <small className="hint">Pick one answer in each row and write at least 15 characters.</small></>
          : ok ? <><p>You are approved. Sign in to open your studio.</p><button className="cta" onClick={onLogin}>Sign in</button></>
            : <p>Your message is with the admin. You can send another one after 24 hours if you are not approved.</p>}
      {note && <p className="ok" role="status">{note}</p>}
    </div>
    <Pass name={d?.name} email={d?.email} line={makes || d?.makes} status={d?.status} backend={d?.backend} paused={d?.paused} />
  </div></div>
}
