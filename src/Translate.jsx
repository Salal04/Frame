import { useEffect, useRef, useState } from 'react'
import * as G from './drive.js'
import * as T from './translate.js'
import { VOICES, fmtT, parseT } from './config.js'
import { loadYT } from './SummaryTrim.jsx'
import './translate.css'

const name = k => T.T_LANGS.find(l => l[0] === k)?.[1] || k
const Seg = ({ value, set, options }) => <div className="seg tabs">{options.map(([k, l]) => <button key={k} type="button" className={value === k ? 'on' : ''} onClick={() => set(k)}>{l}</button>)}</div>
const Check = ({ on, set, children }) => <label className="chk"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} />{children}</label>

function Editor({ w, run, initial, close }) {
  const [j, setJ] = useState(initial), [now, setNow] = useState(0), [dur, setDur] = useState(initial.video.seconds || 0), [from, setFrom] = useState(''), [to, setTo] = useState(''), [msg, setMsg] = useState('')
  const box = useRef(), player = useRef(), v = j.video, yt = v.source === 'youtube', locked = T.LOCKED.includes(j.status)
  const put = (key, patch) => { setMsg(''); setJ(c => ({ ...c, [key]: { ...c[key], ...patch } })) }
  const set = patch => { setMsg(''); setJ(c => ({ ...c, ...patch })) }
  useEffect(() => {
    let dead = false, tick
    if (yt) loadYT().then(YT => {
      if (dead) return
      const d = document.createElement('div'); box.current.replaceChildren(d)
      player.current = new YT.Player(d, { videoId: v.youtubeId, width: '100%', height: '100%', events: { onReady: e => setDur(Math.round(e.target.getDuration())) } })
      tick = setInterval(() => setNow(player.current?.getCurrentTime?.() || 0), 400)
    })
    else G.api(`${G.D}/files/${v.fileId}?fields=videoMediaMetadata(durationMillis)`).then(r => !dead && setDur(Math.round((+r.videoMediaMetadata?.durationMillis || 0) / 1000))).catch(() => {})
    return () => { dead = true; clearInterval(tick); player.current?.destroy?.() }
  }, [])
  const addPart = () => {
    const s = parseT(from), e = parseT(to)
    if (s === '' || e === '' || e <= s || (dur && e > dur)) return setMsg('Check the times: the end must be after the start and inside the video.')
    if (j.parts.some(p => s < p.end && e > p.start)) return setMsg('This part overlaps one you already added.')
    set({ parts: [...j.parts, { start: s, end: e }].sort((a, b) => a.start - b.start) }); setFrom(''); setTo('')
  }
  const total = j.parts.length ? j.parts.reduce((n, p) => n + p.end - p.start, 0) : dur
  const nothing = !j.voice.enabled && j.captions.mode === 'off' && !j.banner.enabled && !j.metadata.title && !j.metadata.description && !j.metadata.thumbnailText
  const save = status => run('Saving translation settings…', async () => {
    if (!j.languages.length) return setMsg('Choose at least one language.')
    if (nothing) return setMsg('Turn on voice, captions, the title strip or title translation.')
    if (j.banner.enabled && !j.banner.text.trim()) return setMsg('Write the title strip text, or turn the strip off.')
    setJ(await T.saveJob(w, { ...j, status, video: { ...v, seconds: dur } }))
    setMsg(status === 'Waiting' ? 'Sent. The backend can pick it up now.' : 'Saved as a draft.')
  })
  const { voice: vo, captions: c, banner: b, metadata: m } = j
  return <main className="page">
    <button className="ghost sm" onClick={close}>← All videos</button>
    <h2>{v.title}</h2>
    <div className="tr-stage">
      <div className="player">{yt ? <div ref={box} style={{ height: '100%' }} /> : <iframe title="Video preview" src={`https://drive.google.com/file/d/${v.fileId}/preview`} allowFullScreen />}</div>
      {c.mode !== 'off' && <span className={`tr-cap ${c.position} ${c.size}`}>{c.mode === 'bilingual' ? 'Original line\nTranslated line' : 'Translated caption'}</span>}
      {b.enabled && <span className="tr-banner" style={{ background: b.color }}>{b.text || 'Your title here'}</span>}
    </div>
    <fieldset className="tr-form" disabled={locked}>
      <section className="card"><h3>Which parts?</h3>
        {dur > 0 && <div className="tr-film" aria-label="Selected parts">{j.parts.length ? j.parts.map(p => <i key={p.start} style={{ left: p.start / dur * 100 + '%', width: (p.end - p.start) / dur * 100 + '%' }} />) : <i style={{ left: 0, width: '100%' }} />}{yt && <u style={{ left: now / dur * 100 + '%' }} />}</div>}
        <small className="muted">{j.parts.length ? 'Only the coloured parts are translated.' : 'The whole video is translated. Add parts to limit it.'} {total ? `Selected: ${fmtT(total)}.` : ''}</small>
        <div className="row tight"><input value={from} onChange={e => setFrom(e.target.value)} placeholder="Start m:ss" aria-label="Start time" />{yt && <button type="button" className="ghost sm" onClick={() => setFrom(fmtT(Math.floor(now)))}>Mark start</button>}
          <input value={to} onChange={e => setTo(e.target.value)} placeholder="End m:ss" aria-label="End time" />{yt && <button type="button" className="ghost sm" onClick={() => setTo(fmtT(Math.ceil(now)))}>Mark end</button>}
          <button type="button" className="ghost sm" onClick={addPart}>Add part</button></div>
        <div className="chips">{j.parts.map(p => <button type="button" className="chip" key={p.start} title="Remove" onClick={() => set({ parts: j.parts.filter(x => x !== p) })}>{fmtT(p.start)} to {fmtT(p.end)} ✕</button>)}</div>
      </section>
      <section className="card"><h3>Languages</h3>
        <div className="chips">{T.T_LANGS.map(([k, l]) => <Check key={k} on={j.languages.includes(k)} set={on => set({ languages: on ? [...j.languages, k] : j.languages.filter(x => x !== k) })}>{l}</Check>)}</div>
        <div className="tr-field">Wording<Seg value={vo.wording} set={x => put('voice', { wording: x })} options={[['everyday', 'Everyday, keeps English tech words'], ['pure', 'Pure language'], ['formal', 'Formal'], ['kids', 'Simple, for kids']]} /></div>
        <label>Never translate these words<input value={j.glossary} onChange={e => set({ glossary: e.target.value })} placeholder="Frame AI, PyTorch, people’s names" /></label>
      </section>
      <section className="card"><h3>Voice</h3>
        <Check on={vo.enabled} set={x => put('voice', { enabled: x })}>Translate the voice</Check>
        {vo.enabled && <>
          <label>Narrator<select value={vo.name} onChange={e => put('voice', { name: e.target.value })}>{VOICES.map(([n, t, d]) => <option key={n} value={n}>{n}: {t}, {d}</option>)}</select></label>
          <label>Tone<input value={vo.tone} onChange={e => put('voice', { tone: e.target.value })} /></label>
          <div className="tr-field">Original voice<Seg value={vo.original} set={x => put('voice', { original: x })} options={[['duck', 'Keep quietly underneath'], ['remove', 'Remove']]} /></div>
          {vo.original === 'duck' && <label>Original volume {vo.duckPercent}%<input type="range" min="3" max="40" value={vo.duckPercent} onChange={e => put('voice', { duckPercent: +e.target.value })} /></label>}
          <div className="tr-field">If the translation runs longer<Seg value={vo.timing} set={x => put('voice', { timing: x })} options={[['fit', 'Speak a bit faster'], ['shorten', 'Shorten the sentence'], ['extend', 'Hold the picture']]} /></div>
          <Check on={vo.keepMusic} set={x => put('voice', { keepMusic: x })}>Keep background music and sounds</Check>
        </>}
      </section>
      <section className="card"><h3>Text on the video</h3>
        <div className="tr-field">Captions<Seg value={c.mode} set={x => put('captions', { mode: x })} options={[['off', 'None'], ['translated', 'Translated'], ['bilingual', 'Original + translated']]} /></div>
        {c.mode !== 'off' && <><Seg value={c.position} set={x => put('captions', { position: x })} options={[['bottom', 'Bottom'], ['top', 'Top']]} /><Seg value={c.size} set={x => put('captions', { size: x })} options={[['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]} />
          <Check on={c.burnIn} set={x => put('captions', { burnIn: x })}>Print captions into the video</Check><Check on={c.srt} set={x => put('captions', { srt: x })}>Also make an .srt file for YouTube</Check></>}
        <Check on={b.enabled} set={x => put('banner', { enabled: x })}>Show a title strip at the bottom</Check>
        {b.enabled && <><input value={b.text} maxLength="90" onChange={e => put('banner', { text: e.target.value })} placeholder="Title text" aria-label="Title strip text" />
          <Check on={b.autoTranslate} set={x => put('banner', { autoTranslate: x })}>Translate the title into each language</Check>
          <div className="row tight"><label>Appears at (seconds)<input type="number" min="0" value={b.start} onChange={e => put('banner', { start: +e.target.value })} /></label><label>Stays for (0 = whole video)<input type="number" min="0" value={b.seconds} onChange={e => put('banner', { seconds: +e.target.value })} /></label><label>Colour<input type="color" value={b.color} onChange={e => put('banner', { color: e.target.value })} /></label></div></>}
      </section>
      <section className="card"><h3>Also translate</h3>
        <Check on={m.title} set={x => put('metadata', { title: x })}>Video title</Check><Check on={m.description} set={x => put('metadata', { description: x })}>Description</Check><Check on={m.thumbnailText} set={x => put('metadata', { thumbnailText: x })}>Thumbnail text</Check>
        <label>Notes for the backend<textarea rows="3" value={j.notes} onChange={e => set({ notes: e.target.value })} /></label>
      </section>
    </fieldset>
    {msg && <p className="note" role="status">{msg}</p>}
    {locked ? <p className="muted">The backend is working on this job.</p> : <div className="row tight">
      <button className="cta sm" onClick={() => save('Waiting')}>Send to backend</button><button className="ghost" onClick={() => save('Hold')}>Save draft</button></div>}
  </main>
}

export default function Translate({ w, run }) {
  const [videos, setVideos] = useState(null), [jobs, setJobs] = useState([]), [q, setQ] = useState(''), [url, setUrl] = useState(''), [job, setJob] = useState(null), file = useRef()
  const reload = () => run('Loading your videos…', async () => { setJobs(await T.listJobs(w)); setVideos(await T.listFrameVideos(w)) })
  useEffect(() => { reload() }, [])
  if (job) return <Editor w={w} run={run} initial={job} close={() => { setJob(null); reload() }} />
  const hit = t => t.toLowerCase().includes(q.trim().toLowerCase())
  const pick = x => run('Opening video…', async () => setJob(T.newJob({ ...x, fileId: await T.findOutput(x.outputFolderId) })))
  const addLink = () => run('Checking the link…', async () => { const y = await G.ytInfo(url.trim()), id = G.ytId(url); if (!id) throw new Error('That is not a YouTube video link.'); setJob(T.newJob({ source: 'youtube', title: y.title || 'YouTube video', youtubeId: id, link: url.trim() })) })
  const upload = e => { const f = e.target.files[0]; e.target.value = ''; if (f) run('Uploading to Drive…', async () => setJob(T.newJob(await T.uploadSource(w, f)))) }
  return <main className="page"><h2>Translate a video</h2>
    <p className="muted">Pick a video, choose the parts and languages, and send it to the backend.</p>
    <input className="tr-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search your videos by name" aria-label="Search videos by name" />
    <div className="row tight"><input value={url} onChange={e => setUrl(e.target.value)} placeholder="Or paste your YouTube link" aria-label="YouTube link" /><button className="ghost" onClick={addLink}>Open link</button>
      <input ref={file} type="file" accept="video/*" hidden onChange={upload} /><button className="ghost" onClick={() => file.current.click()}>Upload a video</button></div>
    {jobs.length > 0 && <><h3>Your translations</h3><div className="cards">{jobs.filter(x => hit(x.video.title)).map(x => <button key={x.id} className="card tr-pick" onClick={() => setJob(x)}><b>{x.video.title}</b><small className="muted">{x.languages.map(name).join(', ')}</small><span className="pill">{x.status}</span></button>)}</div></>}
    <h3>Frame videos</h3>
    {videos && !videos.filter(x => hit(x.title)).length && <p className="muted">No finished video matches. Paste a link or upload the file instead.</p>}
    <div className="cards">{(videos || []).filter(x => hit(x.title)).map(x => <button key={x.outputFolderId} className="card tr-pick" onClick={() => pick(x)}><b>{x.title}</b><small className="muted">{x.from}</small></button>)}</div>
  </main>
}
