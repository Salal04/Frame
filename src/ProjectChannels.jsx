import { useState, useEffect } from 'react'
import * as S from './social.js'
import * as X from './socialPlan.js'
import * as C from './channels.js'
import './channels.css'

// Project level: which social channels this playlist (or Singles) sends to by default.
// Controlled: value = project_config.social, onChange(next). The planner in Social > Videos starts from this and
// lets you change it by hand for every upload batch.
const MODES = [
  ['primary', 'First channel of each platform', 'The same as before channels existed: one YouTube channel, one Facebook page, and so on.'],
  ['all', 'Every channel I have connected', 'Each finished video goes to all your channels. Good for a brand that lives everywhere.'],
  ['pick', 'Only these channels', 'You choose below. Different playlists can send to different channels.']]

export default function ProjectChannels({ w, value, onChange }) {
  const [soc, setSoc] = useState(null), [err, setErr] = useState('')
  useEffect(() => { let live = true; S.loadSocial(w).then(s => live && setSoc(s)).catch(e => live && setErr(e.message || 'Could not read the Social setup.')); return () => { live = false } }, [])
  const v = { mode: 'primary', channels: [], ...(value || {}) }, set = patch => onChange({ ...v, ...patch })
  if (err) return <p className="bad">{err}</p>
  if (!soc) return <p className="muted">Reading your channels…</p>
  const chs = soc.cfg.channels, groups = soc.cfg.groups || []
  if (!chs.length) return <p className="note">No channel yet. Add your YouTube channels, Facebook pages, TikTok and Instagram accounts in <b>Social → Setup</b>, then come back and choose where this playlist goes.</p>
  const picked = v.mode === 'pick' ? v.channels : C.routeFor(v, chs)
  const toggle = id => set({ mode: 'pick', channels: picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id] })
  return <div>
    <p className="muted">Where the finished videos of this playlist go by default. When you schedule, you can still change it for any video, one by one.</p>
    {MODES.map(([k, l, h]) => <label key={k} className="chk" style={{ alignItems: 'flex-start' }}><input type="radio" name="proj-social" checked={v.mode === k} onChange={() => set({ mode: k, channels: k === 'pick' ? picked : v.channels })} /><span><b>{l}</b><br /><small className="hint">{h}</small></span></label>)}
    {v.mode === 'pick' && <>
      {groups.length > 0 && <div className="chn-chips"><small className="muted">Quick pick:</small>{groups.map(g => <button type="button" key={g.id} className="chn-chip" onClick={() => set({ channels: C.groupIds(g, chs) })}>{g.name}</button>)}</div>}
      <div className="chn-chips">{chs.map(c => <button type="button" key={c.id} className={'chn-chip' + (picked.includes(c.id) ? ' on' : '') + (C.chReady(c) ? '' : ' dim')} onClick={() => toggle(c.id)}><i style={{ background: c.color }} />{c.label}<small className="muted">{X.platformOf(c.platform).name}</small>{!C.chReady(c) && <small className="bad">⚠</small>}</button>)}</div>
      {!picked.length && <p className="note">No channel ticked, so videos of this playlist are not sent anywhere until you tick one in the planner.</p>}</>}
    {v.mode !== 'pick' && <div className="chn-chips"><small className="muted">Goes to:</small>{chs.filter(c => picked.includes(c.id)).map(c => <span key={c.id} className="chn-mini"><i style={{ background: c.color }} />{c.label}</span>)}</div>}
  </div>
}
