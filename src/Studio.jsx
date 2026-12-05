import { useState, useEffect, useRef } from 'react'
import * as P from './playlist.js'
import { VOICES, TRANSLATE_LANGS, normLangs, isCustomVoice, voiceLabel, STYLE_PRESETS, PROJECT_FIELDS, GLOBAL_FIELDS, GLOBAL_DEFAULTS, LIST_PATHS, LIST_INFO, SAMPLE, csv, getPath, setPath, ttsNote } from './config.js'
import { previewVoice } from './tts.js'
import Robot from './Robot.jsx'
import { connectBackend } from './drive.js'
import { EnginePicker } from './Engine.jsx'
import Blocks from './Blocks.jsx'
import { VoicePicker } from './VoiceLab.jsx'
import ProjectChannels from './ProjectChannels.jsx'

// ---------- one generic input: [path, label, type, hint, options] ----------
function Field({ d, value, onChange }) {
  const [, label, type, hint0, opts] = d, hint = typeof hint0 === 'function' ? hint0(value) : hint0
  if (type === 'bool') return <label className="chk"><input type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} />{label}</label>
  if (type === 'langs') { const on = normLangs(value); return <fieldset className="wide langs"><legend>{label}</legend>
    <div className="chips">{TRANSLATE_LANGS.map(([k, l]) => <label key={k} className="chk"><input type="checkbox" checked={on.includes(k)} onChange={e => onChange(e.target.checked ? [...on, k] : on.filter(x => x !== k))} />{l}</label>)}</div>
    {hint && <small className="hint">{hint}</small>}</fieldset> }
  if (type === 'textarea') return <label className="wide">{label}<textarea rows={4} value={value ?? ''} onChange={e => onChange(e.target.value)} />{hint && <small className="hint">{hint}</small>}</label>
  return <label>{label}
    {type === 'select'
      ? <select value={value ?? ''} onChange={e => onChange(e.target.value)}>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      : <input type={type === 'number' ? 'number' : 'text'} value={value ?? ''} onChange={e => onChange(type === 'number' ? (e.target.value === '' ? '' : +e.target.value) : e.target.value)} />}
    {hint && <small className="hint">{hint}</small>}</label>
}

// ---------- playlist defaults (project_config.json) ----------
// Small blocks: open one, change it, "Save & next" saves the whole settings file and opens the next block.
const PS_GROUPS = [
  ['lang', 'Language and audience', ['language', 'translate_to', 'screen_language', 'audience', 'description']],
  ['shape', 'Shape and length', ['aspect', 'minutes', 'scene_sec', 'chapter_min', 'max_scenes']],
  ['research', 'Web research', ['web_research']],
  ['quality', 'Quality and repairs', ['quality', 'retries', 'min_steps_per_sentence', 'allow_latex']]]
export function ProjectSettings({ cfg, save, run, single, w }) {
  const [d, setD] = useState(cfg), put = (k, v) => setD(x => ({ ...x, [k]: v }))
  const field = k => { const f = PROJECT_FIELDS.find(x => x[0] === k); return !f || (single && k === 'description') ? null : <Field key={k} d={f} value={d[k]} onChange={v => put(k, v)} /> }
  const saveAll = () => run('Saving playlist settings…', async () => { await save(single ? { ...d, description: '' } : d); return true })
  const items = [
    PS_GROUPS[0], PS_GROUPS[1],
    ['engine', 'Video engine'], PS_GROUPS[2]].map(([id, title, keys]) => id === 'engine'
    ? { id, title, note: d.engine || 'auto', body: <EnginePicker engine={d.engine} fixed={d.engine_fixed} est={{ minutes: d.minutes, scene_sec: d.scene_sec, quality: d.quality, max_scenes: d.max_scenes, engine: d.engine }}
        onEngine={v => put('engine', v)} onFixed={v => put('engine_fixed', v)} /> }
    : { id, title, body: <div className="cols">{keys.map(field)}</div> })
  if (w) items.push({ id: 'social', title: 'Social channels', note: { primary: 'first channel of each platform', all: 'every channel', pick: `${(d.social?.channels || []).length} chosen` }[d.social?.mode || 'primary'], body: <ProjectChannels w={w} value={d.social} onChange={v => put('social', v)} /> })
  return <section><p className="muted">Starting point for every video in {single ? 'Singles' : 'this playlist'}. A video row can override the main ones.{single && ' Singles have no shared description.'}</p>
    <Blocks items={items} save={saveAll} stamp={d} />
    <p className="hint">Each block saves the whole settings file (project_config.json), so “Save &amp; next” keeps everything you changed so far.</p></section>
}

