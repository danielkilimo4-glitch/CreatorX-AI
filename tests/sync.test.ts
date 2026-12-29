import { describe, expect, it } from 'vitest'
import { fromRow, plan, toRow } from '../src/lib/sync'
import type { Project } from '../src/lib/db'

const p = (id: string, updatedAt: number, extra: Partial<Project> = {}): Project => ({ id, name: id, type: 'general', draft: '', createdAt: 1, updatedAt, ...extra })

describe('sync plan', () => {
  it('sends new work and receives work made elsewhere', () => {
    const r = plan([p('a', 5)], [toRow(p('b', 5))], [])
    expect(r.push.map(x => x.id)).toEqual(['a']); expect(r.pull.map(x => x.id)).toEqual(['b'])
  })
  it('keeps the newer side and ignores timestamps when nothing changed', () => {
    const old = p('a', 1, { draft: 'old' }), neu = p('a', 9, { draft: 'new' })
    expect(plan([neu], [toRow(old)], []).push).toHaveLength(1)
    expect(plan([old], [toRow(neu)], []).pull).toHaveLength(1)
    expect(plan([p('a', 9, { data: { x: 1, y: 2 } })], [toRow(p('a', 1, { data: { y: 2, x: 1 } }))], []).push).toEqual([])
  })
  it('never syncs video edits and keeps a local one when receiving', () => {
    expect(plan([p('v', 1, { type: 'video' })], [], []).push).toEqual([])
    expect(fromRow(toRow(p('a', 2)), p('a', 1, { video: {} as any })).video).toEqual({})
  })
  it('removes the cloud copy of deletions without deleting on other devices', () => {
    expect(plan([], [toRow(p('a', 1))], ['a'])).toMatchObject({ remove: ['a'], pull: [] })
    const gone = { ...toRow(p('a', 5)), deleted: true }
    expect(plan([p('a', 1)], [gone], [])).toMatchObject({ push: [], pull: [], remove: [] })
    expect(plan([p('a', 9)], [gone], []).push).toHaveLength(1)
  })
  it('reports projects that are too large', () => {
    expect(plan([p('a', 1, { draft: 'x'.repeat(210_000) })], [], []).tooBig).toEqual(['a'])
  })
})
