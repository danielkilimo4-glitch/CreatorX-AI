// CREATORX AI server: holds the AI key and forwards chat, writing and transcription requests.
// No dependencies. Works with any OpenAI-compatible provider. Nothing is stored or logged.
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { Fail, makePay } from './pay.mjs'
import { systemPrompt, TOOLS, writingPrompt } from './prompts.mjs'

const MB = 1024 * 1024
const VOICES = ['hannah', 'autumn', 'diana', 'austin', 'daniel', 'troy']

export function makeServer(env = process.env, fetcher = fetch) {
  const key = (env.AI_API_KEY || '').trim()
  const base = (env.AI_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, '')
  const model = env.AI_MODEL || 'openai/gpt-oss-120b'
  const stt = env.AI_STT_MODEL || 'whisper-large-v3-turbo'
  const origins = (env.ALLOWED_ORIGINS || 'https://creatorx-ai-9ssa.onrender.com').split(',').map(s => s.trim())
  const tts = env.AI_TTS_MODEL || 'canopylabs/orpheus-v1-english'
  const cfAccount = (env.CF_ACCOUNT_ID || '').trim(), cfToken = (env.CF_API_TOKEN || '').trim()
  const perMinute = Number(env.LIMIT_PER_MINUTE) || 10, perDay = Number(env.LIMIT_PER_DAY) || 40, allDay = Number(env.LIMIT_ALL_DAY) || 95
  const hits = new Map(), totals = new Map(); let day = ''
  const pay = makePay(env, fetcher), pros = new Map()
  // Pro members get more each day, and a slice of the shared allowance is held back for them.
  const proPerDay = Number(env.LIMIT_PER_DAY_PRO) || 90, reserve = env.LIMIT_PRO_RESERVE === undefined ? 20 : Number(env.LIMIT_PRO_RESERVE)

  async function isPro(req) {
    const auth = req.headers.authorization
    if (!pay.ready || !auth) return false
    const known = pros.get(auth)
    if (known && Date.now() - known.at < 600_000) return known.pro
    let pro = false
    try { const u = await pay.user(req); pro = !!u && await pay.proUntil(u.id) > 0 } catch { /* treat as free */ }
    if (pros.size > 500) pros.clear()
    pros.set(auth, { pro, at: Date.now() })
    return pro
  }
  const signedIn = async req => {
    const u = await pay.user(req)
    if (!u) throw new Fail(401, 'Sign in first.')
    return u
  }
  const payRoutes = {
    '/pay/status': async req => pay.status(await signedIn(req)),
    '/pay/start': async req => { const u = await signedIn(req); const over = limited(u.id, '/pay/start', 3, 10, 500); if (over) throw new Fail(429, over); return pay.start(u, (await json(req)).phone) },
    '/pay/check': async req => pay.check(await signedIn(req), (await json(req)).checkout),
  }

  /** Returns a message when the caller is over a limit. */
  function limited(ip, kind, minute = perMinute, daily = perDay, shared = allDay) {
    const now = Date.now(), today = new Date(now).toISOString().slice(0, 10)
    if (today !== day) { day = today; totals.clear(); hits.clear() }
    const id = `${kind} ${ip}`, total = totals.get(kind) || 0
    const h = hits.get(id) || { count: 0, recent: [] }
    h.recent = h.recent.filter(t => now - t < 60_000)
    if (total >= shared) return 'The free AI allowance for today is used up. Try again tomorrow.'
    if (h.count >= daily) return 'You’ve reached today’s AI limit. Try again tomorrow.'
    if (h.recent.length >= minute) return 'Too many requests. Wait a minute and try again.'
    h.count++; h.recent.push(now); hits.set(id, h); totals.set(kind, total + 1)
  }

  async function body(req, max) {
    const parts = []; let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > max) throw new Fail(413, 'That is too large to send.')
      parts.push(chunk)
    }
    return Buffer.concat(parts)
  }
  const json = async req => {
    try { return JSON.parse((await body(req, 64 * 1024)).toString()) || {} } catch (e) { throw e instanceof Fail ? e : new Fail(400, 'Bad request.') }
  }

  async function provider(path, init) {
    let res
    try { res = await fetcher(base + path, { ...init, headers: { authorization: `Bearer ${key}`, ...init.headers }, signal: AbortSignal.timeout(90_000) }) }
    catch { throw new Fail(502, 'The AI service didn’t answer. Try again.') }
    if (res.ok) return init.binary ? Buffer.from(await res.arrayBuffer()) : res.json()
    if (res.status === 400 && /terms/i.test(await res.text().catch(() => ''))) throw new Fail(502, 'The site owner must first accept this AI model’s terms in the Groq console.')
    console.error('provider status', res.status)
    if (res.status === 429) throw new Fail(429, 'The free AI allowance is busy or used up. Try again later.')
    if (res.status === 401 || res.status === 403) throw new Fail(502, 'The AI key was rejected. The site owner needs to check it.')
    throw new Fail(502, 'The AI service couldn’t handle that request. Try again.')
  }

  async function complete(messages, tools) {
    const data = await provider('/chat/completions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model, messages, max_completion_tokens: 1500, temperature: 0.6,
        ...(model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
        ...(tools ? { tools, tool_choice: 'auto' } : {}),
      }),
    })
    const m = data.choices?.[0]?.message
    if (!m || (!m.content && !m.tool_calls?.length)) throw new Fail(502, 'The AI sent an empty reply. Try again.')
    return { role: 'assistant', content: m.content || '', ...(m.tool_calls?.length ? { tool_calls: m.tool_calls } : {}) }
  }

  const routes = {
    async '/speak'(req) {
      const { text, voice } = await json(req)
      if (typeof text !== 'string' || !text.trim() || text.length > 200) throw new Fail(400, 'Each voice part must be 1 to 200 characters.')
      const audio = await provider('/audio/speech', {
        binary: true, method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: tts, input: text, voice: VOICES.includes(voice) ? voice : VOICES[0], response_format: 'wav' }),
      })
      return { audio: audio.toString('base64') }
    },
    async '/image'(req) {
      if (!cfToken || !cfAccount) throw new Fail(503, 'AI images aren’t switched on yet.')
      const { prompt } = await json(req)
      if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 1000) throw new Fail(400, 'Describe the picture in up to 1000 characters.')
      let res
      try {
        res = await fetcher(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfAccount)}/ai/run/@cf/black-forest-labs/flux-1-schnell`, {
          method: 'POST', headers: { authorization: `Bearer ${cfToken}`, 'content-type': 'application/json' },
          body: JSON.stringify({ prompt, steps: 4 }), signal: AbortSignal.timeout(90_000),
        })
      } catch { throw new Fail(502, 'The image service didn’t answer. Try again.') }
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.result?.image) {
        console.error('image status', res.status)
        throw new Fail(res.status === 429 ? 429 : 502, res.status === 429 ? 'Today’s free image allowance is used up.' : 'The image couldn’t be made. Try different words.')
      }
      return { image: data.result.image }
    },
    async '/chat'(req) {
      const { messages, agent, today, page } = await json(req)
      const ok = Array.isArray(messages) && messages.length > 0 && messages.length <= 24
        && messages.every(m => m && ['user', 'assistant', 'tool'].includes(m.role) && typeof (m.content ?? '') === 'string')
      if (!ok || messages[0].role !== 'user') throw new Fail(400, 'Bad request.')
      return { message: await complete([{ role: 'system', content: systemPrompt(agent, today, page) }, ...messages], TOOLS) }
    },
    async '/write'(req) {
      const input = await json(req)
      return { text: (await complete(writingPrompt(input))).content }
    },
    async '/transcribe'(req) {
      const type = req.headers['content-type'] || ''
      if (!type.startsWith('audio/')) throw new Fail(415, 'Only audio can be transcribed.')
      const audio = await body(req, 10 * MB)
      if (!audio.length) throw new Fail(400, 'The audio was empty.')
      const form = new FormData()
      form.set('file', new Blob([audio], { type }), 'audio.mp3')
      form.set('model', stt); form.set('response_format', 'verbose_json'); form.set('temperature', '0')
      const lang = new URL(req.url, 'http://x').searchParams.get('language')
      if (lang === 'en' || lang === 'sw') form.set('language', lang)
      const data = await provider('/audio/transcriptions', { method: 'POST', headers: {}, body: form })
      return { segments: (data.segments || []).map(s => ({ start: s.start, end: s.end, text: String(s.text).trim() })).filter(s => s.text) }
    },
  }

  return createServer(async (req, res) => {
    const origin = req.headers.origin, allowed = origins.includes(origin)
    const send = (status, data) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'Origin', ...(allowed ? { 'access-control-allow-origin': origin } : {}) })
      res.end(JSON.stringify(data))
    }
    const path = req.url.split('?')[0]
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(allowed ? 204 : 403, allowed ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'content-type,authorization', 'access-control-max-age': '86400', vary: 'Origin' } : {})
        return res.end()
      }
      if (req.method === 'GET' && (path === '/health' || path === '/')) return send(200, { ok: true, ai: !!key, voice: !!key, image: !!(cfToken && cfAccount), ...(pay.ready ? { pay: pay.mode } : {}) })
      // Safaricom calls this one itself, so it has a secret address instead of an origin check.
      if (req.method === 'POST' && path === `/pay/callback/${pay.hook}`) {
        await pay.callback(await json(req))
        return send(200, { ResultCode: 0, ResultDesc: 'Accepted' })
      }
      if (req.method === 'POST' && Object.hasOwn(payRoutes, path)) {
        if (!allowed) throw new Fail(403, 'This server only answers the CREATORX AI website.')
        return send(200, await payRoutes[path](req))
      }
      const route = req.method === 'POST' && Object.hasOwn(routes, path) && routes[path]
      if (!route) throw new Fail(404, 'Not found.')
      if (!allowed) throw new Fail(403, 'This server only answers the CREATORX AI website.')
      if (!key && path !== '/image') throw new Fail(503, 'AI isn’t switched on yet.')
      // Render puts the visitor's address first. A forged header can dodge the per-person limit, not the daily total.
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim()
      const over = await isPro(req) ? limited(ip, path, perMinute, proPerDay) : limited(ip, path, perMinute, perDay, pay.ready && pay.mode === 'live' ? allDay - reserve : allDay)
      if (over) throw new Fail(429, over)
      send(200, await route(req))
    } catch (e) {
      if (!(e instanceof Fail)) console.error(e?.name, e?.message)
      send(e instanceof Fail ? e.status : 500, { error: e instanceof Fail ? e.message : 'Something went wrong.' })
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 8787
  makeServer().listen(port, '0.0.0.0', () => console.log('AI server on', port))
}
