/** Whole-workspace backup as a ZIP, so work can move between browsers and phones. */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { importProject, listEvents, listFiles, listProjects, readFile, type Event, type FileMeta, type Project } from './db'
import { loadSettings, saveSettings } from './settings'
import { loadBrand, saveBrand, emptyBrand } from './brand'

export async function createBackup() {
  const [projects, files, events] = await Promise.all([listProjects(), listFiles(), listEvents()])
  const entries: Record<string, Uint8Array> = {
    'creatorx-backup.json': strToU8(JSON.stringify({ app: 'creatorx', version: 1, projects, files, events, settings: loadSettings(), brand: loadBrand() })),
  }
  for (const f of files) entries[`files/${f.id}`] = new Uint8Array(await (await readFile(f)).arrayBuffer())
  return new Blob([zipSync(entries, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}

/** Adds projects that aren't already here. It never overwrites existing work. */
export async function restoreBackup(file: Blob) {
  let zip: Record<string, Uint8Array>, data: any
  try {
    zip = unzipSync(new Uint8Array(await file.arrayBuffer()))
    data = JSON.parse(strFromU8(zip['creatorx-backup.json']))
  } catch { throw new Error('This isn’t a CREATORX backup file.') }
  if (data?.app !== 'creatorx' || data.version !== 1 || !Array.isArray(data.projects) || !Array.isArray(data.files) || !Array.isArray(data.events))
    throw new Error('This backup can’t be read by this version.')
  let added = 0, skipped = 0
  const problems: string[] = []
  for (const project of data.projects as Project[]) {
    if (typeof project?.id !== 'string' || typeof project.name !== 'string') continue
    const files = (data.files as FileMeta[]).filter(f => f.projectId === project.id).flatMap(meta => {
      const bytes = zip[`files/${meta.id}`]
      if (!bytes) problems.push(`${meta.name}: missing from the backup.`)
      return bytes ? [{ meta, bytes }] : []
    })
    try {
      if (await importProject(project, files, (data.events as Event[]).filter(e => e.projectId === project.id))) added++
      else skipped++
    } catch (e) { problems.push(`${project.name}: ${e instanceof Error ? e.message : 'could not be restored'}`) }
  }
  const s = data.settings, current = loadSettings()
  if (s && !current.displayName && !current.business)
    saveSettings({ ...current, displayName: String(s.displayName ?? '').slice(0, 60), business: String(s.business ?? '').slice(0, 80) })
  const b = data.brand, mine = loadBrand()
  if (b && !mine.name && !mine.logo) {
    const clean = emptyBrand()
    for (const k of Object.keys(clean) as (keyof typeof clean)[]) if (typeof b[k] === 'string') clean[k] = b[k]
    if (!/^#[0-9a-f]{6}$/i.test(clean.color)) clean.color = emptyBrand().color
    if (!/^#[0-9a-f]{6}$/i.test(clean.text)) clean.text = emptyBrand().text
    if (!clean.logo.startsWith('data:image/png;base64,')) clean.logo = ''
    saveBrand(clean)
  }
  return { added, skipped, problems }
}
