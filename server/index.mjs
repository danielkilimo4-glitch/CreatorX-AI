// CREATORX AI server: holds the AI key and forwards chat, writing and transcription requests.
// No dependencies. Works with any OpenAI-compatible provider. Nothing is stored or logged.
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { systemPrompt, TOOLS, writingPrompt } from './prompts.mjs'

const MB = 1024 * 1024

export function makeServer(env = process.env, fetcher = fetch) {
  const key = (env.AI_API_KEY || '').trim()
  const base = (env.AI_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, '')
  const model = env.AI_MODEL || 'openai/gpt-oss-120b'
  const stt = env.AI_STT_MODEL || 'whisper-large-v3-turbo'
  const origins = (env.ALLOWED_ORIGINS || 'https://creatorx-ai-9ssa.onrender.com').split(',').map(s => s.trim())
  const perMinute = Number(env.LIMIT_PER_MINUTE) || 6, perDay = Number(env.LIMIT_PER_DAY) || 40, allDay = Number(env.LIMIT_ALL_DAY) || 95
  const hits = new Map(); let day = '', total = 0

  /** Returns a message when the caller is over a limit. */
  function limited(ip) {
    const now = Date.now(), today = new Date(now).toISOString().slice(0, 10)
    if (today !== day) { day = today; total = 0; hits.clear() }
    const h = hits.get(ip) || { count: 0, recent: [] }
    h.recent = h.recent.filter(t => now - t < 60_000)
    if (total >= allDay) return 'The free AI allowance for today is used up. Try again tomorrow.'
    if (h.count >= perDay) return 'You’ve reached today’s AI limit. Try again tomorrow.'
    if (h.recent.length >= perMinute) return 'Too many requests. Wait a minute and try again.'
    h.count++; h.recent.push(now); hits.set(ip, h); total++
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
    if (res.ok) return res.json()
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
    async '/chat'(req) {
      const { messages, agent, today } = await json(req)
      const ok = Array.isArray(messages) && messages.length > 0 && messages.length <= 24
        && messages.every(m => m && ['user', 'assistant', 'tool'].includes(m.role) && typeof (m.content ?? '') === 'string')
      if (!ok || messages[0].role !== 'user') throw new Fail(400, 'Bad request.')
      return { message: await complete([{ role: 'system', content: systemPrompt(agent, today) }, ...messages], TOOLS) }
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
        res.writeHead(allowed ? 204 : 403, allowed ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET,POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'Origin' } : {})
        return res.end()
      }
      if (req.method === 'GET' && (path === '/health' || path === '/')) return send(200, { ok: true, ai: !!key })
      const route = req.method === 'POST' && Object.hasOwn(routes, path) && routes[path]
      if (!route) throw new Fail(404, 'Not found.')
      if (!allowed) throw new Fail(403, 'This server only answers the CREATORX AI website.')
      if (!key) throw new Fail(503, 'AI isn’t switched on yet.')
      // Render puts the visitor's address first. A forged header can dodge the per-person limit, not the daily total.
      const over = limited(String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim())
      if (over) throw new Fail(429, over)
      send(200, await route(req))
    } catch (e) {
      if (!(e instanceof Fail)) console.error(e?.name, e?.message)
      send(e instanceof Fail ? e.status : 500, { error: e instanceof Fail ? e.message : 'Something went wrong.' })
    }
  })
}

class Fail extends Error { constructor(status, message) { super(message); this.status = status } }

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 8787
  makeServer().listen(port, '0.0.0.0', () => console.log('AI server on', port))
}
