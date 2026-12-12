import { useRef, useState } from 'react'
import { fmtT, parseT } from './config.js'

const r1 = n => Math.round(n * 10) / 10

// Drag on empty track = new clip. Drag an edge = trim. Drag the middle = move. Array order = merge order.
export default function ClipCutter({ clips, setClips, output, setOutput, dur, now, ctl, locked }) {
  const track = useRef(), drag = useRef(null), stop = useRef(null), [sel, setSel] = useState(null), [playing, setPlaying] = useState(false)
  const at = e => { const b = track.current.getBoundingClientRect(); return r1(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * dur) }
  // free space around a clip (or a point), so clips never overlap
  const room = (list, c) => ({ lo: Math.max(0, ...list.filter(x => x.id !== c.id && x.end <= c.start).map(x => x.end)), hi: Math.min(dur, ...list.filter(x => x.id !== c.id && x.start >= c.end).map(x => x.start)) })
  const resize = (c, side, t) => { const { lo, hi } = room(clips, c); return side === 'l' ? { ...c, start: r1(Math.max(lo, Math.min(t, c.end - 1))) } : { ...c, end: r1(Math.min(hi, Math.max(t, c.start + 1))) } }
  const swap = next => setClips(clips.map(c => c.id === next.id ? next : c))
  const halt = () => { clearInterval(stop.current); stop.current = null; setPlaying(false) }

  const down = e => {
    if (locked || !dur) return
    halt(); ctl.current?.pause()
    const t = at(e), id = e.target.dataset.id, side = e.target.dataset.side
    track.current.setPointerCapture(e.pointerId)
    if (id) { const c = clips.find(x => x.id === id); drag.current = { c, side: side || 'm', t }; setSel(id) }
    else if (!clips.some(c => t > c.start && t < c.end)) drag.current = { side: 'new', t, id: Date.now().toString(36), base: clips }
    ctl.current?.seek(t)
  }
  const move = e => {
    const d = drag.current; if (!d) return
    const t = at(e)
    if (d.side === 'new') {
      const { lo, hi } = room(d.base, { id: d.id, start: d.t, end: d.t }), end = Math.max(lo, Math.min(hi, t))
      if (Math.abs(end - d.t) >= 1) { setClips([...d.base, { id: d.id, start: Math.min(d.t, end), end: Math.max(d.t, end), title: '' }]); setSel(d.id) }
      ctl.current?.seek(end)
    } else if (d.side === 'm') {
      const { lo, hi } = room(clips, d.c), len = d.c.end - d.c.start, s = r1(Math.max(lo, Math.min(hi - len, d.c.start + t - d.t)))
      swap({ ...d.c, start: s, end: r1(s + len) }); ctl.current?.seek(s)
    } else { const n = resize(d.c, d.side, t); swap(n); ctl.current?.seek(d.side === 'l' ? n.start : n.end) }
  }
  const up = () => { drag.current = null }
  const nudge = (c, side) => e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!step || locked) return
    e.preventDefault(); const n = resize(c, side, (side === 'l' ? c.start : c.end) + step * (e.shiftKey ? 5 : 1)); swap(n); ctl.current?.seek(side === 'l' ? n.start : n.end)
  }
  const addHere = () => {
    if (!dur || clips.some(c => now >= c.start && now < c.end)) return
    const id = Date.now().toString(36), { hi } = room(clips, { id, start: now, end: now }), end = r1(Math.min(hi, now + 15))
    if (end - now >= 1) { setClips([...clips, { id, start: r1(now), end, title: '' }]); setSel(id) }
  }
  const play = list => {
    halt(); if (!list.length || !ctl.current) return
    let i = 0, settle = 3
    const go = () => { settle = 3; ctl.current.seek(list[i].start); ctl.current.play() }
    setPlaying(true); go()
    stop.current = setInterval(() => {
      if (!ctl.current) return halt()
      if (settle > 0) return settle--   // give the player time to finish seeking
      if (ctl.current.time() >= list[i].end - 0.1) { if (++i < list.length) go(); else { ctl.current.pause(); halt() } }
    }, 150)
  }
  const order = (i, step) => { const a = [...clips]; [a[i], a[i + step]] = [a[i + step], a[i]]; setClips(a) }
  const typed = (c, side) => e => { if (e.target.value === fmtT(side === 'l' ? c.start : c.end)) return; const v = parseT(e.target.value); if (v === '') return void (e.target.value = fmtT(side === 'l' ? c.start : c.end)); const n = resize(c, side, v); swap(n); e.target.value = fmtT(side === 'l' ? n.start : n.end) }
  const pct = t => (dur ? t / dur * 100 : 0) + '%', total = clips.reduce((n, c) => n + c.end - c.start, 0)

  return <section className="card"><h3>Cut your clips</h3>
    <small className="muted">{dur ? 'Drag on the empty bar to make a clip. Drag its edges to trim, or its middle to move it.' : 'Loading the video length…'}</small>
    <div className="tr-track" ref={track} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {clips.map((c, i) => <div key={c.id} data-id={c.id} className={'tr-clip' + (sel === c.id ? ' on' : '')} style={{ left: pct(c.start), width: pct(c.end - c.start) }}>
        {['l', 'r'].map(s => <button type="button" key={s} data-id={c.id} data-side={s} className={'tr-grip ' + s} aria-label={`Clip ${i + 1} ${s === 'l' ? 'start' : 'end'}, use arrow keys`} onKeyDown={nudge(c, s)} />)}
        <span>{i + 1}</span></div>)}
      <u style={{ left: pct(now) }} />
    </div>
    <div className="tr-ruler">{[0, .25, .5, .75, 1].map(f => <small key={f}>{fmtT(Math.round(dur * f))}</small>)}</div>
    <div className="row tight"><button type="button" className="ghost sm" onClick={addHere}>Add clip at {fmtT(Math.floor(now))}</button>
      {clips.length > 0 && <button type="button" className="ghost sm" onClick={() => playing ? (ctl.current?.pause(), halt()) : play(clips)}>{playing ? 'Stop' : 'Play all clips'}</button>}</div>
    {!clips.length && <small className="muted">No clips yet, so the whole video will be translated.</small>}
    {clips.map((c, i) => <div key={c.id} className={'tr-row' + (sel === c.id ? ' on' : '')} onFocus={() => setSel(c.id)}>
      <b>{i + 1}</b>
      <input value={c.title} onChange={e => swap({ ...c, title: e.target.value })} placeholder={`Clip ${i + 1} name`} aria-label="Clip name" />
      <input className="t" key={'s' + c.start} defaultValue={fmtT(c.start)} onBlur={typed(c, 'l')} aria-label="Start" />
      <input className="t" key={'e' + c.end} defaultValue={fmtT(c.end)} onBlur={typed(c, 'r')} aria-label="End" />
      <button type="button" className="ghost sm" onClick={() => play([c])} aria-label="Play clip">▶</button>
      <button type="button" className="ghost sm" disabled={!i} onClick={() => order(i, -1)} aria-label="Move up">↑</button>
      <button type="button" className="ghost sm" disabled={i === clips.length - 1} onClick={() => order(i, 1)} aria-label="Move down">↓</button>
      <button type="button" className="ghost sm danger" onClick={() => setClips(clips.filter(x => x.id !== c.id))} aria-label="Delete clip">✕</button>
    </div>)}
    {clips.length > 0 && <div className="tr-field">What should come out?
      <div className="seg tabs">{[['merge', 'Merge into one video'], ['separate', `${clips.length} separate video${clips.length > 1 ? 's' : ''}`], ['full', 'Full video, translate only these']].map(([k, l]) => <button type="button" key={k} className={output === k ? 'on' : ''} onClick={() => setOutput(k)}>{l}</button>)}</div>
      <small className="muted">{output === 'merge' ? `One video of ${fmtT(Math.round(total))}, clips joined in the order listed.` : output === 'separate' ? 'Each clip becomes its own video, all with the settings below.' : 'The video stays whole. Only the clips are translated.'}</small>
    </div>}
  </section>
}
