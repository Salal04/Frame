// Run my backend, and read the log it writes to Drive (Frame AI/Logs, refreshed by the backend every 2 minutes).
import { useEffect, useState } from 'react'
import { api, find, D, enc, FOLDER, getToken, refresh } from './drive.js'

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
const label = f => new Date(f.name.replace(/^run-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)\.log$/, '$1-$2-$3T$4:$5:$6Z')).toLocaleString()

export default function Runs({ w }) {
  const [info, setInfo] = useState(undefined), [files, setFiles] = useState([]), [pick, setPick] = useState(''), [text, setText] = useState('')
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [tick, setTick] = useState(0)
  useEffect(() => { fetch('/api/run').then(r => r.ok ? r.json() : null).then(j => setInfo(j?.backend || null)).catch(() => setInfo(null)) }, [tick])
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 30000); return () => clearInterval(t) }, [])
  const current = pick || files[0]?.id
  useEffect(() => { let live = true; listLogs(w.rootId).then(f => live && setFiles(f)).catch(e => live && setMsg(e.message)); return () => { live = false } }, [tick])
  useEffect(() => { let live = true; if (current) readText(current).then(t => live && setText(t)).catch(e => live && setMsg(e.message)); return () => { live = false } }, [current, tick])
  const start = async () => {
    setBusy(true); setMsg('')
    const r = await fetch('/api/run', { method: 'POST' }).catch(() => null)
    const j = await r?.json().catch(() => ({}))
    setMsg(r?.ok ? 'Started. The log appears here in a few minutes, after the server has set itself up.' : j?.error || 'Could not start')
    setPick(''); setBusy(false); setTick(n => n + 1)
  }
  return <main className="page"><h2>Run</h2>
    <p className="muted">Builds the videos that are on Waiting. The log below is saved in your Drive every 2 minutes.</p>
    <div className="row"><button className="cta sm" disabled={busy || !info?.ready} onClick={start}>{busy ? 'Starting…' : '▶ Run my backend'}</button><button className="ghost" onClick={() => setTick(n => n + 1)}>Refresh</button></div>
    {info === null && <p className="muted">No backend is assigned to you yet.</p>}
    {info?.paused && <p className="muted">Your backend is paused by the admin.</p>}
    {msg && <div className="bar" role="status">{msg}</div>}
    {!files.length ? <p className="muted">No run logs yet.</p> : <>
      <div className="row"><select value={current} onChange={e => { setText(''); setPick(e.target.value) }}>{files.map(f => <option key={f.id} value={f.id}>{label(f)}</option>)}</select></div>
      <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: '60vh', overflow: 'auto', fontSize: 13, padding: 16, borderRadius: 16, background: 'var(--clay)' }}>{text || 'Loading…'}</pre></>}
  </main>
}
