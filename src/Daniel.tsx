import { useEffect, useRef, useState } from 'react'
import { Copy, MessageCircle, RotateCcw, Send, X } from 'lucide-react'
import { aiStatus, chat, type AiStatus, type Message } from './lib/ai'
import { basicReply, toAction, type Action } from './lib/daniel'
import { today } from './lib/business'
import { ErrorNote, message } from './ui'

interface Shown { from: 'me' | 'daniel'; text: string; links?: { label: string; href: string }[] }
interface Saved { shown: Shown[]; history: Message[]; agent: string }
const KEY = 'creatorx.daniel'
const AGENTS = ['general', 'video', 'image', 'audio', 'writing', 'social', 'marketing', 'research', 'productivity']
const IDEAS = ['Make me a poster for a weekend sale', 'Plan 5 TikTok posts for my business', 'Draft an invoice', 'Make me a to-do list for a product launch', 'How do I add subtitles to a video?']

function restore(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '')
    if (Array.isArray(s.shown) && Array.isArray(s.history)) return s
  } catch { /* nothing saved */ }
  return { shown: [], history: [], agent: 'general' }
}

/** A tool call that was never answered (the page closed while waiting) would break the next request. */
function answered(history: Message[]) {
  const done = new Set(history.map(m => m.tool_call_id))
  return history.flatMap(m => [m, ...(m.tool_calls ?? []).filter(c => !done.has(c.id)).map(c => ({ role: 'tool' as const, tool_call_id: c.id, content: 'Not approved.' }))])
}

