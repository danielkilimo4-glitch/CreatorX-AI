/** Data layer. Everything stays on the device (IndexedDB). A cloud backend can replace this module later. */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { checkFile, currentPlan, mimeOf } from './plans'
import type { EditDoc } from './video/build'

export type ProjectType = 'video' | 'image' | 'audio' | 'writing' | 'social' | 'marketing' | 'general'
export interface Project { id: string; name: string; type: ProjectType; draft: string; video?: EditDoc; data?: Record<string, unknown>; createdAt: number; updatedAt: number }
export interface FileMeta { id: string; projectId: string; name: string; mime: string; size: number; createdAt: number }
export interface Event { id: string; projectId: string; text: string; at: number }

interface Schema extends DBSchema {
  projects: { key: string; value: Project }
  files: { key: string; value: FileMeta; indexes: { project: string } }
  blobs: { key: string; value: { data: ArrayBuffer } }
  events: { key: string; value: Event; indexes: { project: string } }
}

let handle: Promise<IDBPDatabase<Schema>> | undefined
function db() {
  return (handle ??= openDB<Schema>('creatorx', 1, {
    upgrade(d) {
      d.createObjectStore('projects', { keyPath: 'id' })
      d.createObjectStore('files', { keyPath: 'id' }).createIndex('project', 'projectId')
      d.createObjectStore('blobs')
      d.createObjectStore('events', { keyPath: 'id' }).createIndex('project', 'projectId')
    },
  }))
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
const event = (projectId: string, text: string): Event => ({ id: uid(), projectId, text, at: Date.now() })

function cleanName(name: string) {
  const n = name.trim().slice(0, 80)
  if (!n) throw new Error('Enter a project name.')
  return n
}

export async function listProjects() {
  return (await (await db()).getAll('projects')).sort((a, b) => b.updatedAt - a.updatedAt)
}
export async function getProject(id: string) { return (await db()).get('projects', id) }

export async function createProject(name: string, type: ProjectType) {
  const d = await db()
  if ((await d.count('projects')) >= currentPlan.maxProjects) throw new Error(`The ${currentPlan.name} plan allows ${currentPlan.maxProjects} projects.`)
  const now = Date.now()
  const p: Project = { id: uid(), name: cleanName(name), type, draft: '', createdAt: now, updatedAt: now }
  const tx = d.transaction(['projects', 'events'], 'readwrite')
  tx.objectStore('projects').add(p)
  tx.objectStore('events').add(event(p.id, `Created project “${p.name}”`))
  await tx.done
  return p
}

async function patch(id: string, change: Partial<Project>, log?: string) {
  const tx = (await db()).transaction(['projects', 'events'], 'readwrite')
  const p = await tx.objectStore('projects').get(id)
  if (!p) throw new Error('This project no longer exists.')
  tx.objectStore('projects').put({ ...p, ...change, updatedAt: Date.now() })
  if (log) tx.objectStore('events').add(event(id, log))
  await tx.done
}
export async function renameProject(id: string, name: string) {
  const n = cleanName(name)
  await patch(id, { name: n }, `Renamed to “${n}”`)
}
export const saveDraft = (id: string, draft: string) => patch(id, { draft })

export const saveVideo = (id: string, video: EditDoc) => patch(id, { video })

export async function saveData(id: string, key: string, value: unknown) {
  const tx = (await db()).transaction('projects', 'readwrite')
  const p = await tx.store.get(id)
  if (!p) throw new Error('This project no longer exists.')
  tx.store.put({ ...p, data: { ...p.data, [key]: value }, updatedAt: Date.now() })
  await tx.done
}

/** Writes a project received from the cloud, keeping its own timestamps. */
export async function putProject(project: Project) {
  const d = await db()
  if (!(await d.get('projects', project.id)) && (await d.count('projects')) >= currentPlan.maxProjects) throw new Error(`The ${currentPlan.name} plan allows ${currentPlan.maxProjects} projects on a device.`)
  await d.put('projects', project)
}

export async function deleteProject(id: string) {
  const tx = (await db()).transaction(['projects', 'files', 'blobs', 'events'], 'readwrite')
  for (const key of await tx.objectStore('files').index('project').getAllKeys(id)) {
    tx.objectStore('files').delete(key); tx.objectStore('blobs').delete(key)
  }
  for (const key of await tx.objectStore('events').index('project').getAllKeys(id)) tx.objectStore('events').delete(key)
  tx.objectStore('projects').delete(id)
  await tx.done
}

export async function listFiles(projectId?: string) {
  const d = await db()
  const all = projectId ? await d.getAllFromIndex('files', 'project', projectId) : await d.getAll('files')
  return all.sort((a, b) => b.createdAt - a.createdAt)
}
export const usedBytes = async () => (await listFiles()).reduce((s, f) => s + f.size, 0)

export async function addFile(projectId: string, file: File) {
  const problem = checkFile(file, await usedBytes())
  if (problem) throw new Error(problem)
  const data = await file.arrayBuffer()
  const meta: FileMeta = { id: uid(), projectId, name: file.name, mime: mimeOf(file.name, file.type), size: file.size, createdAt: Date.now() }
  const tx = (await db()).transaction(['projects', 'files', 'blobs', 'events'], 'readwrite')
  const p = await tx.objectStore('projects').get(projectId)
  if (!p) throw new Error('This project no longer exists.')
  tx.objectStore('files').add(meta)
  tx.objectStore('blobs').add({ data }, meta.id)
  tx.objectStore('events').add(event(projectId, `Added ${file.name}`))
  tx.objectStore('projects').put({ ...p, updatedAt: Date.now() })
  await tx.done
  return meta
}

export async function readFile(meta: FileMeta) {
  const row = await (await db()).get('blobs', meta.id)
  if (!row) throw new Error('The file data is missing.')
  return new Blob([row.data], { type: meta.mime })
}

export async function deleteFile(meta: FileMeta) {
  const tx = (await db()).transaction(['files', 'blobs', 'events'], 'readwrite')
  tx.objectStore('files').delete(meta.id)
  tx.objectStore('blobs').delete(meta.id)
  tx.objectStore('events').add(event(meta.projectId, `Deleted ${meta.name}`))
  await tx.done
}

export async function listEvents(projectId?: string) {
  const d = await db()
  const all = projectId ? await d.getAllFromIndex('events', 'project', projectId) : await d.getAll('events')
  return all.sort((a, b) => b.at - a.at)
}

export async function deleteEverything() {
  const tx = (await db()).transaction(['projects', 'files', 'blobs', 'events'], 'readwrite')
  for (const s of ['projects', 'files', 'blobs', 'events'] as const) tx.objectStore(s).clear()
  await tx.done
}

/** Restores one project in a single transaction. Returns false if it already exists. */
export async function importProject(project: Project, files: { meta: FileMeta; bytes: Uint8Array }[], events: Event[]) {
  if (await getProject(project.id)) return false
  if ((await (await db()).count('projects')) >= currentPlan.maxProjects) throw new Error(`the ${currentPlan.name} plan allows ${currentPlan.maxProjects} projects.`)
  let used = await usedBytes()
  const rows = files.map(({ meta, bytes }) => {
    const problem = checkFile({ name: meta.name, type: meta.mime, size: bytes.length }, used)
    if (problem) throw new Error(problem)
    used += bytes.length
    return { meta: { ...meta, size: bytes.length, projectId: project.id }, data: bytes.slice().buffer as ArrayBuffer }
  })
  const tx = (await db()).transaction(['projects', 'files', 'blobs', 'events'], 'readwrite')
  tx.objectStore('projects').add(project)
  for (const r of rows) { tx.objectStore('files').put(r.meta); tx.objectStore('blobs').put({ data: r.data }, r.meta.id) }
  for (const e of events) tx.objectStore('events').put(e)
  await tx.done
  return true
}
