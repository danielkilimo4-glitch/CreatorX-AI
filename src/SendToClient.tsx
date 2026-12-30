import { useState } from 'react'
import { maybeSignedIn } from './lib/cloud'
import { createShare } from './lib/share'
import { ErrorNote, message } from './ui'

export default function SendToClient({ blob, title, summary }: { blob: Blob; title: string; summary?: string }) {
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  async function create() {
    setBusy(true); setError('')
    try { setLink(await createShare(blob, title, summary)) } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  const copy = () => navigator.clipboard.writeText(link).then(() => setNote('Link copied.'), () => setNote('Hold the link above to copy it.'))

  if (link) return <div className="mt-3 space-y-2 text-sm">
    <p>Your client link (works for 30 days):</p>
    <input readOnly aria-label="Client link" className="field" value={link} onFocus={e => e.target.select()} />
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className="btn" onClick={copy}>Copy link</button>
      <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Please check and approve: ${link}`)}`}>Send on WhatsApp</a>
    </div>
    {note && <p role="status" className="text-emerald-300">{note}</p>}
    <a className="underline" href="#/links">See your client’s answer</a>
  </div>

  return <div className="mt-2 text-sm">
    {!ask && <button type="button" className="btn w-full" onClick={() => setAsk(true)}>Send to client for approval</button>}
    {ask && (maybeSignedIn()
      ? <div className="rounded-xl border border-white/10 p-3">
        <p className="mb-2">This uploads a copy of this file. Anyone who has the link can see it.</p>
        <button type="button" className="btn btn-primary w-full" disabled={busy} onClick={create}>{busy ? 'Creating link…' : 'Create link'}</button>
      </div>
      : <p>To send a link, first <a className="underline" href="#/account">sign in or create a free account</a>.</p>)}
    <ErrorNote text={error} />
    {/upgrade to Pro/.test(error) && <div className="mt-2 grid grid-cols-2 gap-2"><a className="btn" href="#/links">My links</a><a className="btn" href="#/pro">See Pro</a></div>}
  </div>
}