export function Chat({ onNavigate }: { onNavigate?: () => void }) {
  const [state, setState] = useState<Saved>(() => { const s = restore(); return { ...s, history: answered(s.history) } })
  const [status, setStatus] = useState<AiStatus | 'checking'>('checking')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<Action[]>([])
  const end = useRef<HTMLDivElement>(null)
  const current = useRef(state)

  const update = (fn: (s: Saved) => Saved) => {
    current.current = fn(current.current)
    setState(current.current)
    try { localStorage.setItem(KEY, JSON.stringify({ ...current.current, shown: current.current.shown.slice(-60), history: current.current.history.slice(-40) })) } catch { /* storage full */ }
  }
  const say = (s: Shown) => update(v => ({ ...v, shown: [...v.shown, s] }))
  const remember = (m: Message) => update(v => ({ ...v, history: [...v.history, m] }))

  useEffect(() => { let live = true; current.current = state; aiStatus().then(s => live && setStatus(s)); return () => { live = false } }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [state.shown.length, pending.length, busy])

  const answerTool = (id: string, content: string) => remember({ role: 'tool', tool_call_id: id, content })

  /** Asks the model, runs harmless tools, and queues anything that saves data for approval. */
  async function step(rounds = 0) {
    const reply = await chat(current.current.history, current.current.agent, today(), location.hash.slice(1) || '/')
    remember(reply)
    if (reply.content) say({ from: 'daniel', text: reply.content })
    const waiting: Action[] = []
    for (const call of reply.tool_calls ?? []) {
      const action = toAction(call)
      if (typeof action === 'string') answerTool(call.id, action)
      else if (action.needsApproval) waiting.push(action)
      else {
        const { result, link } = await action.run()
        answerTool(call.id, result)
        say({ from: 'daniel', text: action.title, links: link ? [{ label: action.title, href: link }] : [] })
      }
    }
    if (waiting.length) setPending(waiting)
    else if (reply.tool_calls?.length && !reply.content && rounds < 1 && reply.tool_calls.some(c => typeof toAction(c) === 'string')) await step(rounds + 1)
  }

  async function send(textIn: string) {
    const value = textIn.trim()
    if (!value || busy || status === 'checking') return
    setInput(''); setError('')
    pending.forEach(a => answerTool(a.call.id, 'Not approved.')); setPending([])
    say({ from: 'me', text: value })
    if (status !== 'ready') { const r = basicReply(value); say({ from: 'daniel', ...r }); return }
    setBusy(true)
    remember({ role: 'user', content: value.slice(0, 4000) })
    try { await step() } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }

  async function decide(action: Action, ok: boolean) {
    setError('')
    const rest = pending.filter(a => a !== action)
    setPending(rest)
    try {
      if (ok) {
        const { result, link } = await action.run()
        answerTool(action.call.id, result)
        say({ from: 'daniel', text: result, links: link ? [{ label: 'Open it', href: link }] : [] })
      } else {
        answerTool(action.call.id, 'The user cancelled this.')
        say({ from: 'daniel', text: 'Cancelled. Nothing was saved.' })
      }
    } catch (e) { answerTool(action.call.id, `Failed: ${message(e)}`); setError(message(e)) }
  }

  const note = status === 'checking' ? 'Connecting… the free server can take a minute to wake up.'
    : status === 'ready' ? 'AI is on. What you type here is sent to the AI provider.'
    : status === 'off' ? 'Basic mode, not AI: the AI key hasn’t been added yet.'
    : 'Basic mode, not AI: the AI server can’t be reached.'

  return (
    <div className="flex min-h-0 flex-1 flex-col text-sm">
      <div className="mb-2 flex gap-2">
        <select className="field min-w-0 flex-1 capitalize" aria-label="Agent" value={state.agent} onChange={e => update(v => ({ ...v, agent: e.target.value }))}>
          {AGENTS.map(a => <option key={a} value={a}>{a} agent</option>)}
        </select>
        <button type="button" className="btn" disabled={busy || !state.shown.length} onClick={() => { update(v => ({ ...v, shown: [], history: [] })); setPending([]); setError('') }}>Clear</button>
      </div>
      <p role="status" className="mb-2 text-xs text-slate-400">{note}</p>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto" aria-live="polite">
        {!state.shown.length && <>
          <p className="card">Habari! I’m Daniel. Tell me what you want to make or get done.</p>
          {IDEAS.map(i => <button key={i} type="button" className="btn w-full !justify-start py-2 text-left" disabled={status === 'checking'} onClick={() => void send(i)}>{i}</button>)}
        </>}
        {state.shown.map((s, i) => <div key={i} data-no-translate className={`w-fit max-w-[88%] rounded-2xl px-3 py-2 break-words whitespace-pre-wrap ${s.from === 'me' ? 'ml-auto bg-violet-600' : 'bg-white/10'}`}>
          {s.text}
          {s.from === 'daniel' && s.text.length > 80 && <button type="button" className="mt-2 flex min-h-11 cursor-pointer items-center gap-1 text-xs text-slate-300" onClick={() => void navigator.clipboard.writeText(s.text).catch(() => setError('Copying was blocked.'))}><Copy size={14} />Copy</button>}
          {s.links?.map(l => <a key={l.href} href={l.href} onClick={onNavigate} className="btn mt-2 flex capitalize">{l.label}</a>)}
        </div>)}
        {pending.map(a => <div key={a.call.id} className="card border-violet-500/60">
          <p className="font-semibold">{a.title}?</p>
          <p data-no-translate className="my-2 max-h-48 overflow-y-auto break-words whitespace-pre-wrap text-slate-300">{a.detail}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-primary" onClick={() => void decide(a, true)}>Approve</button>
            <button type="button" className="btn" onClick={() => void decide(a, false)}>Cancel</button>
          </div>
        </div>)}
        {busy && <p className="text-violet-300">Daniel is thinking…</p>}
        <ErrorNote text={error} />
        {error && !busy && status === 'ready' && state.history.at(-1)?.role !== 'assistant' && <button type="button" className="btn" onClick={async () => {
          setError(''); setBusy(true)
          try { await step() } catch (e) { setError(message(e)) } finally { setBusy(false) }
        }}><RotateCcw size={16} />Try again</button>}
        <div ref={end} />
      </div>
      <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); void send(input) }}>
        <input className="field min-w-0" aria-label="Message Daniel" placeholder="Ask Daniel…" maxLength={4000} value={input} onChange={e => setInput(e.target.value)} />
        <button className="btn btn-primary shrink-0" aria-label="Send" disabled={!input.trim() || busy || status === 'checking'}><Send size={18} /></button>
      </form>
    </div>
  )
}

/** The floating button and panel, available on every screen. */
export default function Daniel({ raised }: { raised: boolean }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} className={`btn btn-primary fixed right-4 z-20 !min-h-14 !rounded-full shadow-lg ${raised ? 'bottom-20 lg:bottom-6' : 'bottom-6'}`} aria-label="Chat with Daniel">
      <MessageCircle size={22} />Daniel
    </button>
  )
  return (
    <div role="dialog" aria-label="Chat with Daniel" className="fixed inset-0 z-30 flex flex-col bg-ink p-3 sm:inset-auto sm:right-4 sm:bottom-4 sm:h-[36rem] sm:max-h-[85dvh] sm:w-96 sm:rounded-2xl sm:border sm:border-white/15 sm:shadow-2xl">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-lg font-bold">Daniel <span className="text-xs font-normal text-slate-400">assistant</span></h2>
        <button type="button" className="btn !px-3" aria-label="Close chat" onClick={() => setOpen(false)}><X size={18} /></button>
      </div>
      <Chat onNavigate={() => setOpen(false)} />
    </div>
  )
}
