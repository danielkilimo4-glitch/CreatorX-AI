/** Decides what to copy between this device and the cloud. Pure, so it can be tested.
 *  Video edits and media files stay on the device: copying an edit without its clips would damage it. */
import type { Project, ProjectType } from './db'

export interface Row { id: string; name: string; type: ProjectType; content: { draft?: string; data?: Record<string, unknown> }; created_at: number; updated_at: number; deleted: boolean }
export const MAX_BYTES = 200_000

export const toRow = (p: Project): Row => ({ id: p.id, name: p.name, type: p.type, content: { draft: p.draft, data: p.data ?? {} }, created_at: p.createdAt, updated_at: p.updatedAt, deleted: false })
export const fromRow = (r: Row, local?: Project): Project => ({ ...local, id: r.id, name: r.name, type: r.type, draft: r.content.draft ?? '', data: r.content.data ?? {}, createdAt: r.created_at, updatedAt: r.updated_at })

/** Key order changes in the database, so compare with sorted keys. */
const stable = (v: unknown): string => Array.isArray(v) ? `[${v.map(stable)}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter(k => (v as any)[k] !== undefined).map(k => `${JSON.stringify(k)}:${stable((v as any)[k])}`)}}`
  : JSON.stringify(v) ?? 'null'
const same = (a: Row, b: Row) => a.name === b.name && stable(a.content) === stable(b.content)

export function plan(local: Project[], cloud: Row[], deletedHere: string[]) {
  const push: Row[] = [], pull: Row[] = [], tooBig: string[] = []
  const remote = new Map(cloud.map(r => [r.id, r]))
  const mine = new Map(local.filter(p => p.type !== 'video').map(p => [p.id, p]))
  for (const p of mine.values()) {
    const row = toRow(p), other = remote.get(p.id)
    if (other && (other.deleted ? row.updated_at <= other.updated_at : same(row, other) || row.updated_at <= other.updated_at)) {
      if (!other.deleted && !same(row, other)) pull.push(other)
    } else if (new TextEncoder().encode(JSON.stringify(row.content)).length > MAX_BYTES - 1000) tooBig.push(p.name)
    else push.push(row)
  }
  const remove = deletedHere.filter(id => remote.get(id) && !remote.get(id)!.deleted)
  for (const r of cloud) if (!r.deleted && r.type !== 'video' && !mine.has(r.id) && !deletedHere.includes(r.id)) pull.push(r)
  return { push, pull, remove, tooBig }
}
