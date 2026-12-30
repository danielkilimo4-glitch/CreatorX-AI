/** Talks to our own AI server. The AI key lives there, never in this app. */
import { accessToken, maybeSignedIn } from './cloud'
import { joinWav } from './voice'
declare const __AI_URL__: string

export interface ToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }
export interface Message { role: 'user' | 'assistant' | 'tool'; content: string; tool_calls?: ToolCall[]; tool_call_id?: string }
export type AiStatus = 'ready' | 'off' | 'offline'

async function request<T>(path: string, init: RequestInit, timeout = 100_000): Promise<T> {
  let res: Response
  // Signed-in people send their login so Pro members get the higher allowance.
  if (init.method === 'POST' && maybeSignedIn()) {
    const token = await accessToken().catch(() => undefined)
    if (token) init = { ...init, headers: { ...init.headers, authorization: `Bearer ${token}` } }
  }
  const signal = AbortSignal.any([AbortSignal.timeout(timeout), ...(init.signal ? [init.signal] : [])])
  try { res = await fetch(__AI_URL__ + path, { ...init, signal }) }
  catch {
    if (init.signal?.aborted) throw new Error('Cancelled.')
    throw new Error('Couldn’t reach the AI server. Check your internet and try again in a minute.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'The AI server had a problem. Try again in a minute.')
  return data as T
}
const post = <T>(path: string, body: unknown, signal?: AbortSignal) => request<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })

let health: Promise<{ ai: boolean; image?: boolean }> | undefined
/** The free server sleeps when idle, so the first check can take about a minute. */
function check() {
  health ??= request<{ ai: boolean; image?: boolean }>('/health', {}, 80_000).catch(e => { health = undefined; throw e })
  return health
}
export const aiStatus = () => check().then(d => (d.ai ? 'ready' : 'off') as AiStatus, () => 'offline' as AiStatus)
export const imageReady = () => check().then(d => !!d.image, () => false)

/** The last few turns, always starting with something the user said. */
export function recent(messages: Message[], max = 14) {
  let from = Math.max(0, messages.length - max)
  while (from < messages.length && messages[from].role !== 'user') from++
  if (from === messages.length) from = messages.map(m => m.role).lastIndexOf('user')
  return messages.slice(Math.max(0, from)).slice(0, 24)
}

export const chat = (messages: Message[], agent: string, today: string, page: string) => post<{ message: Message }>('/chat', { messages: recent(messages), agent, today, page }).then(d => d.message)
export const write = (input: Record<string, string>) => post<{ text: string }>('/write', input).then(d => d.text)
export const transcribe = (audio: Blob, language: string, signal?: AbortSignal) =>
  request<{ segments: { start: number; end: number; text: string }[] }>(`/transcribe?language=${language}`, { method: 'POST', headers: { 'content-type': 'audio/mpeg' }, body: audio, signal }, 150_000).then(d => d.segments)

const bytes = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0))
export const picture = (prompt: string) => post<{ image: string }>('/image', { prompt }).then(d => new Blob([bytes(d.image)], { type: 'image/jpeg' }))

/** One short part at a time; progress is reported so long scripts don't look stuck. */
export async function speak(parts: string[], voice: string, progress: (done: number) => void) {
  const wavs: Uint8Array[] = []
  for (const text of parts) {
    progress(wavs.length)
    wavs.push(bytes((await post<{ audio: string }>('/speak', { text, voice })).audio))
  }
  return new Blob([joinWav(wavs)], { type: 'audio/wav' })
}

/** Three ready replies to a customer. Anything unexpected is dropped. */
export async function writeReplies(text: string, audience: string, language: string): Promise<string[]> {
  const { text: out } = await post<{ text: string }>('/write', { kind: 'reply', text, audience, language })
  let replies: unknown
  try { replies = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)).replies } catch { /* handled below */ }
  const list = (Array.isArray(replies) ? replies : []).filter((r): r is string => typeof r === 'string' && !!r.trim()).slice(0, 3)
  if (!list.length) throw new Error('The AI reply couldn’t be read. Tap the button to try again.')
  return list
}
