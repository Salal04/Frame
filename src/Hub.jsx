// Updates: account status, announcements and help on one page.
import { useEffect, useState } from 'react'
import Pass from './Pass.jsx'
import Support from './Support.jsx'

export default function Hub({ account: { d, seen, read }, report }) {
  const [since] = useState(seen)   // keeps "new" messages highlighted while the page is open
  useEffect(() => { if (d) read() }, [d])
  const a = d?.account
  if (!a) return <main className="page"><h2>Updates</h2><p className="muted">Loading your account…</p></main>
  return <main className="page"><h2>Updates</h2><div className="hub">
    <section><Pass name={a.name} email={a.email} line={a.plan && `${a.plan} plan`} status={a.status} backend={a.backend} paused={a.paused} />
      <dl className="facts">
        <dt>Account</dt><dd>{a.status === 'blocked' ? 'Blocked' : 'Active'}</dd>
        <dt>Backend</dt><dd>{!a.backend ? 'Not assigned yet' : a.paused ? 'Paused by admin' : 'Assigned'}</dd>
        {a.plan && <><dt>Plan</dt><dd>{a.plan}{a.expires ? `, until ${String(a.expires).slice(0, 10)}` : ''}</dd></>}
        {a.bonus > 0 && <><dt>Bonus videos</dt><dd>{a.bonus}</dd></>}
      </dl>
      {a.status === 'blocked' && <p className="muted">To ask for the block to be removed, sign out from the menu and open “Request access”.</p>}
      {a.status === 'active' && !a.backend && <p className="muted">You can plan videos now. They are built after the admin gives you a backend.</p>}
    </section>
    <section><h3>Announcements</h3>
      {!d.notices.length && <p className="muted">Nothing new. Messages from the admin appear here.</p>}
      {d.notices.map(n => <article key={n.id} className={'news ' + n.kind + (+n.id > since ? ' fresh' : '')}>
        <small>{n.kind === 'warning' ? 'Warning for you' : n.everyone ? 'For everyone' : 'For you'}, {new Date(n.at).toLocaleDateString()}</small>{n.body}</article>)}
      {a.status === 'active' && <Support excerpt={report?.excerpt} runFile={report?.runFile} />}
    </section></div>
  </main>
}
