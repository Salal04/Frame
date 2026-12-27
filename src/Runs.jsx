// Run my backend, and read the log it writes to Drive (Frame AI/Logs, refreshed by the backend every 2 minutes).
import { useEffect, useState } from 'react'
import { api, find, D, enc, FOLDER, getToken, refresh } from './drive.js'
import LogView, { errorPart } from './LogView.jsx'

async function listLogs(root) {
  const dir = await find('Logs', root, FOLDER)
  if (!dir) return []
  const q = enc(`'${dir.id}' in parents and trashed=false`)
  return (await api(`${D}/files?q=${q}&orderBy=${enc('name desc')}&pageSize=30&fields=files(id,name,modifiedTime)`)).files || []
}
async function readText(id) {
  const get = () => fetch(`${D}/files/${id}?alt=media`, { headers: { Authorization: `Bearer ${getToken()}` }, cache: 'no-store' })
  let r = await get()
  if (r.status === 401 && await refresh()) r = await get()
  if (!r.ok) throw new Error('Could not read the log file')
  return r.text()
}
const label = f => (f.name.includes('-social') ? '📤 Upload · ' : '🎬 Video · ') + new Date(f.name.replace(/^run-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d).*$/, '$1-$2-$3T$4:$5:$6Z')).toLocaleString()

export default function Runs({ w, onReport }) {
  const [info, setInfo] = useState(undefined), [files, setFiles] = useState([]), [pick, setPick] = useState(''), [text, setText] = useState('')
  const [plan, setPlan] = useState(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [tick, setTick] = useState(0)
  useEffect(() => { fetch('/api/run').then(r => r.ok ? r.json() : null).then(j => { setInfo(j?.backend || null); setPlan(j?.plan || null) }).catch(() => setInfo(null)) }, [tick])
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 15000); return () => clearInterval(t) }, [])
  const current = pick || files[0]?.id
  useEffect(() => { let live = true; listLogs(w.rootId).then(f => live && setFiles(f)).catch(e => live && setMsg(e.message)); return () => { live = false } }, [tick])
  useEffect(() => { let live = true; if (current) readText(current).then(t => live && setText(t)).catch(e => live && setMsg(e.message)); return () => { live = false } }, [current, tick])
  const start = async what => {
    setBusy(true); setMsg('')
    const r = await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ what }) }).catch(() => null)
    const j = await r?.json().catch(() => ({}))
    setMsg(r?.ok ? what === 'video' ? 'Video run started. Its log appears here in a few minutes.' : 'Upload run started. A log appears only if something is planned for today.' : j?.error || 'Could not start')
    setPick(''); setBusy(false); setTick(n => n + 1)
  }
  return <main className="page"><h2>Run</h2>
    <p className="muted">Make videos: builds the videos that are on Waiting. Social upload: posts what is planned for today. The logs are saved in your Drive.</p>
    <div className="row"><button className="cta sm" disabled={busy || !info?.ready || !info.has.video || info.running.video} onClick={() => start('video')}>{info?.running.video ? '🎬 Videos running…' : '▶ Make videos'}</button>
      {info?.has.upload && <button className="cta sm" disabled={busy || !info.ready || info.running.upload} onClick={() => start('upload')}>{info.running.upload ? '📤 Uploading…' : '▶ Social upload'}</button>}<button className="ghost" onClick={() => setTick(n => n + 1)}>Refresh</button></div>
    {plan && <div className="card" style={{ marginBottom: 14 }}><h3>{plan.name} plan</h3>
      {plan.rows.map(([name, n, max]) => <div key={name}>{name}: <b>{n}</b> / {max ?? 'unlimited'}{max !== null && <progress max={max || 1} value={Math.min(n, max)} style={{ display: 'block', width: '100%' }} />}</div>)}
      <small className="muted">{plan.max_minutes ? `Up to ${plan.max_minutes} minutes per video. ` : ''}{plan.bonus ? `${plan.bonus} bonus video(s). ` : ''}{plan.expires ? `Valid until ${String(plan.expires).slice(0, 10)}.` : ''}</small></div>}
    {info === null && <p className="muted">No backend is assigned to you yet.</p>}
    {info?.paused && <p className="muted">Your backend is paused by the admin.</p>}
    {msg && <div className="bar" role="status">{msg}</div>}
    {!files.length ? <p className="muted">No run logs yet.</p> : <>
      <div className="row"><select value={current} onChange={e => { setText(''); setPick(e.target.value) }}>{files.map(f => <option key={f.id} value={f.id}>{label(f)}</option>)}</select></div>
      <LogView text={text} /></>}
    <div className="row">{errorPart(text)
      ? <button className="ghost danger" onClick={() => onReport({ excerpt: errorPart(text), runFile: files.find(f => f.id === current)?.name })}>Report this error</button>
      : <button className="ghost" onClick={() => onReport(null)}>Need help?</button>}</div>
  </main>
}
