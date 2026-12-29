import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS server
import { makeServer } from '../server/index.mjs'
import { joinWav, splitScript } from '../src/lib/voice'
import { autoLevels, sharpen } from '../src/lib/enhance'
import { emptyDoc, segmentArgs } from '../src/lib/video/build'

const wav = (samples: number[]) => {
  const b = new Uint8Array(44 + samples.length), v = new DataView(b.buffer)
  const tag = (at: number, s: string) => [...s].forEach((c, i) => { b[at + i] = c.charCodeAt(0) })
  tag(0, 'RIFF'); tag(8, 'WAVE'); tag(12, 'fmt '); v.setUint32(16, 16, true); tag(36, 'data')
  v.setUint32(40, 0xffffffff, true); b.set(samples, 44); return b
}

describe('voice', () => {
  it('splits scripts into parts of 200 characters or less without losing words', () => {
    const text = 'Karibu sana to our shop. '.repeat(30) + 'x'.repeat(450)
    const parts = splitScript(text)
    expect(parts.every(p => p.length <= 200)).toBe(true)
    expect(parts.join('').replace(/ /g, '')).toBe(text.replace(/ /g, ''))
  })
  it('joins WAV files, tolerating streamed length headers', () => {
    const out = joinWav([wav([1, 2]), wav([3, 4])])
    expect([...out.slice(-4)]).toEqual([1, 2, 3, 4])
    expect(new DataView(out.buffer).getUint32(40, true)).toBe(4)
  })
})

describe('enhance and looks', () => {
  it('lifts a flat picture and leaves a single colour alone', () => {
    const px = (values: number[]) => new Uint8ClampedArray(values.flatMap(v => [v, v, v, 255]))
    expect(autoLevels(px([60, 100, 140])).contrast).toBeGreaterThan(100)
    expect(autoLevels(px([90, 90]))).toEqual({ brightness: 100, contrast: 100 })
    const flat = px(Array(9).fill(80))
    expect([...sharpen(flat, 3, 3)]).toEqual([...flat])
  })
  it('adds the look and mirror to the export', () => {
    const args = segmentArgs({ doc: { ...emptyDoc(), look: 'mono', mirror: true }, seg: { id: '1', fileId: 'f', start: 0, end: 2 }, input: 'a', info: { duration: 2, width: 10, height: 10, hasAudio: true }, size: [10, 10], overlays: [], index: 0, count: 1, output: 'o' }).join(' ')
    expect(args).toContain('hflip,hue=s=0')
  })
})

describe('voice and image server routes', () => {
  it('returns audio and images, and keeps images off without a key', async () => {
    const fake = async (url: string) => url.includes('cloudflare') ? Response.json({ result: { image: 'aGk=' } }) : new Response(new Uint8Array([7, 8]))
    const start = async (env: Record<string, string>) => { const s = makeServer({ ALLOWED_ORIGINS: 'https://s.test', AI_API_KEY: 'k', ...env }, fake); await new Promise<void>(r => s.listen(0, r)); return s }
    const post = (s: any, path: string, body: unknown) => fetch(`http://localhost:${s.address().port}${path}`, { method: 'POST', headers: { origin: 'https://s.test' }, body: JSON.stringify(body) })
    const off = await start({}), on = await start({ CF_ACCOUNT_ID: 'a', CF_API_TOKEN: 't' })
    expect(await (await post(on, '/speak', { text: 'hi', voice: 'nobody' })).json()).toEqual({ audio: 'Bwg=' })
    expect((await post(on, '/speak', { text: 'x'.repeat(201) })).status).toBe(400)
    expect((await post(off, '/image', { prompt: 'cat' })).status).toBe(503)
    expect(await (await post(on, '/image', { prompt: 'cat' })).json()).toEqual({ image: 'aGk=' })
    off.close(); on.close()
  })
})
