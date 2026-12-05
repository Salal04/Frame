// Channels: the "many channels per platform" model. Pure functions only (no Drive, no React).
//
// social_config.json  ->  channels: [ { id, platform, label, color, ...login } ]   one record per channel
//                         groups:   [ { id, name, channels: [channelId] } ]       named sets ("Urdu audience")
// project_config.json ->  social:   { mode: 'primary' | 'all' | 'pick', channels: [channelId] }   project default
// planned item        ->  channel:  { id, label, color }  and  publish.channel_ref = channel id
//
// Old single-channel configs keep working: they are turned into channels with the ids "legacy-youtube",
// "legacy-facebook" ... and the FIRST channel of every platform is mirrored back into the old fields
// (accounts.youtube, accounts.buffer.<pf>, platforms.<pf>.channel_id), so a backend that does not know
// channels yet still uploads to the first channel of each platform.

export const PALETTE = ['#6c8cff', '#ff8a6c', '#3fc9a0', '#c07bff', '#ffc247', '#ff6fa8', '#5cc8ff', '#9ad04a']
export const BUFFER_IDS = ['facebook', 'tiktok', 'instagram']
export const legacyId = pf => `legacy-${pf}`
export const newChannelId = () => 'ch_' + (globalThis.crypto?.randomUUID?.().replace(/-/g, '').slice(0, 8) || Math.random().toString(36).slice(2, 10))
export const colorFor = list => PALETTE[(list || []).length % PALETTE.length]

// which channel an item belongs to (items planned before channels existed have none: they belong to the legacy one)
export const chanOf = it => it?.channel?.id || legacyId(it?.platform)

// a channel can upload when its login is there
export const chReady = ch => !!ch && (ch.platform === 'youtube' ? !!ch.refresh_token : !!ch.api_key && !!ch.channel_id)
export const itemReady = (cfg, it) => chReady((cfg.channels || []).find(c => c.id === chanOf(it)))
export const channelOf = (cfg, it) => (cfg.channels || []).find(c => c.id === chanOf(it)) || null
export const ofPlatform = (cfg, pf) => (cfg.channels || []).filter(c => c.platform === pf)
export const platformReady = (cfg, pf) => ofPlatform(cfg, pf).some(chReady)

// old config (one login per platform) -> channels. Does nothing when channels already exist.
export function ensureChannels(cfg) {
  if (Array.isArray(cfg.channels) && cfg.channels.length) return { ...cfg, groups: cfg.groups || [] }
  const out = [], a = cfg.accounts || {}, yt = a.youtube || {}, b = a.buffer || {}
  if (yt.refresh_token) out.push({ id: legacyId('youtube'), platform: 'youtube', label: yt.channel_title || 'YouTube', color: colorFor(out), refresh_token: yt.refresh_token, channel_id: yt.channel_id || '', channel_title: yt.channel_title || '', connected_at: yt.connected_at || '' })
  BUFFER_IDS.forEach(pf => {
    const pc = cfg.platforms?.[pf] || {}, acc = b[pf]?.api_key ? b[pf] : b
    if (pc.channel_id || acc.api_key) out.push({ id: legacyId(pf), platform: pf, label: pc.channel_name || pf[0].toUpperCase() + pf.slice(1), color: colorFor(out), api_key: acc.api_key || '', organization_id: acc.organization_id || '', channel_id: pc.channel_id || '', channel_name: pc.channel_name || '', connected_at: acc.connected_at || '' })
  })
  return { ...cfg, channels: out, groups: cfg.groups || [] }
}

// channels -> old fields (first channel of each platform), so an older backend keeps working
export function syncLegacy(cfg) {
  const chs = cfg.channels || [], first = pf => chs.find(c => c.platform === pf), y = first('youtube')
  const buffer = { ...(cfg.accounts?.buffer || {}) }, platforms = { ...cfg.platforms }
  BUFFER_IDS.forEach(pf => {
    const c = first(pf)
    buffer[pf] = { api_key: c?.api_key || '', organization_id: c?.organization_id || '', connected_at: c?.connected_at || '' }
    platforms[pf] = { ...platforms[pf], channel_id: c?.channel_id || '', channel_name: c?.channel_name || c?.label || '' }
  })
  return { ...cfg, platforms, accounts: { ...cfg.accounts, buffer, youtube: { refresh_token: y?.refresh_token || '', channel_id: y?.channel_id || '', channel_title: y?.channel_title || '', connected_at: y?.connected_at || '' } } }
}

// the channels a project sends to by default
export function routeFor(social, channels) {
  const mode = social?.mode || 'primary'
  if (mode === 'all') return channels.map(c => c.id)
  if (mode === 'pick') return (social.channels || []).filter(id => channels.some(c => c.id === id))
  const seen = new Set()
  return channels.filter(c => !seen.has(c.platform) && seen.add(c.platform)).map(c => c.id)   // first channel of every platform = how it worked before
}
export const groupIds = (g, channels) => (g.channels || []).filter(id => channels.some(c => c.id === id))
export const shortLabel = (c, n = 16) => (c.label || '').length > n ? c.label.slice(0, n - 1) + '…' : c.label
