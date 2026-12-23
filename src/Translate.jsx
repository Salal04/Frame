import { useEffect, useRef, useState } from 'react'
import * as G from './drive.js'
import * as T from './translate.js'
import { VOICES, fmtT, parseT } from './config.js'
import { loadYT } from './SummaryTrim.jsx'
import ClipCutter from './ClipCutter.jsx'
import DubReview from './DubReview.jsx'
import * as P from './playlist.js'
import './translate.css'

const name = k => T.T_LANGS.find(l => l[0] === k)?.[1] || k
const Seg = ({ value, set, options }) => <div className="seg tabs">{options.map(([k, l]) => <button key={k} type="button" className={value === k ? 'on' : ''} onClick={() => set(k)}>{l}</button>)}</div>
const Check = ({ on, set, children }) => <label className="chk"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} />{children}</label>

function Editor({ w, run, initial, close }) {
  const [j, setJ] = useState(initial), [now, setNow] = useState(0), [dur, setDur] = useState(initial.video.seconds || 0), [src, setSrc] = useState(''), [msg, setMsg] = useState('')
  const box = useRef(), player = useRef(), ctl = useRef(null), v = j.video, yt = v.source === 'youtube', locked = T.LOCKED.includes(j.status)
  const put = (key, patch) => { setMsg(''); setJ(c => ({ ...c, [key]: { ...c[key], ...patch } })) }
  const set = patch => { setMsg(''); setJ(c => ({ ...c, ...patch })) }
  useEffect(() => {
    let dead = false, tick, url
    if (yt) loadYT().then(YT => {
      if (dead) return
      const d = document.createElement('div'); box.current.replaceChildren(d)
      player.current = new YT.Player(d, { videoId: v.youtubeId, width: '100%', height: '100%', events: { onReady: e => {
        const p = e.target; setDur(Math.round(p.getDuration()))
        ctl.current = { seek: t => p.seekTo(t, true), play: () => p.playVideo(), pause: () => p.pauseVideo(), time: () => p.getCurrentTime() }
      } } })
      tick = setInterval(() => setNow(player.current?.getCurrentTime?.() || 0), 250)
    })
    else P.fileBlobUrl(v.fileId).then(u => { url = u; if (!dead) setSrc(u) }).catch(() => !dead && setMsg('Could not load the video for preview. Close it and open it again.'))
    return () => { dead = true; clearInterval(tick); ctl.current = null; player.current?.destroy?.(); if (url) URL.revokeObjectURL(url) }
  }, [])
  const ready = e => { const p = e.target; setDur(p.duration); ctl.current = { seek: t => { p.currentTime = t }, play: () => p.play(), pause: () => p.pause(), time: () => p.currentTime } }
  const multi = !!j.autodub?.enabled
  const setMulti = on => { setMsg(''); setJ(c => ({ ...c, autodub: { ...c.autodub, enabled: on }, voice: on && c.voice.timing === 'extend' ? { ...c.voice, timing: 'fit' } : c.voice })) }
  const nothing = !j.voice.enabled && j.captions.mode === 'off' && !j.banner.enabled && !j.metadata.title && !j.metadata.description && !j.metadata.thumbnailText
  const save = status => run('Saving translation settings…', async () => {
    if (!j.languages.length) return setMsg('Choose at least one language.')
    if (nothing) return setMsg('Turn on voice, captions, the title strip or title translation.')
    if (j.banner.enabled && !j.banner.text.trim()) return setMsg('Write the title strip text, or turn the strip off.')
    setJ(await T.saveJob(w, { ...j, status, output: j.parts.length ? j.output || 'merge' : 'full', video: { ...v, seconds: dur } }))
    setMsg(status === 'Waiting' ? 'Sent. The backend can pick it up now.' : 'Saved as a draft.')
  })
  const { voice: vo, captions: c, banner: b, metadata: m } = j
  return <main className="page">
    <button className="ghost sm" onClick={close}>← All videos</button>
    <h2>{v.title}</h2>
    <div className="tr-stage">
      <div className="player">{yt ? <div ref={box} style={{ height: '100%' }} /> : src ? <video src={src} controls playsInline onLoadedMetadata={ready} onTimeUpdate={e => setNow(e.target.currentTime)} /> : <p className="tr-load">Loading video…</p>}</div>
      {c.mode !== 'off' && <span className={`tr-cap ${c.position} ${c.size}`}>{c.mode === 'bilingual' ? 'Original line\nTranslated line' : 'Translated caption'}</span>}
      {b.enabled && <span className="tr-banner" style={{ background: b.color }}>{b.text || 'Your title here'}</span>}
    </div>
    {(j.error || j.autodubSummary || j.outputs?.length > 0) && <section className="card tr-results"><h3>Results</h3>
      {j.error && <p className="note" role="alert">{j.error}</p>}
      {j.autodubSummary && <small className="muted">{j.autodubSummary}</small>}
      {j.outputs?.map(o => <a key={o.link + o.name} href={o.link} target="_blank" rel="noreferrer">{o.name}</a>)}
    </section>}
    <fieldset className="tr-form" disabled={locked}>
      {multi && <DubReview outputs={j.outputs} edits={j.autodub.edits || {}} setEdits={edits => set({ autodub: { ...j.autodub, edits } })} />}
      <ClipCutter clips={j.parts} setClips={parts => set({ parts })} output={j.output || 'merge'} setOutput={output => set({ output })} dur={dur} now={now} ctl={ctl} locked={locked} />
      <section className="card"><h3>Languages</h3>
        <div className="chips">{T.T_LANGS.map(([k, l]) => <Check key={k} on={j.languages.includes(k)} set={on => set({ languages: on ? [...j.languages, k] : j.languages.filter(x => x !== k) })}>{l}</Check>)}</div>
        <label>Spoken language in the video<select value={j.sourceLanguage || ''} onChange={e => set({ sourceLanguage: e.target.value })}>
          <option value="">Detect automatically</option>{T.T_LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <div className="tr-field">Wording<Seg value={vo.wording} set={x => put('voice', { wording: x })} options={[['everyday', 'Everyday, keeps English tech words'], ['pure', 'Pure language'], ['formal', 'Formal'], ['kids', 'Simple, for kids']]} /></div>
        <label>Never translate these words<input value={j.glossary} onChange={e => set({ glossary: e.target.value })} placeholder="Frame AI, PyTorch, people’s names" /></label>
      </section>
      <section className="card"><h3>Voice</h3>
        <Check on={vo.enabled} set={x => put('voice', { enabled: x })}>Translate the voice</Check>
        {vo.enabled && <>
          <div className="tr-field">Who is speaking?<Seg value={multi ? 'multi' : 'one'} set={x => setMulti(x === 'multi')} options={[['one', 'One narrator voice'], ['multi', 'A voice for each speaker']]} /></div>
          {multi ? <small className="muted">The backend finds each speaker, gives each one their own voice and keeps the original timing. You can correct names, voices and lines after the first run.</small> : <>
            <label>Narrator<select value={vo.name} onChange={e => put('voice', { name: e.target.value })}>{VOICES.map(([n, t, d]) => <option key={n} value={n}>{n}: {t}, {d}</option>)}</select></label>
            <label>Tone<input value={vo.tone} placeholder="e.g. calm and friendly (optional)" onChange={e => put('voice', { tone: e.target.value })} /></label></>}
          <div className="tr-field">Original voice<Seg value={vo.original} set={x => put('voice', { original: x })} options={[['duck', 'Keep quietly underneath'], ['remove', 'Remove']]} /></div>
          {vo.original === 'duck' && <label>Original volume {vo.duckPercent}%<input type="range" min="3" max="40" value={vo.duckPercent} onChange={e => put('voice', { duckPercent: +e.target.value })} /></label>}
          <div className="tr-field">If the translation runs longer<Seg value={vo.timing} set={x => put('voice', { timing: x })} options={[['fit', 'Speak a bit faster'], ['shorten', 'Shorten the sentence'], ...(multi ? [] : [['extend', 'Hold the picture']])]} /></div>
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
