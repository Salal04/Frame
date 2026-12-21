// Translate jobs: one JSON file per job in "Frame AI/Translate/". The backend picks up status "Waiting".
import * as G from './drive.js'
import * as P from './playlist.js'
import { readJson, writeJson } from './social.js'

const folder = async w => (await G.ensureFolder('Translate', w.rootId)).id
export const LOCKED = ['In Process']
export const T_LANGS = [['ur', 'Urdu'], ['hi', 'Hindi'], ['en', 'English'], ['ar', 'Arabic'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['pt', 'Portuguese'], ['id', 'Indonesian'], ['bn', 'Bengali'], ['ru', 'Russian']]

export const newJob = video => ({ id: 'tr-' + Date.now().toString(36), status: 'Hold', video, parts: [], languages: [],
  voice: { enabled: true, name: 'Kore', tone: 'match the original speaker', wording: 'everyday', original: 'duck', duckPercent: 12, keepMusic: true, timing: 'fit' },
  captions: { mode: 'translated', burnIn: true, srt: true, position: 'bottom', size: 'medium' },
  banner: { enabled: false, text: '', autoTranslate: true, start: 0, seconds: 0, color: '#4560e6' },
  metadata: { title: true, description: true, thumbnailText: false }, glossary: '', notes: '',
  autodub: { enabled: false, edits: {} } })

export async function listFrameVideos(w) {
  const projects = [...await G.listProjects(w), w.singles]
  const all = await Promise.all(projects.map(async p => {
    try { return (await P.loadVideos(p)).filter(r => ['Completed', 'Uploaded'].includes(r.status) && r.outputFolderId).map(r => ({ source: 'frame', title: r.title, from: p.name, outputFolderId: r.outputFolderId })) } catch { return [] }
  }))
  return all.flat()
}
export async function findOutput(outputFolderId) {
  const q = encodeURIComponent(`'${outputFolderId}' in parents and mimeType contains 'video/' and trashed=false`)
  const r = await G.api(`${G.D}/files?q=${q}&orderBy=modifiedTime desc&fields=files(id)`)
  if (!r.files?.length) throw new Error('No finished video file was found in this video’s Output folder.')
  return r.files[0].id
}
export async function uploadSource(w, file) {
  const r = await G.upload(file, await folder(w))
  return { source: 'upload', title: file.name.replace(/\.[^.]+$/, ''), fileId: r.id }
}
export async function listJobs(w) {
  const q = encodeURIComponent(`'${await folder(w)}' in parents and mimeType='application/json' and trashed=false`)
  const r = await G.api(`${G.D}/files?q=${q}&pageSize=100&orderBy=modifiedTime desc&fields=files(id,name)`)
  const dir = await folder(w)
  return (await Promise.all((r.files || []).map(f => readJson(dir, f.name)))).map(x => x.data).filter(j => j?.id?.startsWith('tr-'))
}
export async function saveJob(w, job) {
  const dir = await folder(w), name = `${job.id}.json`, old = await readJson(dir, name)
  if (LOCKED.includes(old.data?.status)) throw new Error('The backend is working on this job, so it cannot be changed now.')
  const data = { version: 1, ...job, updated: G.now() }
  if (data.status === 'Waiting') { delete data.error; delete data.autodubSummary }   // messages of the previous run
  await writeJson(dir, name, data, old.file)
  return data
}

// Auto-dub master JSON written by the backend (same OAuth client, so drive.file can read it).
export async function loadMaster(link) {
  const id = String(link).match(/\/d\/([^/?]+)/)?.[1]
  if (!id) throw new Error('That result has no readable Drive link.')
  return G.api(`${G.D}/files/${id}?alt=media`)
}
