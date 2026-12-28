import 'fake-indexeddb/auto'
import { describe, it, expect } from 'vitest'
import * as db from '../src/lib/db'
import { createBackup, restoreBackup } from '../src/lib/backup'
import { matchTools } from '../src/lib/intent'

describe('backup', () => {
  it('restores projects, files and data without overwriting', async () => {
    await db.deleteEverything()
    const p = await db.createProject('Shop', 'general')
    await db.saveData(p.id, 'tasks', [{ title: 'call' }])
    await db.addFile(p.id, new File(['abc'], 'a.txt', { type: 'text/plain' }))
    const zip = await createBackup()
    expect(await restoreBackup(zip)).toMatchObject({ added: 0, skipped: 1 })
    await db.deleteEverything()
    expect(await restoreBackup(zip)).toMatchObject({ added: 1, skipped: 0, problems: [] })
    expect((await db.getProject(p.id))!.data).toEqual({ tasks: [{ title: 'call' }] })
    const [f] = await db.listFiles(p.id)
    expect(await (await db.readFile(f)).text()).toBe('abc')
  })
  it('rejects other files', async () => { await expect(restoreBackup(new Blob(['nope']))).rejects.toThrow(/backup/) })
})
describe('tool matching', () => {
  it('finds the right tool and admits when it cannot', () => {
    expect(matchTools('Make an invoice')).toEqual(['/documents'])
    expect(matchTools('turn this long video into shorts')).toContain('/video')
    expect(matchTools('hello there')).toEqual([])
  })
})
