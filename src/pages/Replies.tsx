import { useState } from 'react'
import { writeReplies } from '../lib/ai'
import { loadBrand } from '../lib/brand'
import { Heading, ErrorNote, message } from '../ui'
import ProGate from '../ProGate'

export default function Replies() {
  const [from, setFrom] = useState('')
  const [facts, setFacts] = useState(() => { const b = loadBrand(); return [b.name, b.phone].filter(Boolean).join(', ') })
  const [language, setLanguage] = useState('English')
  const [replies, setReplies] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(-1)
  async function go() {
    setBusy(true); setError(''); setReplies([]); setCopied(-1)
    try { setReplies(await writeReplies(from, facts, language)) } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  return (
    <>
      <Heading title="Customer Replies" sub="Paste a customer’s message and get replies to choose from." />
      <ProGate name="Customer replies">
        <section className="card space-y-3 text-sm">
          <label className="block">Customer’s message<textarea className="field mt-1" rows={4} maxLength={1500} value={from} onChange={e => setFrom(e.target.value)} /></label>
          <label className="block">Facts to use (prices, delivery, opening hours)<textarea className="field mt-1" rows={3} maxLength={400} value={facts} onChange={e => setFacts(e.target.value)} /></label>
          <label className="block">Language<select className="field mt-1" value={language} onChange={e => setLanguage(e.target.value)}><option>English</option><option>Kiswahili</option></select></label>
          <button type="button" className="btn btn-primary w-full" disabled={busy || !from.trim()} onClick={go}>{busy ? 'Writing…' : 'Write replies'}</button>
          <p className="text-xs text-slate-500">The message is sent to the AI provider, so remove private details first. Check each reply before you send it.</p>
          <ErrorNote text={error} />
        </section>
        <div className="mt-3 space-y-3">{replies.map((r, i) => <article key={i} data-no-translate className="card space-y-2 text-sm">
          <p className="whitespace-pre-wrap break-words">{r}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(r).then(() => setCopied(i), () => setError('Hold the text to copy it.'))}>{copied === i ? 'Copied ✓' : 'Copy'}</button>
            <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(r)}`}>WhatsApp</a>
          </div>
        </article>)}</div>
      </ProGate>
    </>
  )
}