// ---------- narrator: one voice + one tone + one TTS model for the whole playlist ----------
export function Narrator({ cfg, save, g, run, onVoices }) {
  const keep = ['voice', 'tts_style', 'tts_engine', 'tts_model', 'tts_strict', 'cloud_voices']
  const [n, setN] = useState(() => Object.fromEntries(keep.map(k => [k, cfg[k]]))), [q, setQ] = useState(''), [url, setUrl] = useState(''), [now, setNow] = useState('')
  const au = useRef(), set = k => v => setN(x => ({ ...x, [k]: v }))
  const key = csv(g.keys.tts)[0] || csv(g.keys.gemini)[0], models = [...new Set([n.tts_model, ...csv(g.models.tts)].filter(Boolean))]
  const hear = voice => run(`${voice} is warming up…`, async () => {
    if (!key) throw new Error('Add a Gemini key in the Control room first.')
    const u = await previewVoice({ key, models, voice, style: n.tts_style, text: SAMPLE[cfg.language] || SAMPLE.en })
    setUrl(u); setNow(voice)
  })
  useEffect(() => { if (url && au.current) au.current.play().catch(() => {}) }, [url])
  const list = VOICES.filter(v => v.join(' ').toLowerCase().includes(q.toLowerCase()))
  const saveAll = () => run('Saving narrator…', async () => { await save({ ...cfg, ...n }); return true })
  const items = [
    { id: 'tone', title: 'Tone of delivery', note: n.tts_style, body: <>
      <label>Tone of delivery<input value={n.tts_style} onChange={e => set('tts_style')(e.target.value)} /></label>
      <div className="chips">{STYLE_PRESETS.map(s => <button key={s} className={'chip' + (n.tts_style === s ? ' on' : '')} onClick={() => set('tts_style')(s)}>{s}</button>)}</div></> },
    { id: 'voice', title: 'Voice', note: n.voice, body: <>
      <input placeholder="Search voices by name or tone, e.g. warm" value={q} onChange={e => setQ(e.target.value)} />
      <div className="voices">{list.map(([name, tone, feel]) => <div key={name} className={'voice' + (n.voice === name ? ' on' : '')}>
        <b>{name}</b><span className="tone">{tone}</span><small>{feel}</small>
        <div className="row tight"><button className="ghost sm" onClick={() => hear(name)}>{now === name ? 'Playing…' : 'Hear'}</button><button className={n.voice === name ? 'cta sm' : 'ghost sm'} onClick={() => set('voice')(name)}>{n.voice === name ? 'Chosen' : 'Choose'}</button></div></div>)}
        {!list.length && <p className="muted">No voice matches that.</p>}</div></> },
    { id: 'myvoice', title: 'My own voice', note: isCustomVoice(n.voice) ? voiceLabel(g, n.voice) : 'not used', body: <>
      <p className="muted">Narrate this playlist with a voice of your own. Your voices are made once on the <b>My voices</b> page; here you only choose one, then press Save.</p>
      <VoicePicker g={g} cfg={cfg} current={n.voice} onUse={set('voice')} onMake={onVoices} run={run} />
      {isCustomVoice(n.voice) && <p className="hint">Own voices only work with gemini-3.8 TTS models. Pin one in “Speech model” or leave it on Automatic: the backend skips older models for your voice.</p>}</> },
    { id: 'model', title: 'Speech model', note: n.tts_model || 'automatic', body: <>
      <p className="muted">The same voice name sounds slightly different on each model. Pin one so the whole playlist matches.</p>
      <div className="models">
        <label className={'model' + (!n.tts_model ? ' on' : '')}><input type="radio" name="m" checked={!n.tts_model} onChange={() => set('tts_model')('')} /><b>Automatic</b><small>First model in your list that has quota left</small></label>
        {csv(g.models.tts).map(m => <label key={m} className={'model' + (n.tts_model === m ? ' on' : '')}><input type="radio" name="m" checked={n.tts_model === m} onChange={() => set('tts_model')(m)} /><b>{m}</b><small>{ttsNote(m)}</small></label>)}</div>
      <label className="chk"><input type="checkbox" checked={!!n.tts_strict} onChange={e => set('tts_strict')(e.target.checked)} />Never fall back to another model (voice stays identical, but a run stops when this model is out of quota)</label></> },
    { id: 'engine', title: 'Speech engine', note: n.tts_engine, body: <>
      <div className="cols"><label>Speech engine<select value={n.tts_engine} onChange={e => set('tts_engine')(e.target.value)}>{[['auto', 'Auto: Gemini, then Cloud TTS'], ['gemini', 'Gemini only'], ['cloud', 'Cloud TTS only']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Cloud TTS voices<input value={n.cloud_voices} placeholder="Empty = default for the language" onChange={e => set('cloud_voices')(e.target.value)} /></label></div></> }]
  return <section>
    <div className="narr-head"><Robot mood={now ? 'talk' : 'idle'} size={84} /><div><h3>Narrator for this playlist</h3>
      <p className="muted">Pick once and every video sounds the same. Press Hear to test it with your own key.</p></div></div>
    <audio ref={au} src={url} onEnded={() => setNow('')} hidden />
    <Blocks items={items} save={saveAll} stamp={n} />
    <p className="hint">Each block saves the whole narrator, so “Save &amp; next” keeps everything you changed so far. New videos use it.</p></section>
}

// ---------- thumbnails ----------
const FONTS = ['Fredoka', 'Noto Naskh Arabic', 'Arial']
const slug = s => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'thumb'
function drawThumb(cv, img, text, t) {
  const W = 1280, H = 720, c = cv.getContext('2d'); cv.width = W; cv.height = H
  if (img) { const s = Math.max(W / img.width, H / img.height); c.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s) }
  else { const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#8aa0ff'); g.addColorStop(1, '#ffb59a'); c.fillStyle = g; c.fillRect(0, 0, W, H) }
  if (t.shade) { const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(32,26,76,.7)'); g.addColorStop(1, 'rgba(32,26,76,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H) }
  c.font = `700 ${t.size}px "${t.font}", sans-serif`; c.direction = /[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr'; c.textAlign = t.align; c.textBaseline = 'middle'
  const mw = W * t.maxWidth / 100, lines = []; let cur = ''
  for (const w of text.split(/\s+/)) { const tr = cur ? cur + ' ' + w : w; if (c.measureText(tr).width > mw && cur) { lines.push(cur); cur = w } else cur = tr }
  if (cur) lines.push(cur)
  const lh = t.size * 1.18, y0 = H * t.y / 100 - (lines.length - 1) * lh / 2, x = W * t.x / 100
  c.lineJoin = 'round'; c.lineWidth = t.size * .16; c.strokeStyle = t.stroke; c.fillStyle = t.color
  lines.forEach((l, i) => { c.strokeText(l, x, y0 + i * lh); c.fillText(l, x, y0 + i * lh) })
}

export function ThumbStudio({ p, cfg, save, rows, setRows, run, focus }) {
  const first = rows.find(r => r.row === +focus) || rows[0]
  const [th, setTh] = useState(cfg.thumb), [sel, setSel] = useState(first?.row || ''), [txt, setTxt] = useState(first?.thumbText || first?.title || ''), [img, setImg] = useState(null)
  const cv = useRef(), f = useRef(), row = rows.find(r => r.row === +sel), text = txt || 'Your video title'
  const pickRow = v => { setSel(v); const r = rows.find(x => x.row === +v); setTxt(r?.thumbText || r?.title || '') }
  const set = k => v => setTh({ ...th, [k]: v })
  useEffect(() => {
    let live = true, u
    if (!th.templateId) { setImg(null); return }
    P.fileBlobUrl(th.templateId).then(async x => { u = x; const i = new Image(); i.src = x; await i.decode(); live && setImg(i) }).catch(() => live && setImg(null))
    return () => { live = false; u && URL.revokeObjectURL(u) }
  }, [th.templateId])
  useEffect(() => {
    let live = true
    ;(async () => { try { await document.fonts.load(`700 ${th.size}px "${th.font}"`) } catch { /* font missing: canvas falls back */ } live && cv.current && drawThumb(cv.current, img, text, th) })()
    return () => { live = false }
  }, [img, text, th])
  const upload = e => { const x = e.target.files[0]; e.target.value = ''; if (x) run('Uploading template…', async () => { const t = { ...th, ...await P.uploadTemplate(p, x) }; setTh(t); await save({ ...cfg, thumb: t }) }) }
  const toDrive = () => run('Saving thumbnail to Drive…', async () => {
    if (!row) throw new Error('Pick a video first.')
    const b = await new Promise(r => cv.current.toBlob(r, 'image/png'))
    const link = await P.saveThumb(p, b, `${String(row.order || row.row).padStart(2, '0')}-${slug(row.title)}.png`)
    await P.saveVideo(p, { ...row, thumbText: txt, thumbLink: link }); setRows(await P.loadVideos(p))
  })
  const slider = (k, label, min, max) => <label>{label}: {th[k]}<input type="range" min={min} max={max} value={th[k]} onChange={e => set(k)(+e.target.value)} /></label>
  const saveStyle = () => run('Saving style…', async () => { await save({ ...cfg, thumb: th }); return true })
  const items = [
    { id: 'pick', title: 'Video and text', note: 'saved with the button under the picture', noSave: true, body: <>
      <label>Video<select value={sel} onChange={e => pickRow(e.target.value)}>{!rows.length && <option value="">Add a video first</option>}{rows.map(r => <option key={r.row} value={r.row}>{r.order || r.row}. {r.title}</option>)}</select></label>
      <label>Text on thumbnail<input value={txt} onChange={e => setTxt(e.target.value)} placeholder="Empty = video title" /></label>
      <small className="hint">Press “Save to Drive and sheet” under the picture to keep this video's thumbnail.</small></> },
    { id: 'template', title: 'Default template', note: th.templateName || 'none yet', noSave: true, body: <>
      <div className="row"><input ref={f} type="file" accept="image/*" hidden onChange={upload} /><button className="ghost" onClick={() => f.current.click()}>{th.templateId ? 'Change default template' : 'Upload default template'}</button><small className="muted">{th.templateName || 'No template yet: a clay gradient is used'}</small></div>
      <p className="hint">The default template belongs to the whole project. Every video without a thumbnail of its own uses it, and the backend writes that video's title on it with the style in the next blocks. Saved: {th.templateLink ? 'link ready for the backend' : 'upload one to get the link'}.</p></> },
    { id: 'text', title: 'Text size and position', body: <>
      <label>Font<select value={th.font} onChange={e => set('font')(e.target.value)}>{FONTS.map(x => <option key={x}>{x}</option>)}</select></label>
      {slider('size', 'Text size', 40, 220)}{slider('x', 'Horizontal position (%)', 0, 100)}{slider('y', 'Vertical position (%)', 5, 95)}{slider('maxWidth', 'Line width (%)', 20, 95)}</> },
    { id: 'colour', title: 'Colours and fade', body: <>
      <div className="row"><label>Text colour<input type="color" value={th.color} onChange={e => set('color')(e.target.value)} /></label><label>Outline<input type="color" value={th.stroke} onChange={e => set('stroke')(e.target.value)} /></label>
        <label>Align<select value={th.align} onChange={e => set('align')(e.target.value)}>{['left', 'center', 'right'].map(x => <option key={x}>{x}</option>)}</select></label></div>
      <label className="chk"><input type="checkbox" checked={th.shade} onChange={e => set('shade')(e.target.checked)} />Dark fade behind the text</label>
      <small className="hint">Saved as this playlist's thumbnail style.</small></> }]
  return <section className="thumb">
    <div><canvas ref={cv} className="canvas" aria-label="Thumbnail preview" />
      <div className="row"><button className="cta sm" onClick={toDrive}>Save to Drive and sheet</button>
        <button className="ghost" onClick={() => { const a = document.createElement('a'); a.href = cv.current.toDataURL('image/png'); a.download = `${slug(text)}.png`; a.click() }}>Download PNG</button></div></div>
    <div><Blocks items={items} save={saveStyle} stamp={th} /></div></section>
}

// ---------- Backend link: one refresh token for the GitHub secret ----------
function BackendLink({ run }) {
  const [tok, setTok] = useState(''), [copied, setCopied] = useState(false)
  const go = () => run('Connecting backend…', async () => { setTok(await connectBackend()); setCopied(false) })
  const copy = async () => { await navigator.clipboard.writeText(tok); setCopied(true) }
  return <section>
    <h3>Backend connection</h3>
    <p className="muted">The video backend runs in your own GitHub repository and needs permission to read this workspace. Connect once, then paste the token into your repository as the secret <b>GOOGLE_REFRESH_TOKEN</b> (Settings, Secrets and variables, Actions).</p>
    <div className="row"><button className="ghost" onClick={go}>{tok ? 'Create a new token' : 'Connect backend'}</button>
      {tok && <button className="cta sm" onClick={copy}>{copied ? 'Copied' : 'Copy token'}</button>}</div>
    {tok && <><label>Refresh token<input readOnly className="secret" value={tok} onFocus={e => e.target.select()} /></label>
      <small className="hint">Shown once. Anyone with this token can read your Frame AI files, so paste it only into your own repository secrets.</small></>}
  </section>
}

// ---------- Control room: global config file ----------
export function ControlRoom({ g, run }) {
  const init = () => { let d = structuredClone(g.cfg); LIST_PATHS.forEach(p => { d = setPath(d, p, getPath(d, p).join('\n')) }); return d }
  const [d, setD] = useState(init), [show, setShow] = useState(false), [ok, setOk] = useState(false)
  const put = (p, v) => { setD(setPath(d, p, v)); setOk(false) }
  const out = () => { let o = structuredClone(d); LIST_PATHS.forEach(p => { o = setPath(o, p, csv(getPath(o, p))) }); return o }
  const list = p => <label key={p}>{LIST_INFO[p][0]}<textarea rows={p.startsWith('keys') ? 3 : 5} className={p.startsWith('keys') && !show ? 'secret' : ''} spellCheck="false" value={getPath(d, p)} onChange={e => put(p, e.target.value)} /><small className="hint">{LIST_INFO[p][1]}</small></label>
  const saveAll = () => run('Saving config to Drive…', async () => { await P.saveGlobal(g, out()); setOk(true); return true })
  const items = [
    { id: 'keys', title: 'Keys', note: 'API keys', body: <>{['keys.gemini', 'keys.tts', 'keys.cloudTts'].map(list)}
      <label className="chk"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} />Show keys</label></> },
    { id: 'models', title: 'Models', body: <><div className="cols">{LIST_PATHS.filter(p => p.startsWith('models')).map(list)}</div>
      <button className="ghost" onClick={() => { let n = d; LIST_PATHS.filter(p => p.startsWith('models')).forEach(p => { n = setPath(n, p, getPath(GLOBAL_DEFAULTS, p).join('\n')) }); setD(n); setOk(false) }}>Reset model lists to defaults</button></> },
    ...GLOBAL_FIELDS.map(([title, fs]) => ({ id: 'g-' + title, title, body: <div className="cols">{fs.map(f => <Field key={f[0]} d={f} value={getPath(d, f[0])} onChange={v => put(f[0], v)} />)}</div> }))]
  return <main className="page"><h2>Control room</h2>
    <p className="muted">These settings apply to every playlist. They live in <b>Frame AI / Application Config / frame_config.json</b> in your own Drive. The folder is private; do not share it, because it holds your API keys.</p>
    <BackendLink run={run} />
    <Blocks items={items} save={saveAll} stamp={d} />
    <p className="hint">Each block saves the whole config file, so “Save &amp; next” keeps everything you changed so far.</p></main>
}
