import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import * as db from '../src/lib/db'
import { checkFile, PLANS } from '../src/lib/plans'
import { safeName, exportProject } from '../src/lib/zip'
import { unzipSync, strFromU8 } from 'fflate'

beforeEach(() => db.deleteEverything())

describe('file rules', () => {
  const f = (name: string, type: string, size = 10) => ({ name, type, size })
  it('accepts media and text without a MIME type', () => {
    expect(checkFile(f('a.mp4', 'video/mp4'), 0)).toBeNull()
    expect(checkFile(f('a.srt', ''), 0)).toBeNull()
  })
  it('rejects bad type, empty, oversize and over quota', () => {
    expect(checkFile(f('a.exe', 'application/x-msdownload'), 0)).toMatch(/type/)
    expect(checkFile(f('a.svg', 'image/svg+xml'), 0)).toMatch(/type/)
    expect(checkFile(f('a.mp4', 'video/mp4', 0), 0)).toMatch(/empty/)
    expect(checkFile(f('a.mp4', 'video/mp4', 101 * 1048576), 0)).toMatch(/file limit/)
    expect(checkFile(f('a.mp4', 'video/mp4', 1048576), PLANS.free.storageMB * 1048576)).toMatch(/storage/)
  })
})

describe('projects', () => {
  it('creates, renames, saves drafts, round-trips files and cascades delete', async () => {
    const p = await db.createProject('  Demo  ', 'video')
    expect(p.name).toBe('Demo')
    await db.renameProject(p.id, 'New')
    await db.saveDraft(p.id, 'hello')
    const meta = await db.addFile(p.id, new File(['abc'], 'n.txt', { type: 'text/plain' }))
    expect(await (await db.readFile(meta)).text()).toBe('abc')
    expect((await db.getProject(p.id))!.draft).toBe('hello')
    const zip = unzipSync(new Uint8Array(await (await exportProject((await db.getProject(p.id))!)).arrayBuffer()))
    expect(strFromU8(zip['n.txt'])).toBe('abc')
    expect(strFromU8(zip['draft.txt'])).toBe('hello')
    await db.deleteProject(p.id)
    expect(await db.listProjects()).toHaveLength(0)
    expect(await db.listFiles()).toHaveLength(0)
    expect(await db.listEvents()).toHaveLength(0)
  })
  it('rejects blank names and enforces the project limit', async () => {
    await expect(db.createProject('   ', 'general')).rejects.toThrow(/name/)
    for (let i = 0; i < PLANS.free.maxProjects; i++) await db.createProject('p' + i, 'general')
    await expect(db.createProject('one more', 'general')).rejects.toThrow(/allows/)
  })
  it('makes zip names safe and unique', () => {
    const taken = new Set<string>()
    expect(safeName('../a.txt', taken)).not.toContain('/')
    expect(safeName('b.txt', taken)).toBe('b.txt')
    expect(safeName('B.txt', taken)).toBe('B 2.txt')
  })
})
