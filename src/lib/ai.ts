/** Talks to our own AI server. The AI key lives there, never in this app. */
declare const __AI_URL__: string

export interface ToolCall { id: string; type: 'function'; function: { name: string; arguments: string } }
export interface Message { role: 'user' | 'assistant' | 'tool'; content: string; tool_calls?: ToolCall[]; tool_call_id?: string }
export type AiStatus = 'ready' | 'off' | 'offline'

async function request<T>(path: string, init: RequestInit, timeout = 100_000): Promise<T> {
  let res: Response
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

let status: Promise<AiStatus> | undefined
/** The free server sleeps when idle, so the first check can take about a minute. */
export function aiStatus() {
  status ??= request<{ ai: boolean }>('/health', {}, 80_000)
    .then(d => (d.ai ? 'ready' : 'off') as AiStatus, () => { status = undefined; return 'offline' as AiStatus })
  return status
}

/** The last few turns, always starting with something the user said. */
export function recent(messages: Message[], max = 14) {
  let from = Math.max(0, messages.length - max)
  while (from < messages.length && messages[from].role !== 'user') from++
  if (from === messages.length) from = messages.map(m => m.role).lastIndexOf('user')
  return messages.slice(Math.max(0, from)).slice(0, 24)
}

export const chat = (messages: Message[], agent: string, today: string) => post<{ message: Message }>('/chat', { messages: recent(messages), agent, today }).then(d => d.message)
export const write = (input: Record<string, string>) => post<{ text: string }>('/write', input).then(d => d.text)
export const transcribe = (audio: Blob, language: string, signal?: AbortSignal) =>
  request<{ segments: { start: number; end: number; text: string }[] }>(`/transcribe?language=${language}`, { method: 'POST', headers: { 'content-type': 'audio/mpeg' }, body: audio, signal }, 150_000).then(d => d.segments)
