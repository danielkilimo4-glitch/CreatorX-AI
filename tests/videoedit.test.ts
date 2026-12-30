import { describe, expect, it } from 'vitest'
import { applyCommand, captionCues, cutRanges, emptyDoc, readClips, readStyle, segmentArgs, totalLength, transitionAt, type EditDoc } from '../src/lib/video/build'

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

describe('cutting and typed instructions', () => {
  const base: EditDoc = { ...emptyDoc(), speed: 2, segments: [{ id: 'a', fileId: 'f', start: 10, end: 30 }, { id: 'b', fileId: 'p', start: 0, end: 5, photo: true }],
    subtitles: [{ id: 's', start: 4, end: 6, text: 'hello there' }] }
  let n = 0
  const id = () => `n${n++}`
  it('maps finished-video times back to the source clips', () => {
    const d = cutRanges(base, [[2, 6], [10, 12]], id)
    expect(d.segments.map(s => [s.start, s.end])).toEqual([[14, 22], [0, 2]])
    expect(d.subtitles.map(c => [c.start, c.end])).toEqual([[2, 4]])
  })
  it('refuses to remove everything', () => expect(() => cutRanges(base, [], id)).toThrow('whole video'))
  it('does only the allowed actions', () => {
    const r = applyCommand(base, '{"actions":[{"op":"speed","value":1},{"op":"delete_project"},{"op":"look","value":"neon"},{"op":"sticker","text":"🔥","from":0,"to":2}]}', id)
    expect(r.done).toEqual(['speed 1×', 'added “🔥”'])
    expect([r.doc.subtitles[0].start, totalLength(r.doc), r.doc.stickers.length]).toEqual([8, 25, 1])
  })
  it('keeps the chosen caption lines near the asked length', () => {
    const lines = [0, 10, 20, 30].map((t, i) => ({ id: `${i}`, start: t, end: t + 9, text: 'x' }))
    expect(readClips('{"keep":[3,1,2,4,99]}', lines, 10).ranges.length).toBe(1)
    expect(() => readClips('{"keep":[]}', lines, 15)).toThrow()
  })
  it('splits captions into pop-up words', () => expect(captionCues({ ...base, captionMode: 'pop', subtitles: [{ id: 's', start: 0, end: 4, text: 'one two three four five six seven' }] }).length).toBeGreaterThan(1))
})
