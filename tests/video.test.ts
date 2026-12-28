import { describe, it, expect } from 'vitest'
import { keepRanges, outputSize, parseSrt, toSrt, parseInfo } from '../src/lib/video/build'

const info = { duration: 1, width: 1920, height: 1080, hasAudio: true }
describe('video helpers', () => {
  it('computes even output sizes', () => {
    expect(outputSize('9:16', 720, info)).toEqual([720, 1280])
    expect(outputSize('16:9', 720, info)).toEqual([1280, 720])
    expect(outputSize('4:5', 720, info)).toEqual([720, 900])
    expect(outputSize('original', 480, info)).toEqual([854, 480])
  })
  it('round-trips SRT', () => {
    const cues = [{ id: 'a', start: 1.5, end: 3661.25, text: 'Habari\nyako' }]
    expect(parseSrt(toSrt(cues))).toEqual([{ start: 1.5, end: 3661.25, text: 'Habari\nyako' }])
  })
  it('keeps the parts between silences', () => {
    const r = keepRanges('silence_start: 2\nsilence_end: 4 | x', 10, 16)
    expect(r.map(x => x.map(v => +v.toFixed(2)))).toEqual([[10, 12.15], [13.85, 16]])
    expect(keepRanges('', 0, 5)).toEqual([[0, 5]])
    expect(keepRanges('silence_start: 0', 0, 5)).toEqual([])
  })
  it('reads stream details and rotation', () => {
    const log = 'Duration: 00:01:02.50, start\n Stream #0:0: Video: h264, yuv420p, 1920x1080, 30 fps\n displaymatrix: rotation of -90.00 degrees'
    expect(parseInfo(log)).toEqual({ duration: 62.5, width: 1080, height: 1920, hasAudio: false })
  })
})
