import { describe, expect, it } from 'vitest'
import { emptyDoc, readStyle, segmentArgs, totalLength, transitionAt, type EditDoc } from '../src/lib/video/build'

const doc: EditDoc = { ...emptyDoc(), speed: 1, segments: [
  { id: '1', fileId: 'a', start: 0, end: 4, speed: 2 },
  { id: '2', fileId: 'p', start: 0, end: 3, photo: true, transition: 'white' },
  { id: '3', fileId: 'a', start: 0, end: 2, volume: 0, transition: 'slide' },
] }
const args = (i: number) => segmentArgs({ doc, seg: doc.segments[i], input: 'in', info: { duration: 4, width: 10, height: 10, hasAudio: i !== 1 }, size: [10, 10], overlays: [], index: i, count: 3, output: 'o' }).join(' ')

describe('clip settings', () => {
  it('uses each clip’s own speed, and photos keep their time', () => expect(totalLength({ ...doc, speed: 1.5 })).toBeCloseTo(2 + 3 + 2 / 1.5))
  it('matches the fade out to the next clip and loops photos', () => {
    expect(args(0)).toContain('atempo=2')
    expect(args(0)).toContain('fade=t=out:st=1.700:d=0.300:color=white')
    expect(args(1)).toContain('-loop 1')
    expect(args(1)).not.toContain('fade=t=out')
    expect(args(2)).toContain('[sl]')
    expect(args(2)).toContain('volume=0')
  })
  it('keeps the old fade switch working', () => expect(transitionAt({ ...doc, fade: true, segments: doc.segments.map(({ transition: _, ...s }) => s) }, 1)).toBe('black'))
  it('ignores AI choices outside the allowed list', () => {
    const s = readStyle('```json\n{"title":"Hi","look":"neon","speed":9,"transition":"slide","ratio":"1:1"}\n```')
    expect([s.title, s.look, s.speed, s.transition, s.ratio]).toEqual(['Hi', undefined, undefined, 'slide', '1:1'])
    expect(() => readStyle('no')).toThrow()
  })
})
