import { useState, useEffect, useMemo } from 'react'
import * as G from './drive.js'
import * as S from './social.js'
import * as X from './socialPlan.js'
import * as C from './channels.js'
import './channels.css'
import { Confirm } from './Classic.jsx'
import { useVideoList, snapGet } from './ListTools.jsx'
import Blocks, { Fold } from './Blocks.jsx'
import Review, { ReviewRow, IssueChip, headline } from './SocialReview.jsx'

// Social: decide WHICH finished video goes out on WHICH day, in WHAT order, and how it is cut into reels.
// The backend reads the day file (Frame AI/Social/Days/<date>.json), picks the time of day and uploads.
const isoNow = () => new Date().toISOString()
const ready = (cfg, pf) => C.platformReady(cfg, pf)   // at least one channel of the platform can upload
const kindLabel = (pf, it) => it.kind === 'video' ? 'Complete video' : X.reelTag(pf, it)

export default function Social({ w, run, pick }) {
  const [tab, setTab] = useState('videos'), [pool, setPool] = useState(null), [days, setDays] = useState({}), [soc, setSoc] = useState(null), [needs, setNeeds] = useState([])
  const load = () => run('Reading your videos and the schedule…', async () => {
    const s = await S.loadSocial(w), [d, n, p] = await Promise.all([S.loadDays(w), S.loadNeeds(w), S.loadPool(w)])
    setSoc(s); setDays(d); setNeeds(n); setPool(p)
  })
  const reload = async () => { const [d, n] = await Promise.all([S.loadDays(w), S.loadNeeds(w)]); setDays(d); setNeeds(n) }
  const saveCfg = async cfg => { await S.saveSocial(w, soc, cfg); setSoc({ ...soc }) }
  const clear = platforms => run('Clearing the request…', async () => { await S.clearNeeds(w, needs.filter(n => platforms.includes(n.platform) || !n.platform).map(n => n.id)); setNeeds(await S.loadNeeds(w)) })
  useEffect(() => { load() }, [])
  const vids = useMemo(() => pool ? S.poolVideos(pool) : [], [pool])
  if (!soc || !pool) return <main className="page"><h2>Social</h2><p className="muted">Reading your videos and the schedule…</p></main>

  const late = id => X.itemsOf(days, id).filter(e => e.eff === 'Missed' || e.eff === 'Failed').length
  return <main className="page"><h2>Social</h2>
    <p className="muted">Pick finished videos, the order, the days and how each one is cut into reels. You choose the <b>day</b>; the backend chooses the <b>time</b>. Every day gets its own file in <b>Frame AI / Social / Days</b>, and the backend uploads whatever is planned for that date.</p>
    {needs.length > 0 && <div className="note"><b>The backend is asking for something:</b>
      {needs.map(n => <div key={n.id || n.message}>{n.platform ? `${n.platform}: ` : ''}{n.message}</div>)}
      <div className="row tight"><button className="ghost sm" onClick={() => setTab('setup')}>Open Setup</button><button className="ghost sm" onClick={() => clear(needs.map(n => n.platform))}>Dismiss</button></div></div>}
    <div className="seg tabs">{[['videos', 'Videos'], ...X.PLATFORMS.map(p => [p.id, p.name + (late(p.id) ? ` (${late(p.id)})` : '')]), ['setup', 'Setup']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'videos' && <Videos w={w} run={run} pool={pool} days={days} soc={soc} reload={reload} pick={pick} goSetup={() => setTab('setup')} />}
    {X.PLATFORMS.map(p => tab === p.id && <Platform key={p.id} pf={p} w={w} run={run} soc={soc} days={days} reload={reload} saveCfg={saveCfg} vids={vids} goSetup={() => setTab('setup')} />)}
    {tab === 'setup' && <Setup w={w} run={run} soc={soc} saveCfg={saveCfg} clear={clear} />}
    <div className="row"><button className="ghost" onClick={() => run('Refreshing…', reload)}>Refresh schedule</button>
      <a className="ghost" target="_blank" rel="noreferrer" href={`https://drive.google.com/drive/folders/${w.social.folderId}`}>Open Social folder</a></div>
  </main>
}

// ====================================================================== VIDEOS: finished videos + planner
export function Videos({ w, run, pool, days, soc, reload, pick, goSetup }) {
  const vids = useMemo(() => S.poolVideos(pool), [pool]), by = useMemo(() => X.byVideoKey(days), [days])
  const found = !!pick && vids.some(v => v.key === pick)   // a video that was just saved in the Editor arrives already ticked
  const [order, setOrder] = useState(found ? [pick] : []), [only, setOnly] = useState('open')
  const shown = vids.filter(v => only === 'all' || !(by[v.key] || []).length)
  const toggle = k => setOrder(order.includes(k) ? order.filter(x => x !== k) : [...order, k])
  const { shown: tools, bar } = useVideoList(shown, { get: snapGet, statuses: ['Completed', 'Uploaded'] })
  const pickable = tools.filter(X.isReady)
  return <section>
    <div className="stats"><b>{vids.length}</b> finished videos <b>{vids.filter(v => (by[v.key] || []).length).length}</b> already planned <b>{vids.filter(v => !(by[v.key] || []).length).length}</b> not planned yet</div>
    <div className="row tight"><div className="seg tabs" style={{ margin: 0 }}>{[['open', 'Not planned yet'], ['all', 'All finished']].map(([k, l]) => <button key={k} className={only === k ? 'on' : ''} onClick={() => setOnly(k)}>{l}</button>)}</div>
      <button className="ghost sm" disabled={!pickable.length} onClick={() => setOrder([...order, ...pickable.map(v => v.key).filter(k => !order.includes(k))])}>Select all shown</button>
      <button className="ghost sm" disabled={!order.length} onClick={() => setOrder([])}>Clear ({order.length})</button></div>
    {pick && found && <p className="note">Your edited video is ticked below. Choose where and when it goes out, then review the text and thumbnail before adding it to the schedule.</p>}
    {pick && !found && <p className="note">Your edited video was saved, but it is not in the list yet. Press “Refresh schedule” at the bottom, or check that it is marked Completed in its playlist.</p>}
    <p className="hint">Tick videos in the order you want them to go out. The number on each video is its place in that order.</p>
    {order.length > 0 && <Planner w={w} run={run} vids={vids} order={order} setOrder={setOrder} soc={soc} days={days} done={reload} goSetup={goSetup} />}
    <div className="cards one">
      {!vids.length && <p className="muted">No finished video yet. A video appears here when its status is Completed in its playlist.</p>}
      {vids.length > 0 && !shown.length && <p className="muted">Every finished video is already planned. Switch to “All finished” to see them.</p>}
      {bar}
      {shown.length > 0 && !tools.length && <p className="muted">No finished video matches the search or filter. Press Reset above.</p>}
      {tools.map(v => { const n = order.indexOf(v.key), list = by[v.key] || [], sum = X.summarize(list)
        return <div className="panel sv" key={v.key}>
          <input type="checkbox" aria-label={`Select ${v.title}`} checked={n >= 0} disabled={!X.isReady(v)} onChange={() => toggle(v.key)} />
          <span className="num">{n >= 0 ? n + 1 : ''}</span>
          <div className="grow"><b>{v.title}</b><br /><small className="muted">{v.single ? 'Singles' : v.project}{v.minutes ? ` · ${v.minutes} min` : ''}{v.status === 'Uploaded' ? ' · marked Uploaded' : ''}{!X.isReady(v) ? ' · no output file yet, so it cannot be planned' : ''}</small>
            {sum.length > 0 && <div className="chips-s">{sum.map(s => <span key={s.key} className={'chip-s' + (s.late ? ' late' : s.done ? ' ok' : '')}>{s.text}{s.late ? ` · ${s.late} need a new day` : ''}</span>)}</div>}</div>
        </div> })}
    </div>
  </section>
}

export function Planner({ w, run, vids, order, setOrder, soc, days, done, goSetup }) {
  const cfg = soc.cfg, channels = cfg.channels, groups = cfg.groups || []
  const [start, setStart] = useState(X.addDays(X.todayISO(), 1)), [gap, setGap] = useState(1), [stagger, setStagger] = useState(0)
  // routeOv: what the user ticked by hand per video (a video with no entry follows its project's default channels). t: timing per channel.
  const [routeOv, setRouteOv] = useState({}), [t, setT] = useState({})
  const tc = id => ({ video: true, reel: true, offset: 0, perDay: 1, ...(t[id] || {}) })
  const [rl, setRl] = useState({ ...cfg.reels, manual: '', sourceText: '' }), [edits, setEdits] = useState({}), [rev, setRev] = useState(null), [showAll, setShowAll] = useState(false)
  const [again, setAgain] = useState(false)   // true = plan a video again even if it already has planned or uploaded items
  const chosen = order.map(k => vids.find(v => v.key === k)).filter(Boolean)
  const routeOf = v => routeOv[v.key] ?? C.routeFor(v.social, channels)
  const setRoute = (v, ids) => setRouteOv(o => ({ ...o, [v.key]: ids }))
  const toggleCell = (v, id) => { const r = routeOf(v); setRoute(v, r.includes(id) ? r.filter(x => x !== id) : [...r, id]) }
  const toggleRow = v => setRoute(v, routeOf(v).length ? [] : channels.map(c => c.id))
  const toggleCol = id => { const all = chosen.every(v => routeOf(v).includes(id)); setRouteOv(o => { const n = { ...o }; chosen.forEach(v => { const r = routeOf(v); n[v.key] = all ? r.filter(x => x !== id) : r.includes(id) ? r : [...r, id] }); return n }) }
  const applyAll = ids => setRouteOv(o => { const n = { ...o }; chosen.forEach(v => { n[v.key] = ids }); return n })
  const targets = Object.fromEntries(channels.map(c => [c.id, tc(c.id)]))
  const used = channels.filter(c => chosen.some(v => routeOf(v).includes(c.id)))
  const res = useMemo(() => { try { return X.buildEntries({ videos: chosen, start, gap, channels, route: Object.fromEntries(chosen.map(v => [v.key, routeOf(v)])), targets, stagger, reels: rl, cfg, existing: again ? new Set() : X.existingKeys(days), days }) } catch (e) { return { error: e.message } } }, [order.join('|'), start, gap, t, rl, days, again, routeOv, stagger, channels])
  const planned = useMemo(() => { const by = X.byVideoKey(days); return chosen.filter(v => (by[v.key] || []).length) }, [order.join('|'), days])
  // what the user changed in the review window, kept per upload so it survives a change of the planner settings
  const final = useMemo(() => (res.entries || []).map(e => { const k = X.dupKey(e.item); return edits[k] ? { ...e, item: X.applyPatch(e.item, edits[k]) } : e }), [res, edits])
  const set = (id, patch) => setT(o => ({ ...o, [id]: { ...tc(id), ...patch } }))
  const move = (i, d) => { const a = [...order], j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; setOrder(a) }
  const anyReel = used.some(c => tc(c.id).reel), anyVideo = used.some(c => X.platformOf(c.platform).hasVideo && tc(c.id).video)
  const nOn = chosen.reduce((n, v) => n + routeOf(v).length, 0)

  const byDay = {}; (res.entries || []).forEach(e => (byDay[e.date] ||= []).push(e.item))
  const dayList = Object.entries(byDay).sort(), warn = []
  // YouTube's upload quota belongs to the Google project, so ALL your YouTube channels count together
  dayList.forEach(([d, items]) => { const have = (days[d]?.items || []).filter(i => i.platform === 'youtube').length + items.filter(i => i.platform === 'youtube').length; if (have > X.YT_DAILY) warn.push(`${X.shortDay(d)} has ${have} YouTube uploads. All your YouTube channels share one API quota of about ${X.YT_DAILY} uploads a day, so some may fail.`) })
  ;[...new Set((res.entries || []).map(e => C.chanOf(e.item)))].forEach(id => { const c = channels.find(x => x.id === id); if (!C.chReady(c)) warn.push(`${c?.label || 'A channel'} is not connected yet (see Setup). Its items wait until it is.`) })
  if (res.noRoute?.length) warn.push(`${res.noRoute.length} selected video${res.noRoute.length > 1 ? 's have' : ' has'} no channel ticked, so ${res.noRoute.length > 1 ? 'they are' : 'it is'} left out: ${res.noRoute.map(v => v.title).join(', ').slice(0, 90)}.`)
  { const same = {}; (res.entries || []).forEach(e => { if (e.item.kind !== 'video') return; (same[`${e.item.video.key}|${e.item.platform}|${e.date}`] ||= new Set()).add(C.chanOf(e.item)) })
    const n = Object.values(same).filter(x => x.size > 1).length
    if (n) warn.push(`${n} complete video${n > 1 ? 's go' : ' goes'} to more than one channel of the same platform on the same day. “Stagger channels” below spreads them over several days, so your channels do not post identical videos together.`) }
  const partsSec = (() => { try { return X.parseRanges(rl.sourceText).reduce((a, [s, e]) => a + e - s, 0) } catch { return 0 } })()
  const baseSec = rl.cut === 'manual' || rl.source === 'auto' ? 0 : rl.source === 'parts' ? partsSec : (chosen[0]?.minutes || 0) * 60
  const est = anyReel && rl.cut !== 'manual' && rl.countMode !== 'auto' && baseSec ? Math.round(baseSec / Math.max(1, +rl.count || 1)) : 0
  if (est > 90) warn.push(`With ${rl.count} reels, ${rl.source === 'parts' ? 'the chosen parts give' : `a ${chosen[0].minutes}-minute video gives`} about ${est} seconds each. That is long for a reel; add more parts.`)
  if (anyReel && rl.cut !== 'manual' && rl.countMode === 'auto') warn.push('The backend decides how many reels each video gives, so each video shows as one reels batch here. The backend spreads them over the following days, at the “reels a day” you set.')
  if (anyReel && rl.cut !== 'manual' && rl.countMode === 'max') warn.push(`Up to ${rl.count} reels per video are planned. If the backend makes fewer, the unused ones are marked Skipped.`)
  const tag = items => { const g = {}; items.forEach(i => { const P = X.platformOf(i.platform), who = i.channel?.label || P.name, k = i.kind === 'video' ? `${who} video` : `${who} ${P.reelName.toLowerCase()}${i.reel?.flex === 'auto' ? ' (backend decides how many)' : i.reel?.flex === 'max' ? ' (up to)' : ''}`; g[k] = (g[k] || 0) + 1 }); return Object.entries(g).map(([k, n]) => k.includes('decides') ? k : `${k} ×${n}`).join(' · ') }
  const go = () => run('Writing the day files…', async () => { await S.addEntries(w, final); setOrder([]); await done() })

  return <div className="panel plan">
    <h3>Plan {chosen.length} video{chosen.length > 1 ? 's' : ''}</h3>
    <ol className="queue">{chosen.map((v, i) => <li key={v.key}><b>{v.title}</b> <span className="muted">{v.single ? 'Singles' : v.project}</span>
      {routeOf(v).map(id => channels.find(c => c.id === id)).filter(Boolean).map(c => <span key={c.id} className="chn-mini" style={{ marginLeft: 6 }}><i style={{ background: c.color }} />{C.shortLabel(c, 14)}</span>)}
      <button className="ghost sm" aria-label="Move earlier" disabled={!i} onClick={() => move(i, -1)}>↑</button><button className="ghost sm" aria-label="Move later" disabled={i === chosen.length - 1} onClick={() => move(i, 1)}>↓</button>
      <button className="ghost sm" aria-label="Remove from selection" onClick={() => setOrder(order.filter(k => k !== v.key))}>×</button></li>)}</ol>

    <div className="cols"><label>First video goes out on<input type="date" value={start} min={X.todayISO()} onChange={e => setStart(e.target.value)} /></label>
      {anyVideo && <label>Days between one complete video and the next<input type="number" min="0" value={gap} onChange={e => setGap(e.target.value)} /><small className="hint">0 = all on the same day, 1 = one a day, 2 = every other day. Counted separately for every channel.</small></label>}</div>

    {(planned.length > 0 || again) && <div className="note">
      <label className="chk"><input type="checkbox" checked={again} onChange={e => setAgain(e.target.checked)} />Schedule again, even if already planned or uploaded</label>
      <small className="hint">{planned.length > 0 ? `${planned.length} selected video${planned.length > 1 ? 's' : ''} already ${planned.length > 1 ? 'have' : 'has'} uploads planned or done (${planned.map(v => v.title).join(', ').slice(0, 80)}). ` : ''}Turn this on to add them to the schedule once more. Uploads already on a channel are skipped, so a channel you add later gets only its own new uploads.</small></div>}

    <Fold title="Where it goes" open note={channels.length ? `${nOn} place${nOn === 1 ? '' : 's'} ticked on ${used.length} channel${used.length === 1 ? '' : 's'}` : 'no channels yet'}>
      {!channels.length ? <p className="note">No channel yet. <button className="link" onClick={goSetup}>Add your channels in Setup</button> and this table fills up.</p> : <>
        <p className="hint">Every video starts with the channels its project chose (Playlist → Settings → Social channels). Tick or untick any box to change it for this batch only. Click a channel name to flip the whole column, or a video name to flip its whole row.</p>
        <div className="chn-chips"><small className="muted">Everyone goes to:</small>
          {groups.map(g => <button type="button" key={g.id} className="chn-chip" onClick={() => applyAll(C.groupIds(g, channels))}>{g.name}</button>)}
          <button type="button" className="chn-chip" onClick={() => applyAll(channels.map(c => c.id))}>Every channel</button>
          <button type="button" className="chn-chip" onClick={() => applyAll([])}>Nowhere</button>
          <button type="button" className="chn-chip" onClick={() => setRouteOv({})}>↺ Project defaults</button></div>
        <div className="chn-scroll"><table className="chn-matrix"><thead><tr><th>Video</th>{channels.map(c => <th key={c.id}><button type="button" className="chn-col" title={`Flip ${c.label} for every video`} onClick={() => toggleCol(c.id)}><span><i style={{ background: c.color }} /> {C.shortLabel(c)}</span><small>{X.platformOf(c.platform).name}</small>{!C.chReady(c) && <em title="Not connected yet">⚠</em>}</button></th>)}</tr></thead>
          <tbody>{chosen.map(v => <tr key={v.key} className={routeOf(v).length ? '' : 'off'}><td><button type="button" className="chn-row" title={v.title} onClick={() => toggleRow(v)}>{v.title}</button></td>
            {channels.map(c => <td key={c.id}><input type="checkbox" aria-label={`${v.title} on ${c.label}`} checked={routeOf(v).includes(c.id)} onChange={() => toggleCell(v, c.id)} /></td>)}</tr>)}</tbody></table></div></>}
    </Fold>

    {used.length > 0 && <Fold title="When each channel gets it" note={`${used.length} channel${used.length === 1 ? '' : 's'}`}>
      {used.map(c => { const P = X.platformOf(c.platform), x = tc(c.id); return <div className="target" key={c.id}>
        <span className="chn-tag"><i style={{ background: c.color }} />{c.label}<small>{P.name}</small></span>
        {P.hasVideo && <label className="chk"><input type="checkbox" checked={x.video} onChange={e => set(c.id, { video: e.target.checked })} />Complete video</label>}
        <label className="chk"><input type="checkbox" checked={x.reel} onChange={e => set(c.id, { reel: e.target.checked })} />{P.reelName}</label>
        <span className="inl">starts +<input className="mini" type="number" min="0" value={x.offset} onChange={e => set(c.id, { offset: e.target.value })} /> day(s)</span>
        {x.reel && <span className="inl"><input className="mini" type="number" min="1" value={x.perDay} onChange={e => set(c.id, { perDay: e.target.value })} /> reel(s) a day</span>}
        {!C.chReady(c) && <small className="bad">not connected</small>}</div> })}
      {used.some((c, i) => used.findIndex(d => d.platform === c.platform) !== i) && <label>Stagger channels of the same platform by<input className="mini" type="number" min="0" value={stagger} onChange={e => setStagger(e.target.value)} style={{ width: 80, marginLeft: 8 }} /> day(s)<small className="hint">The 2nd YouTube channel starts this many days after the 1st, the 3rd after the 2nd, and so on. 0 = all channels together.</small></label>}
      <p className="hint">“+ days” delays that channel after the start day. Reels go out in the order you chose, the number a day that you set for each channel. Days that already hold that many are skipped. YouTube and Facebook can get the complete video and the reels; TikTok and Instagram only get reels.</p>
    </Fold>}


    {anyReel && <Fold title="How to make the reels" note={`${rl.countMode === 'auto' ? 'backend decides' : rl.count + ' per video'}`}>
      <div className="cols">
        {rl.cut !== 'manual' && <label>Which part of the video<select value={rl.source} onChange={e => setRl({ ...rl, source: e.target.value })}>{X.SOURCES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><small className="hint">{X.SOURCES.find(c => c[0] === rl.source)?.[2]}</small></label>}
        {rl.cut !== 'manual' && <label>How many reels<select value={rl.countMode} onChange={e => setRl({ ...rl, countMode: e.target.value, cut: e.target.value === 'auto' && rl.cut === 'equal' ? 'auto' : rl.cut })}>{X.COUNTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><small className="hint">{X.COUNTS.find(c => c[0] === rl.countMode)?.[2]}</small></label>}
        {rl.cut !== 'manual' && rl.countMode !== 'auto' && <label>{rl.countMode === 'max' ? 'Up to' : 'Number of'} reels per video<input type="number" min="1" max="60" value={rl.count} onChange={e => setRl({ ...rl, count: e.target.value })} />{est > 0 && <small className="hint">About {est} seconds each{rl.source === 'parts' ? '' : ' for the first video'}.</small>}</label>}
        {(rl.cut === 'manual' || rl.source !== 'auto') && <label>How to cut<select value={rl.cut} onChange={e => setRl({ ...rl, cut: e.target.value })}>{X.CUTS.filter(c => !(rl.countMode === 'auto' && c[0] === 'equal')).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><small className="hint">{X.CUTS.find(c => c[0] === rl.cut)?.[2]}</small></label>}
        <label>Vertical format<select value={rl.fit} onChange={e => setRl({ ...rl, fit: e.target.value })}><option value="blur">Whole picture on a blurred background</option><option value="crop">Centre crop to fill the screen</option></select></label>
        <label className="chk"><input type="checkbox" checked={rl.partLabel} onChange={e => setRl({ ...rl, partLabel: e.target.checked })} />Show “Part 1/5” on the reel</label></div>
      {rl.cut !== 'manual' && rl.source === 'parts' && <label>Parts of the video to use, one per line<textarea rows={3} spellCheck="false" value={rl.sourceText} placeholder={'0:30-3:00\n5:00-8:20'} onChange={e => setRl({ ...rl, sourceText: e.target.value })} /><small className="hint">Minutes:seconds. Reels are made only from these parts. The same parts are used for every selected video, so use this for one video at a time.</small></label>}
      {rl.cut === 'manual' && <label>Time ranges, one reel per line<textarea rows={4} spellCheck="false" value={rl.manual} placeholder={'0:00-0:45\n0:45-1:30\n1:30-2:20'} onChange={e => setRl({ ...rl, manual: e.target.value })} /><small className="hint">Minutes:seconds. The same ranges are used for every selected video, so use this for one video at a time.</small></label>}
      <p className="hint">The same cuts are used for every channel: YouTube Shorts, Facebook Reels, TikTok and Instagram. The backend reads these settings and cuts the reels itself.</p></Fold>}

    <h4>Preview</h4>
    {res.error ? <p className="bad">{res.error}</p> : <>
      <p>{res.entries.length} upload{res.entries.length === 1 ? '' : 's'} over {dayList.length} day{dayList.length === 1 ? '' : 's'}{res.skipped.length > 0 && <span className="muted"> · {res.skipped.length} skipped because they are already planned (tick “Schedule again” above to add them)</span>}</p>
      <div className="preview">{dayList.slice(0, 14).map(([d, items]) => <div key={d} className="prow"><b>{X.niceDay(d)}</b><span>{tag(items)}<small className="muted"> · {[...new Set(items.map(i => i.video.title))].join(', ').slice(0, 90)}</small></span></div>)}
        {dayList.length > 14 && <small className="muted">… and {dayList.length - 14} more days</small>}</div>
      {warn.map((x, i) => <p className="note" key={i}>{x}</p>)}

      <h4>Review before adding</h4>
      <p className="hint">Open an upload to read or change its title, description, tags, caption and thumbnail, and to see how it looks in every shape. Anything you change applies to that upload only.</p>
      <div className="panel">{final.slice(0, showAll ? final.length : 6).map((e, i) => <ReviewRow key={X.dupKey(e.item)} e={e} connected={C.itemReady(cfg, e.item)} onOpen={() => setRev(i)} />)}
        {final.length > 6 && <button className="link" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${final.length} uploads`}</button>}</div></>}
    {rev !== null && final[rev] && (() => { const e = final[rev], k = X.dupKey(e.item)
      return <Review key={k} w={w} item={e.item} date={e.date} cfg={cfg} vids={vids} connected={C.itemReady(cfg, e.item)} mode="draft" nav={{ i: rev, n: final.length, go: setRev }}
        onClose={() => setRev(null)} onSave={async (patch, _day, next) => { setEdits(o => ({ ...o, [k]: patch })); setRev(next && rev < final.length - 1 ? rev + 1 : null); return '' }}
        onReset={() => { setEdits(o => { const n = { ...o }; delete n[k]; return n }); setRev(null) }} /> })()}
    <div className="row"><button className="cta sm" disabled={!!res.error || !res.entries?.length} onClick={go}>Add to schedule</button><button className="ghost" onClick={() => setOrder([])}>Cancel</button></div>
  </div>
}

// ====================================================================== ONE PLATFORM
export function Platform({ pf, w, run, soc, days, reload, saveCfg, goSetup, vids }) {
  const today = X.todayISO(), [fc, setFc] = useState(''), chs = C.ofPlatform(soc.cfg, pf.id), all = useMemo(() => X.itemsOf(days, pf.id, fc), [days, fc])
  const late = all.filter(e => e.eff === 'Missed' || e.eff === 'Failed'), up = all.filter(e => e.eff === 'Planned' || e.eff === 'Uploading'), done = all.filter(e => e.eff === 'Uploaded'), skipped = all.filter(e => e.eff === 'Skipped').length
  const [bulk, setBulk] = useState({ start: today, per: 1 }), [del, setDel] = useState(null), [open, setOpen] = useState(false), [rev, setRev] = useState(null)
  const act = (msg, fn) => run(msg, async () => { await fn(); await reload() })
  const groups = {}; up.forEach(e => (groups[e.date] ||= []).push(e))
  const queue = [...late, ...up].filter(e => e.item.status !== 'Uploading'), conn = ready(soc.cfg, pf.id)   // what the review window steps through (each item checks its own channel)
  const review = e => setRev(queue.findIndex(x => x.item.id === e.item.id))
  return <section>
    <div className="stats"><b>{(groups[today] || []).length}</b> today <b>{up.length}</b> planned <b>{done.length}</b> uploaded <b>{late.length}</b> need a new day{skipped > 0 && <> <b>{skipped}</b> not needed</>}</div>
    {chs.length > 1 && <div className="chn-chips"><small className="muted">Channel:</small><button type="button" className={'chn-chip' + (fc ? '' : ' on')} onClick={() => setFc('')}>All {pf.name} channels</button>
      {chs.map(c => <button type="button" key={c.id} className={'chn-chip' + (fc === c.id ? ' on' : '') + (C.chReady(c) ? '' : ' dim')} onClick={() => setFc(fc === c.id ? '' : c.id)}><i style={{ background: c.color }} />{c.label}{!C.chReady(c) && <small className="bad">⚠</small>}</button>)}</div>}
    {!chs.length && <p className="note">No {pf.name} channel yet, so nothing can be uploaded here. Planned items wait. <button className="link" onClick={goSetup}>Add one in Setup</button></p>}
    {chs.length > 0 && chs.some(c => !C.chReady(c)) && <p className="note">{chs.filter(c => !C.chReady(c)).map(c => c.label).join(', ')} {chs.filter(c => !C.chReady(c)).length > 1 ? 'are' : 'is'} not connected yet. Items for {chs.filter(c => !C.chReady(c)).length > 1 ? 'them' : 'it'} wait. <button className="link" onClick={goSetup}>Connect in Setup</button></p>}

    {late.length > 0 && <div className="panel late-box"><h3>Needs a new day ({late.length})</h3>
      <p className="muted">These were planned for a day that has passed, or the backend could not upload them. Give each one a new day, or move them all at once.</p>
      <div className="row tight"><label className="inl">New start day<input type="date" min={today} value={bulk.start} onChange={e => setBulk({ ...bulk, start: e.target.value })} /></label>
        <label className="inl"><input className="mini" type="number" min="1" value={bulk.per} onChange={e => setBulk({ ...bulk, per: e.target.value })} /> per day</label>
        <button className="cta sm" disabled={!X.validDay(bulk.start) || bulk.start < today} onClick={() => act('Rescheduling…', () => S.moveMany(w, late, days, pf.id, bulk.start, bulk.per))}>Reschedule all</button></div>
      {late.map(e => <ItemRow key={e.item.id} e={e} pf={pf} act={act} w={w} ask={setDel} review={review} cfg={soc.cfg} />)}</div>}

    <h3>Coming up</h3>
    {!up.length && <p className="muted">Nothing planned. Choose finished videos in the Videos tab.</p>}
    {Object.entries(groups).sort().map(([d, list]) => <div className="panel day" key={d}>
      <div className="dayhead"><b>{X.niceDay(d)}</b><span className="chip-s">{list.length} upload{list.length > 1 ? 's' : ''}</span>{pf.id === 'youtube' && list.length > X.YT_DAILY && <span className="chip-s late">over the usual YouTube limit</span>}</div>
      {list.map((e, i) => <ItemRow key={e.item.id} e={e} pf={pf} act={act} w={w} ask={setDel} review={review} cfg={soc.cfg} first={!i} last={i === list.length - 1} />)}</div>)}

    {done.length > 0 && <><h3>Uploaded</h3><div className="panel">{done.slice(-20).reverse().map(e => <small className="line" key={e.item.id}>✓ {X.shortDay(e.date)} · {kindLabel(pf, e.item)} · {e.item.video.title}{e.item.result?.link && <> · <a href={e.item.result.link} target="_blank" rel="noreferrer">open</a></>}</small>)}</div></>}

    <div className="row"><button className="ghost" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'} {pf.name} settings</button></div>
    {open && <PlatformSettings pf={pf} soc={soc} run={run} saveCfg={saveCfg} />}
    {rev !== null && queue[rev] && (() => { const e = queue[rev]
      return <Review key={e.item.id} w={w} item={e.item} date={e.date} cfg={soc.cfg} vids={vids} connected={C.itemReady(soc.cfg, e.item)} mode="saved" nav={{ i: rev, n: queue.length, go: setRev }} onClose={() => setRev(null)}
        onSave={async (patch, day, next) => {
          try { await S.updateItem(w, e.date, e.item.id, patch); if (day && day !== e.date) await S.moveItem(w, e.date, e.item.id, day); await reload(); setRev(next && rev < queue.length - 1 ? rev + 1 : null); return '' } catch (er) { return er.message }
        }} /> })()}
    {del && <Confirm title={`Remove “${del.item.video.title}”?`} text={`It is taken off ${X.niceDay(del.date)} and will not be uploaded. The finished video itself stays untouched, and you can plan it again.`} yes="Remove" onYes={() => act('Removing…', async () => { await S.removeItem(w, del.date, del.item.id); setDel(null) })} onNo={() => setDel(null)} />}
  </section>
}

function ItemRow({ e, pf, act, w, ask, first, last, review, cfg }) {
  const it = e.item, today = X.todayISO(), [to, setTo] = useState(e.date < today ? today : e.date), locked = it.status === 'Uploading'
  const own = it.thumbnail?.source === 'video', chk = X.checkItem(it, { connected: C.itemReady(cfg, it), date: e.date }), sibs = cfg.channels.filter(c => c.platform === it.platform && c.id !== C.chanOf(it))
  return <div className="irow">
    <div className="grow">{it.channel && <span className="chn-mini"><i style={{ background: it.channel.color }} />{it.channel.label}</span>}<span className="chip-s">{kindLabel(pf, it)}</span> <b>{it.video.title}</b>
      <br /><small className="muted">Posts as: {headline(it)}{it.edited ? ' (edited)' : ''}</small>
      <br /><small className="muted">{it.video.single ? 'Singles' : it.video.project}{it.kind === 'video' && it.thumbnail ? ` · ${own ? 'own thumbnail' : 'thumbnail made from the project template'}` : ''}{it.reel?.cut ? ` · cut: ${it.reel.cut}` : ''}{X.sourceNote(it.reel)}</small>
      {(e.eff === 'Missed' || e.eff === 'Failed') && <small className="bad"><br />{e.eff === 'Missed' ? `Was planned for ${X.shortDay(e.date)} and did not go out.` : 'The backend could not upload this.'}{it.result?.error ? ` ${it.result.error}` : ''}</small>}
      {locked && <small className="muted"><br />Uploading now…</small>}</div>
    {!locked && <div className="acts">
      <IssueChip list={chk} /><button className="ghost sm" onClick={() => review(e)}>Review</button>
      {first !== undefined && <><button className="ghost sm" aria-label="Earlier in the day" disabled={first} onClick={() => act('Reordering…', () => S.nudge(w, e.date, it.id, -1))}>↑</button><button className="ghost sm" aria-label="Later in the day" disabled={last} onClick={() => act('Reordering…', () => S.nudge(w, e.date, it.id, 1))}>↓</button></>}
      {sibs.length > 0 && <select className="chn-also" value="" aria-label="Also post to another channel" onChange={ev => { const ch = cfg.channels.find(c => c.id === ev.target.value); if (ch) act(`Adding to ${ch.label}…`, () => S.copyToChannel(w, e.date, it, ch)) }}><option value="">Also post to…</option>{sibs.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select>}
      <input type="date" min={today} value={to} onChange={ev => setTo(ev.target.value)} />
      <button className="ghost sm" disabled={!X.validDay(to) || to < today || to === e.date} onClick={() => act('Moving…', () => S.moveItem(w, e.date, it.id, to))}>Move</button>
      <button className="ghost sm danger" onClick={() => ask(e)}>Remove</button></div>}
  </div>
}

function PlatformSettings({ pf, soc, run, saveCfg }) {
  const cur = soc.cfg.platforms[pf.id], [d, setD] = useState(cur)
  const up = k => e => setD(x => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const yt = pf.id === 'youtube'
  const saveAll = () => run('Saving…', async () => { await saveCfg({ ...soc.cfg, platforms: { ...soc.cfg.platforms, [pf.id]: { ...cur, ...d } } }); return true })
  const items = yt ? [
    { id: 'who', title: 'Privacy and category', note: d.privacy, body: <>
      <div className="cols"><label>Who can watch<select value={d.privacy} onChange={up('privacy')}><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select></label>
        <label>Category<select value={d.category} onChange={up('category')}>{X.YT_CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label></div>
      <label className="chk"><input type="checkbox" checked={!!d.madeForKids} onChange={up('madeForKids')} />These videos are made for kids (YouTube requires this to be declared)</label></> },
    { id: 'tags', title: 'Tags and hashtags', body: <>
      <label>Tags (comma separated)<input value={d.tags} onChange={up('tags')} /></label>
      <label>Default hashtags<input value={d.hashtags} onChange={up('hashtags')} /></label></> },
    { id: 'video', title: 'Complete video text', body: <>
      <label>Complete video: title<input value={d.videoTitle} onChange={up('videoTitle')} /></label>
      <label>Complete video: description<textarea rows={3} value={d.videoDescription} onChange={up('videoDescription')} /></label></> },
    { id: 'shorts', title: 'Shorts text', body: <>
      <label>Shorts: title<input value={d.reelTitle} onChange={up('reelTitle')} /></label>
      <label>Shorts: description<textarea rows={3} value={d.reelDescription} onChange={up('reelDescription')} /></label></> }]
  : [
    ...(pf.hasVideo ? [
      { id: 'video', title: 'Complete video caption', body: <label>Complete video: caption<textarea rows={4} value={d.videoCaption} onChange={up('videoCaption')} /></label> },
      { id: 'reel', title: `${pf.reelName} caption`, body: <label>{pf.reelName}: caption<textarea rows={3} value={d.reelCaption} onChange={up('reelCaption')} /></label> }]
      : [{ id: 'caption', title: 'Caption', body: <label>Caption<textarea rows={4} value={d.caption} onChange={up('caption')} /></label> }]),
    { id: 'tags', title: 'Hashtags', body: <label>Default hashtags<input value={d.hashtags} onChange={up('hashtags')} /></label> }]
  return <div className="panel"><h3>{pf.name} settings</h3>
    <p className="hint">Words you can use: {'{title}'} {'{description}'} {'{project}'} {'{part}'} {'{parts}'} {'{hashtags}'}. Changes apply to videos you plan from now on; already planned items keep their text.</p>
    <p className="muted">Channels: <b>{C.ofPlatform(soc.cfg, pf.id).map(c => c.label).join(', ') || 'none yet'}</b> (add, rename or remove them in Setup). Hashtags and visibility can be set per channel there.</p>
    <Blocks items={items} save={saveAll} stamp={d} />
  </div>
}

// ====================================================================== SETUP: channels + groups + defaults
export function Setup({ w, run, soc, saveCfg, clear }) {
  const cfg = soc.cfg, BP = X.BUFFER_PLATFORMS.map(p => p.id)
  const [chs, setChs] = useState(cfg.channels), [groups, setGroups] = useState(cfg.groups || []), [del, setDel] = useState(null)
  const [show, setShow] = useState(false), [found, setFound] = useState({}), [msg, setMsg] = useState({}), [man, setMan] = useState({})
  const [keys, setKeys] = useState(Object.fromEntries(BP.map(id => [id, C.ofPlatform(cfg, id).find(c => c.api_key)?.api_key || ''])))
  const [tz, setTz] = useState(cfg.timezone), [rl, setRl] = useState(cfg.reels)
  const cleanGroups = list => list.filter(g => g.name.trim()).map(g => ({ ...g, name: g.name.trim() }))
  // save everything on this page (channel names, groups, time zone, reel defaults)
  const persist = async () => { const g = cleanGroups(groups); await saveCfg({ ...cfg, channels: chs, groups: g, timezone: tz.trim() || cfg.timezone, reels: rl }); setGroups(g); return true }
  // add / remove a channel: saved at once, together with whatever else is already on this page
  const commit = async (next, nextGroups = groups) => { const g = cleanGroups(nextGroups); await saveCfg({ ...cfg, channels: next, groups: g }); setChs(next); setGroups(g) }
  const upd = (id, patch) => setChs(chs.map(c => c.id === id ? { ...c, ...patch } : c))
  const up = (id, d) => { const i = chs.findIndex(c => c.id === id), p = chs.filter(c => c.platform === chs[i].platform), k = p.findIndex(c => c.id === id), o = p[k + d]; if (!o) return; const a = [...chs], j = chs.indexOf(o);[a[i], a[j]] = [a[j], a[i]]; setChs(a) }

  const addYt = () => run('Connecting YouTube…', async () => {
    const j = await G.connectYouTube()
    if (!j.channel) throw new Error('That Google account has no YouTube channel. Choose the account or brand channel that owns the channel, or create the channel first.')
    const hit = chs.find(c => c.platform === 'youtube' && c.channel_id === j.channel.id)
    const next = hit ? chs.map(c => c === hit ? { ...c, refresh_token: j.refresh_token, channel_title: j.channel.title, connected_at: isoNow() } : c)
      : [...chs, { id: C.newChannelId(), platform: 'youtube', label: j.channel.title || 'YouTube channel', color: C.colorFor(chs), refresh_token: j.refresh_token, channel_id: j.channel.id, channel_title: j.channel.title, connected_at: isoNow() }]
    await commit(next); await clear(['youtube'])
  })
  const find = pf => run('Asking Buffer for your channels…', async () => {
    setMsg(m => ({ ...m, [pf]: '' }))
    try { const f = await S.bufferChannels(keys[pf]); setFound(o => ({ ...o, [pf]: f })) } catch (e) { setFound(o => ({ ...o, [pf]: null })); setMsg(m => ({ ...m, [pf]: e.message })) }
  })
  const opts = pf => (found[pf]?.channels || []).filter(c => c.service.includes(pf))
  const has = (pf, id) => chs.some(c => c.platform === pf && c.channel_id === id)
  const mk = (pf, id, name, org) => ({ id: C.newChannelId(), platform: pf, label: name || id, color: '', api_key: keys[pf].trim(), organization_id: org || '', channel_id: id.trim(), channel_name: name || '', connected_at: isoNow() })
  const addBuf = (pf, list) => run('Adding…', async () => {
    const next = [...chs]; list.filter(c => c.channel_id && !has(pf, c.channel_id)).forEach(c => next.push({ ...c, color: C.colorFor(next) }))
    await commit(next); await clear([pf]); return true
  })

  const items = [
    { id: 'channels', title: 'Your channels', note: `${chs.length} added`, body: <>
      <p className="muted">Every channel you add here can receive videos. A platform can have as many channels as you like, for example three YouTube channels in different languages. The <b>first</b> channel of each platform is what a project uses when it is set to “first channel of each platform”.</p>
      {!chs.length && <p className="note">No channel yet. Add one in the next blocks.</p>}
      {X.PLATFORMS.map(P => { const list = chs.filter(c => c.platform === P.id); return list.length > 0 && <div key={P.id}><h4>{P.name} · {list.length}</h4>
        {list.map((c, i) => <div className="chn-card" key={c.id}><i className="chn-dot" style={{ background: c.color }} />
          <div className="grow"><input aria-label="Channel name" value={c.label} onChange={e => upd(c.id, { label: e.target.value })} placeholder="A name you will recognise" />
            <small className="muted">{c.platform === 'youtube' ? (c.channel_title || c.channel_id) : `ID ${c.channel_id || '?'}`} · {C.chReady(c) ? <span className="ok">connected</span> : <span className="bad">not connected</span>}{i === 0 && ' · first'}</small></div>
          <input className="xtra" aria-label="Extra hashtags for this channel" placeholder="Hashtags for this channel" value={c.hashtags || ''} onChange={e => upd(c.id, { hashtags: e.target.value })} />
          {c.platform === 'youtube' && <select aria-label="Visibility for this channel" value={c.privacy || ''} onChange={e => upd(c.id, { privacy: e.target.value })}><option value="">Visibility: as in YouTube settings</option><option value="public">Always Public</option><option value="unlisted">Always Unlisted</option><option value="private">Always Private</option></select>}
          <button type="button" className="ghost sm" aria-label="Make it earlier in the list" disabled={!i} onClick={() => up(c.id, -1)}>↑</button>
          {c.platform === 'youtube' && <button type="button" className="ghost sm" title="Log in again as this channel" onClick={addYt}>Reconnect</button>}
          <button type="button" className="ghost sm danger" onClick={() => setDel(c)}>Remove</button></div>)}</div> })}
      <p className="hint">The name, hashtags and visibility are saved with “Save” below. Adding and removing channels saves at once.</p></> },
    { id: 'add-yt', title: 'Add a YouTube channel', note: `${chs.filter(c => c.platform === 'youtube').length} connected`, noSave: true, body: <>
      <p>Press the button and pick the Google account, or the <b>brand channel</b> under it, that owns the channel. Do it again for every channel. Different channels can live on different Google accounts.</p>
      <div className="row"><button className="cta sm" onClick={addYt}>Add a YouTube channel</button></div>
      <p className="hint">Uses YouTube’s own upload API. Before it works: turn on <b>YouTube Data API v3</b> in the same Google Cloud project and add the YouTube upload scope to the consent screen. All your channels share that project’s daily quota (about {X.YT_DAILY} uploads a day). Videos uploaded through a project that Google has not audited are forced to Private, so for public uploads apply for the YouTube API audit.</p></> },
    { id: 'add-buf', title: 'Add Facebook, TikTok or Instagram channels', note: `${chs.filter(c => c.platform !== 'youtube').length} added`, noSave: true, body: <>
      <p className="hint">These go through Buffer. Paste the Buffer API key, press “Find my channels”, and add as many of the channels it finds as you want. Channels in a different Buffer account? Paste that account’s key and add them the same way: every channel keeps its own key.</p>
      {BP.map(pf => { const P = X.platformOf(pf), m = man[pf] || { id: '', name: '' }; return <div key={pf} className="chn-group"><h4>{P.name}</h4>
        <label>{P.name} Buffer API key<input className={show ? '' : 'secret'} value={keys[pf]} onChange={e => setKeys({ ...keys, [pf]: e.target.value })} placeholder="Create it in Buffer: Settings, API" autoComplete="off" /></label>
        <div className="row tight"><button className="ghost sm" disabled={!keys[pf].trim()} onClick={() => find(pf)}>Find my channels</button>
          {opts(pf).length > 1 && <button className="ghost sm" onClick={() => addBuf(pf, opts(pf).map(c => mk(pf, c.id, c.name, found[pf].organization_id)))}>Add all {opts(pf).length}</button>}</div>
        {msg[pf] && <p className="bad">{msg[pf]}</p>}
        {found[pf] && <p className="ok">Found {opts(pf).length} {P.name} channel{opts(pf).length === 1 ? '' : 's'} in {found[pf].organization}.</p>}
        {opts(pf).map(c => <div className="chn-found" key={c.id}><b>{c.name}</b><small className="muted">ID {c.id}</small>{has(pf, c.id) ? <small className="ok">added ✓</small> : <button type="button" className="cta sm" onClick={() => addBuf(pf, [mk(pf, c.id, c.name, found[pf].organization_id)])}>Add</button>}</div>)}
        <div className="cols"><label>Or by hand: name<input value={m.name} onChange={e => setMan({ ...man, [pf]: { ...m, name: e.target.value } })} /></label>
          <label>{P.name} {pf === 'facebook' ? 'Page' : 'channel'} ID<input value={m.id} onChange={e => setMan({ ...man, [pf]: { ...m, id: e.target.value } })} placeholder="From Buffer’s Explorer" /></label></div>
        <div className="row tight"><button className="ghost sm" disabled={!keys[pf].trim() || !m.id.trim()} onClick={() => { addBuf(pf, [mk(pf, m.id, m.name, found[pf]?.organization_id)]); setMan({ ...man, [pf]: { id: '', name: '' } }) }}>Add by ID</button></div></div> })}
      <label className="chk"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} />Show keys</label>
      <div className="row tight"><a className="ghost sm" target="_blank" rel="noreferrer" href="https://publish.buffer.com/settings/api">Open Buffer API settings</a></div>
      <p className="hint">If “Find my channels” is blocked by the browser, open the Explorer on developers.buffer.com, list your channels there and add them by ID.</p></> },
    { id: 'groups', title: 'Channel groups', note: groups.length ? `${groups.length} group${groups.length === 1 ? '' : 's'}` : 'optional', body: <>
      <p className="muted">A group is a shortcut for a set of channels, like “Urdu audience” or “Kids”. In the planner and in project settings, one click picks the whole group.</p>
      {groups.map(g => <div className="chn-group" key={g.id}><div className="row tight"><input aria-label="Group name" value={g.name} placeholder="Group name" onChange={e => setGroups(groups.map(x => x.id === g.id ? { ...x, name: e.target.value } : x))} />
        <button type="button" className="ghost sm danger" onClick={() => setGroups(groups.filter(x => x.id !== g.id))}>Delete group</button></div>
        <div className="chn-chips">{chs.map(c => <button type="button" key={c.id} className={'chn-chip' + (g.channels.includes(c.id) ? ' on' : '')} onClick={() => setGroups(groups.map(x => x.id === g.id ? { ...x, channels: x.channels.includes(c.id) ? x.channels.filter(i => i !== c.id) : [...x.channels, c.id] } : x))}><i style={{ background: c.color }} />{c.label}</button>)}</div></div>)}
      <div className="row tight"><button type="button" className="ghost sm" disabled={!chs.length} onClick={() => setGroups([...groups, { id: 'g_' + Date.now().toString(36), name: '', channels: [] }])}>+ New group</button></div></> },
    { id: 'time', title: 'Time zone', note: tz, body: <label>Time zone for “day”<input value={tz} onChange={e => setTz(e.target.value)} /><small className="hint">A day file means that calendar date in this time zone, for example Asia/Karachi.</small></label> },
    { id: 'reels', title: 'Default reels', body: <>
      <div className="cols">{rl.countMode !== 'auto' && <label>{rl.countMode === 'max' ? 'Up to' : 'Reels per video'}<input type="number" min="1" max="60" value={rl.count} onChange={e => setRl({ ...rl, count: +e.target.value || 1 })} /></label>}
        <label>How many reels<select value={rl.countMode || 'exact'} onChange={e => setRl({ ...rl, countMode: e.target.value, cut: e.target.value === 'auto' && rl.cut === 'equal' ? 'auto' : rl.cut })}>{X.COUNTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Which part of the video<select value={rl.source === 'parts' ? 'whole' : rl.source || 'whole'} onChange={e => setRl({ ...rl, source: e.target.value })}>{X.SOURCES.filter(c => c[0] !== 'parts').map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><small className="hint">“Only these parts” is set per plan, because the time ranges belong to one video.</small></label>
        <label>How to cut<select value={rl.cut === 'manual' ? 'equal' : rl.cut} onChange={e => setRl({ ...rl, cut: e.target.value })}>{X.CUTS.filter(c => c[0] !== 'manual' && !((rl.countMode === 'auto' || rl.source === 'auto') && c[0] === 'equal')).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Vertical format<select value={rl.fit} onChange={e => setRl({ ...rl, fit: e.target.value })}><option value="blur">Whole picture on a blurred background</option><option value="crop">Centre crop</option></select></label></div>
      <label className="chk"><input type="checkbox" checked={rl.partLabel} onChange={e => setRl({ ...rl, partLabel: e.target.checked })} />Show “Part 1/5” on reels</label></> }]
  return <section>
    <p className="muted">Everything here is saved once in <b>Frame AI / Social / social_config.json</b> in your Drive, and the backend reads it from there, so you never paste it twice. That file holds logins: keep the Social folder private.</p>
    <Blocks items={items} save={persist} stamp={JSON.stringify([chs, groups, tz, rl])} />
    <p className="hint">“Save” on any block saves everything on this page.</p>
    {del && <Confirm title={`Remove “${del.label}”?`} text="The channel is taken out of Frame, its groups and project defaults. Uploads already planned for it stay in the schedule, but wait because the channel is gone. Nothing on the platform itself is deleted." yes="Remove"
      onYes={() => run('Removing…', async () => { await commit(chs.filter(c => c.id !== del.id), groups.map(g => ({ ...g, channels: g.channels.filter(i => i !== del.id) }))); setDel(null) })} onNo={() => setDel(null)} />}
  </section>
}
