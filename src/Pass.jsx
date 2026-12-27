// The "studio pass": one card that shows where an account stands. Used by the request page and the Updates page.
import './hub.css'
export default function Pass({ name, email, line, status, backend, paused }) {
  const ok = status === 'invited' || status === 'active', bad = status === 'blocked' || status === 'rejected'
  const steps = [['Request', !!status && status !== 'new'], ['Approved', ok], ['Backend', ok && backend], ['Ready', ok && backend && !paused]]
  const head = status === 'blocked' ? 'Account blocked' : status === 'rejected' ? 'Not approved' : paused && ok ? 'Backend paused' : ok && backend ? 'Ready to make videos' : ok ? 'Approved, waiting for a backend' : status === 'requested' ? 'Waiting for review' : 'Your pass is not sent yet'
  return <div className={'pass' + (bad || paused ? ' bad' : ok && backend ? ' good' : '')}>
    <div className="pass-top"><b>{name || 'Your name'}</b><small>{email}</small>{line && <small>{line}</small>}</div>
    <div className="pass-body"><h3>{head}</h3>
      <ol>{steps.map(([t, on]) => <li key={t} className={on && !bad ? 'on' : ''}>{t}</li>)}</ol></div>
  </div>
}
