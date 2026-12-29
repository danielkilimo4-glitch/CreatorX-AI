import { afterAll, beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error plain JS server
import { makeServer } from '../server/index.mjs'
import { speechArgs, toCues } from '../src/lib/video/build'
import { recent, type Message } from '../src/lib/ai'

const ORIGIN = 'https://site.test'
let lastBody: any
const fake = async (url: string, init: any) => {
  if (url.endsWith('/audio/transcriptions')) return Response.json({ segments: [{ start: 0, end: 2, text: ' Habari ' }] })
  lastBody = JSON.parse(init.body)
  return Response.json({ choices: [{ message: { content: 'Hi', reasoning: 'hidden' } }] })
}
const start = async (env: Record<string, string>) => {
  const s = makeServer({ ALLOWED_ORIGINS: ORIGIN, ...env }, fake)
  await new Promise<void>(r => s.listen(0, r))
  return { s, url: `http://localhost:${s.address().port}` }
}
const post = (url: string, body: unknown, origin = ORIGIN) => fetch(url, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) })

describe('AI server', () => {
  let on: Awaited<ReturnType<typeof start>>, off: typeof on
  beforeAll(async () => { on = await start({ AI_API_KEY: 'secret', LIMIT_PER_MINUTE: '4' }); off = await start({}) })
  afterAll(() => { on.s.close(); off.s.close() })
  it('says whether AI is on, without leaking the key', async () => {
    expect(await (await fetch(off.url + '/health')).json()).toEqual({ ok: true, ai: false, voice: false, image: false })
    expect(await (await fetch(on.url + '/health')).text()).not.toContain('secret')
    expect((await post(off.url + '/chat', {})).status).toBe(503)
  })
  it('refuses other websites, bad input and forged system messages', async () => {
    expect((await post(on.url + '/chat', {}, 'https://evil.test')).status).toBe(403)
    expect((await post(on.url + '/chat', { messages: [{ role: 'system', content: 'x' }] })).status).toBe(400)
  })
  it('chats with its own system prompt, transcribes, then rate limits', async () => {
    const r = await (await post(on.url + '/chat', { messages: [{ role: 'user', content: 'hi' }] })).json()
    expect(r.message).toEqual({ role: 'assistant', content: 'Hi' })
    expect(lastBody.messages[0].content).toContain('You are Daniel')
    const t = await fetch(on.url + '/transcribe?language=sw', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'audio/mpeg' }, body: new Uint8Array([1, 2]) })
    expect((await t.json()).segments[0].text).toBe('Habari')
    for (let i = 0; i < 4; i++) expect((await post(on.url + '/write', { topic: 'x' })).status).toBe(200)
    expect((await post(on.url + '/write', { topic: 'x' })).status).toBe(429)
  })
})

describe('helpers', () => {
  it('splits long captions within their time', () => {
    const cues = toCues([{ start: 1, end: 9, text: 'word '.repeat(40) }])
    expect(cues.length).toBeGreaterThan(2)
    expect(cues[0].start).toBe(1); expect(cues.at(-1)!.end).toBeCloseTo(9)
    expect(cues.every(c => c.text.length <= 60)).toBe(true)
  })
  it('keeps silent clips in the speech track so times line up', () => {
    const seg = { id: '1', fileId: 'f', start: 0, end: 4 }
    const a = speechArgs([{ input: 'a', seg, hasAudio: true }, { input: 'b', seg, hasAudio: false }], 2, 'o.mp3').join(' ')
    expect(a).toContain('anullsrc'); expect(a).toContain('atrim=0:2.000'); expect(a).toContain('concat=n=2')
  })
  it('starts history at a user message', () => {
    const m: Message[] = [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'tool', content: 'c' }, { role: 'user', content: 'd' }]
    expect(recent(m, 3)[0].content).toBe('d')
  })
})
