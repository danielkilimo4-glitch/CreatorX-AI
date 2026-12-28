import { zipSync, strToU8 } from 'fflate'
import { listFiles, readFile, type Project } from './db'

export function safeName(name: string, taken: Set<string>) {
  const base = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_') || 'file'
  let out = base
  for (let i = 2; taken.has(out.toLowerCase()); i++) out = base.replace(/(\.[^.]*)?$/, ` ${i}$1`)
  taken.add(out.toLowerCase())
  return out
}

export async function exportProject(p: Project) {
  const taken = new Set<string>()
  const entries: Record<string, Uint8Array> = {
    [safeName('project.json', taken)]: strToU8(JSON.stringify(p, null, 2)),
    [safeName('draft.txt', taken)]: strToU8(p.draft),
  }
  for (const f of await listFiles(p.id)) entries[safeName(f.name, taken)] = new Uint8Array(await (await readFile(f)).arrayBuffer())
  return new Blob([zipSync(entries, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
}
