import { useState } from 'react'
import * as P from './playlist.js'
import { GLOBAL_DEFAULTS } from './config.js'

const API = 'https://generativelanguage.googleapis.com/v1beta/models'
const TIERS = { light: 'Fast work', medium: 'Plans and search', code: 'Code', tts: 'Voice', transcription: 'Transcription' }
const mask = k => k.slice(0, 6) + '…' + k.slice(-4)

async function diagnose(key) {
  const head = { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, names = []
  let page = ''
  do {
    const r = await fetch(`${API}?pageSize=1000${page && '&pageToken=' + page}`, { headers: head }), j = await r.json().catch(() => ({}))
    if (!r.ok) return r.status >= 500
      ? { steps: [['warn', `Google’s server has a problem (${r.status}). Your key is not proven bad. Try again later.`]] }
      : { steps: [['bad', `The problem is the key, not Frame AI. Google says: ${j.error?.message || r.status}`], ['warn', 'Make a new key at aistudio.google.com/apikey and paste it here.']] }
    names.push(...(j.models || []).map(m => m.name.replace('models/', ''))); page = j.nextPageToken || ''
  } while (page)
  const picks = {}
  Object.keys(TIERS).forEach(t => { picks[t] = GLOBAL_DEFAULTS.models[t].filter(m => names.includes(m)) })
  const steps = [['ok', 'The key is accepted by Google.'], [picks.light.length ? 'ok' : 'warn', `${names.length} models are open to this key.`]]
  let live = ''
  for (const m of picks.light.slice(0, 3)) {
    const r = await fetch(`${API}/${m}:generateContent`, { method: 'POST', headers: head, body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply OK' }] }] }) })
    if (r.ok) { live = m; break }
    const j = await r.json().catch(() => ({}))
    steps.push([r.status === 429 ? 'warn' : 'bad', r.status === 429 ? `${m}: free quota is used up right now. The key is fine.` : `${m}: ${j.error?.message || r.status}`])
  }
  steps.push(live ? ['ok', `Live test passed on ${live}. If the app still fails, the fault is in the app: send the error from Run.`] : ['warn', 'No model answered the live test. Read the lines above.'])
  return { steps, picks, names, key, live }
}

export default function KeyDoctor({ g, run }) {
  const [key, setKey] = useState(''), [res, setRes] = useState(null), [done, setDone] = useState('')
  const saved = [...new Set([...g.cfg.keys.gemini, ...g.cfg.keys.tts])]
  const check = k => { setRes(null); setDone(''); run('Checking your key…', async () => { try { setRes(await diagnose(k.trim())) } catch { setRes({ steps: [['bad', 'Could not reach Google. Check your internet, VPN or ad blocker. The key was not tested.']] }) } }) }
  const apply = () => run('Adding to Control room…', async () => {
    const c = structuredClone(g.cfg)
    if (!c.keys.gemini.includes(res.key)) c.keys.gemini.unshift(res.key)
    Object.keys(TIERS).forEach(t => { if (res.picks[t].length) c.models[t] = [...new Set([...res.picks[t], ...c.models[t].filter(m => res.names.includes(m))])] })
    await P.saveGlobal(g, c); setDone('Key and models are saved in Control room.')
  })
  return <main className="page"><h2>Key doctor</h2>
    <p className="muted">Find out whether the fault is your Gemini key or the app, and pick the right models.</p>
    <div className="row"><input type="password" value={key} onChange={e => setKey(e.target.value)} onKeyDown={e => e.key === 'Enter' && key.trim() && check(key)} placeholder="Paste a Gemini API key" /><button className="cta sm" disabled={!key.trim()} onClick={() => check(key)}>Check key</button></div>
    {!!saved.length && <div className="row tight">Or check a saved key: {saved.map(k => <button key={k} className="ghost sm" onClick={() => check(k)}>{mask(k)}</button>)}</div>}
    {res && <div className="steps">{res.steps.map(([s, t], i) => <div key={i} className={'step ' + s}>{t}</div>)}</div>}
    {res?.picks && <div className="panel"><h3>Recommended for you</h3>
      {Object.entries(TIERS).map(([t, l]) => <div key={t}><b>{l}</b><div className="mchips">{res.picks[t].length ? res.picks[t].slice(0, 4).map((m, i) => <span key={m} className={i ? '' : 'rec'}>{i ? m : '★ ' + m}</span>) : <span>None available, current list kept</span>}</div></div>)}
      <div className="row"><button className="cta sm" onClick={apply}>Add key and models to Control room</button>{done && <span className="ok">{done}</span>}</div></div>}
  </main>
}
