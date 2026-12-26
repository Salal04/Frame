// The run log with errors in red, warnings in amber and finished videos in green.
import { useState } from 'react'

const COLOR = { error: '#d92d20', warn: '#b76e00', ok: '#0b7a5d' }
// lines without a time stamp (a traceback) belong to the line above them
export function parseLog(text) {
  let last = ''
  return text.split('\n').map(line => {
    const m = line.match(/^\d\d:\d\d:\d\d (\w+) (.*)/)
    if (m) last = /ERROR|CRITICAL/.test(m[1]) || m[2].startsWith('❌') ? 'error' : m[1] === 'WARNING' || m[2].startsWith('⚠') ? 'warn' : m[2].startsWith('✅') ? 'ok' : ''
    return { line, kind: m || line ? last : '', step: !m || /^\d\d:\d\d:\d\d \w+ [▶⏳✅❌⚠]/.test(line) || /ERROR|CRITICAL/.test(m[1]), stamped: !!m }
  })
}
export const errorPart = text => parseLog(text || '').filter(l => l.kind === 'error').map(l => l.line).join('\n').slice(-4000)

export default function LogView({ text }) {
  const [all, setAll] = useState(false)
  const rows = parseLog(text || '')
  const shown = all ? rows : rows.filter(l => l.line.startsWith('STATUS:') || (l.stamped && l.step))
  return <>
    <label style={{ display: 'block', marginBottom: 6 }}><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} style={{ width: 'auto' }} /> Show technical details</label>
    <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: '60vh', overflow: 'auto', fontSize: 13, padding: 16, borderRadius: 16, background: 'var(--clay)' }}>
      {!text ? 'Loading…' : shown.map((l, i) => <div key={i} style={{ color: COLOR[l.kind], fontWeight: l.kind === 'error' ? 600 : 400 }}>{all ? l.line || ' ' : l.line.replace(/^(\d\d:\d\d:\d\d) \w+ /, '$1  ')}</div>)}
    </pre></>
}
