// Corrections for a multi-speaker dub. Reads the backend's master JSON and stores edits in job.autodub.edits[key],
// where `key` is one output video: { characters, merge: [[keep, drop]], dialogues (all languages), text: { lang } }.
import { useState } from 'react'
import * as T from './translate.js'
import { VOICES, fmtT } from './config.js'

const FLAGS = { overflow: 'does not fit its time', overlaps_next: 'overlaps the next line', past_video_end: 'runs past the end', no_translation: 'no translation' }

export default function DubReview({ outputs, edits, setEdits }) {
  const masters = (outputs || []).filter(o => o.kind === 'master')
  const [open, setOpen] = useState(null), [data, setData] = useState(null), [err, setErr] = useState(''), [onlyBad, setOnlyBad] = useState(false)
  const saved = Object.keys(edits).length > 0
  if (!masters.length && !saved) return null

  const show = async o => {
    setOpen(o); setData(null); setErr('')
    try { setData(await T.loadMaster(o.link)) } catch (e) { setErr('Could not read the dub details: ' + e.message) }
  }
  const e = (open && edits[open.key]) || {}
  const save = next => setEdits({ ...edits, [open.key]: next })
  const person = (id, patch) => save({ ...e, characters: { ...e.characters, [id]: { ...e.characters?.[id], ...patch } } })
  const line = (id, patch) => save({ ...e, dialogues: { ...e.dialogues, [id]: { ...e.dialogues?.[id], ...patch } } })
  const text = (id, value) => save({ ...e, text: { ...e.text, [open.lang]: { ...e.text?.[open.lang], [id]: value } } })
  // "drop" is the same person as "keep": anything that pointed at "drop" now points at "keep"
  const merge = (drop, keep) => {
    const pairs = (e.merge || []).map(([k, d]) => [k === drop ? keep : k, d])
    const dialogues = Object.fromEntries(Object.entries(e.dialogues || {}).map(([s, v]) => [s, v.character_id === drop ? { ...v, character_id: keep } : v]))
    save({ ...e, merge: [...pairs, [keep, drop]], dialogues })
  }

  const gone = new Set((e.merge || []).map(p => p[1]))
  const people = (data?.characters || []).filter(c => !gone.has(c.character_id))
  const nameOf = id => e.characters?.[id]?.name || data?.characters.find(c => c.character_id === id)?.name || id
  const bad = d => d.tts_status === 'failed' || d.flags?.some(f => FLAGS[f])
  const lines = (data?.dialogues || []).filter(d => d.kind === 'speech' && (!onlyBad || bad(d)))

  return <section className="card"><h3>Check the dub</h3>
    <small className="muted">Fix anything that is wrong, then press “Send to backend” to dub again.</small>
    <div className="row tight">
      {masters.map(o => <button type="button" key={o.key + o.lang} className={'ghost sm' + (open?.key === o.key && open?.lang === o.lang ? ' on' : '')} onClick={() => show(o)}>{o.name.replace(/^Master JSON: /, '')}</button>)}
      {saved && <button type="button" className="ghost sm danger" onClick={() => setEdits({})}>Discard corrections</button>}
    </div>
    {err && <p className="note" role="alert">{err}</p>}
    {open && !data && !err && <small className="muted">Loading…</small>}
    {data && <>
      <b>Speakers</b>
      {people.map(c => { const x = e.characters?.[c.character_id] || {}, id = c.character_id
        return <div key={id} className="tr-person">
          <div className="tr-head"><input value={x.name ?? c.name} onChange={ev => person(id, { name: ev.target.value })} aria-label="Speaker name" />
            <select value={x.voice || c.voice?.voice_name} onChange={ev => person(id, { voice: ev.target.value })} aria-label="Voice">{VOICES.map(([n, t]) => <option key={n} value={n}>{n}: {t}</option>)}</select></div>
          <input value={x.speaking_style ?? c.speaking_style} onChange={ev => person(id, { speaking_style: ev.target.value })} aria-label="Speaking style" />
          {people.length > 1 && <select value="" onChange={ev => ev.target.value && merge(id, ev.target.value)} aria-label="Merge speaker">
            <option value="">Same person as…</option>{people.filter(p => p.character_id !== id).map(p => <option key={p.character_id} value={p.character_id}>{nameOf(p.character_id)}</option>)}</select>}
        </div> })}
      {(e.merge || []).map(([keep, drop]) => <div key={drop} className="tr-head"><small>{drop} is merged into {nameOf(keep)}</small>
        <button type="button" className="ghost sm" onClick={() => save({ ...e, merge: e.merge.filter(p => p[1] !== drop) })}>Undo</button></div>)}
      <b>Lines</b>
      <label className="chk"><input type="checkbox" checked={onlyBad} onChange={ev => setOnlyBad(ev.target.checked)} />Only lines that need a check</label>
      <div className="tr-lines">{lines.map(d => { const x = e.dialogues?.[d.segment_id] || {}, id = d.segment_id, off = x.deleted ?? d.deleted
        const who = x.character_id || d.character_id
        return <div key={id} className={'tr-line' + (off ? ' off' : '')}>
          <div className="tr-head"><small>{fmtT(d.start)}</small>
            <select value={who} onChange={ev => line(id, { character_id: ev.target.value })} aria-label="Who says this">{people.map(p => <option key={p.character_id} value={p.character_id}>{nameOf(p.character_id)}</option>)}</select>
            <label className="chk"><input type="checkbox" checked={!off} onChange={ev => line(id, { deleted: !ev.target.checked })} />Dub this line</label></div>
          <small className="muted" dir="auto">{d.original_text}</small>
          <textarea rows="2" dir="auto" value={e.text?.[open.lang]?.[id] ?? d.translated_text} onChange={ev => text(id, ev.target.value)} placeholder="Empty = automatic translation" aria-label="Translated line" />
          {bad(d) && <small className="muted">{d.tts_status === 'failed' ? 'Could not be spoken' : d.flags.map(f => FLAGS[f]).filter(Boolean).join(', ')}</small>}
        </div> })}
        {!lines.length && <small className="muted">No line needs a check.</small>}
      </div>
    </>}
  </section>
}
