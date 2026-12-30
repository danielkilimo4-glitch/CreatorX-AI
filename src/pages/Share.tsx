import { useEffect, useState } from 'react'
import { deleteShare, getShare, linkFor, listShares, respondShare, STATUS, type Share, type Shared } from '../lib/share'
import { maybeSignedIn } from '../lib/cloud'
import { download } from '../lib/zip'
import { Heading, Confirm, ErrorNote, when, message } from '../ui'

/** What the client sees. No account and no app menus. */
export default function SharePage({ token }: { token: string }) {
  const [item, setItem] = useState<Shared | null>()
  const [who, setWho] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const load = () => getShare(token).then(s => setItem(s ?? null)).catch(e => { setItem(null); setError(message(e)) })
  useEffect(() => { void load() }, [token])

  async function answer(a: 'approved' | 'changes') {
    if (!who.trim()) return setError('Enter your name.')
    if (a === 'changes' && !note.trim()) return setError('Say what should change.')
    setBusy(true); setError('')
    try { await respondShare(token, a, who, note); setNote(''); await load() } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  const save = async (s: Shared) => download(await (await fetch(s.data)).blob(), s.kind === 'pdf' ? 'document.pdf' : 'design.jpg')

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-6 text-sm">
      {item === undefined && <p role="status">Loading…</p>}
      {item === null && !error && <div className="card">This link doesn’t work. It may have expired or been deleted. Ask the sender for a new one.</div>}
      {item && <>
        <h1 data-no-translate className="text-xl font-bold break-words">{item.title}</h1>
        <section className="card space-y-3">
          {item.kind === 'image' && <img src={item.data} alt={item.title} className="w-full rounded-xl" />}
          {item.summary && <p data-no-translate className="break-words whitespace-pre-wrap">{item.summary}</p>}
          <button type="button" className="btn w-full" onClick={() => void save(item)}>{item.kind === 'pdf' ? 'Download the PDF' : 'Download the picture'}</button>
        </section>
        {item.status !== 'waiting' && <p role="status" className="card"><b>{STATUS[item.status]}</b> by <span data-no-translate>{item.reply_name}</span>.<span data-no-translate className="block break-words">{item.reply_comment}</span></p>}
        {item.status !== 'approved' && <section className="card space-y-3">
          <label className="block">Your name<input className="field mt-1" maxLength={80} value={who} onChange={e => setWho(e.target.value)} /></label>
          <label className="block">Comment<textarea className="field mt-1" rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void answer('approved')}>Approve</button>
            <button type="button" className="btn" disabled={busy} onClick={() => void answer('changes')}>Ask for changes</button>
          </div>
        </section>}
      </>}
      <ErrorNote text={error} />
      <p className="text-center text-xs text-slate-500">Sent with <a className="underline" href="#/">CreatorX AI</a></p>
    </main>
  )
}

/** The sender's list of links and answers. */
export function Links() {
  const signedIn = maybeSignedIn()
  const [links, setLinks] = useState<Share[]>()
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [remove, setRemove] = useState<Share>()
  const load = () => listShares().then(setLinks).catch(e => setError(message(e)))
  useEffect(() => { if (signedIn) void load() }, [signedIn])

  return (
    <>
      <Heading title="Client Links" sub="Posters and invoices you sent for approval." />
      {!signedIn && <p className="card text-sm">To use client links, <a className="underline" href="#/account">sign in or create a free account</a>.</p>}
      {signedIn && !links && !error && <p role="status">Loading…</p>}
      {links?.length === 0 && <p className="card text-sm">No links yet. Make a poster or invoice, then tap “Send to client for approval”.</p>}
      {!!links?.length && <button type="button" className="btn mb-3 w-full" onClick={() => void load()}>Check for answers</button>}
      <div className="space-y-3">{links?.map(l => <article key={l.token} className="card space-y-2 text-sm">
        <h2 data-no-translate className="font-semibold break-words">{l.title}</h2>
        <p className={l.status === 'approved' ? 'text-emerald-300' : l.status === 'changes' ? 'text-amber-200' : 'text-slate-400'}>{new Date(l.expires_at) < new Date() ? 'Expired' : STATUS[l.status]}{l.reply_name && <span data-no-translate>{` · ${l.reply_name}`}</span>}</p>
        {l.reply_comment && <p data-no-translate className="break-words">{l.reply_comment}</p>}
        <p className="text-xs text-slate-500">{when(Date.parse(l.created_at))}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(linkFor(l.token)).then(() => setNote('Link copied.'), () => setNote(linkFor(l.token)))}>Copy link</button>
          <button type="button" className="btn btn-danger" onClick={() => setRemove(l)}>Delete</button>
        </div>
      </article>)}</div>
      {note && <p role="status" className="mt-3 text-sm break-all text-emerald-300">{note}</p>}
      <ErrorNote text={error} />
      {remove && <Confirm title="Delete link?" message="Your client will no longer be able to open it." action="Delete"
        onClose={() => setRemove(undefined)} onConfirm={() => { const t = remove.token; setRemove(undefined); deleteShare(t).then(load).catch(e => setError(message(e))) }} />}
    </>
  )
}
