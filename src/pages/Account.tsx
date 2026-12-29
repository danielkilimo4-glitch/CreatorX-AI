import { useEffect, useState } from 'react'
import { currentUser, deleteAccount, lastSync, OtherAccount, signIn, signOut, signUp, signUpOpen, sync } from '../lib/cloud'
import { Heading, Confirm, ErrorNote, when, message } from '../ui'

export default function Account() {
  const [email, setEmail] = useState<string | null>()
  const [open, setOpen] = useState(true)
  const [form, setForm] = useState({ email: '', password: '' })
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [claim, setClaim] = useState(false)
  const [remove, setRemove] = useState(false)

  useEffect(() => {
    currentUser().then(u => setEmail(u?.email ?? null)).catch(e => { setEmail(null); setError(message(e)) })
    signUpOpen().then(setOpen)
  }, [])

  async function job(label: string, fn: () => Promise<void>) {
    setBusy(label); setError(''); setStatus('')
    try { await fn() } catch (e) { if (e instanceof OtherAccount) setClaim(true); else setError(message(e)) } finally { setBusy('') }
  }
  const doSync = (confirmed = false) => job('Syncing…', async () => {
    const r = await sync(confirmed); setClaim(false)
    setStatus(`Synced. ${r.sent} sent, ${r.received} received.${r.tooBig.length ? ` Too large for the cloud: ${r.tooBig.join(', ')}.` : ''}`)
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    void job(creating ? 'Creating account…' : 'Signing in…', async () => {
      await (creating ? signUp : signIn)(form.email.trim(), form.password)
      setForm({ email: '', password: '' }); setCreating(false); setEmail((await currentUser())?.email ?? null)
      await sync().then(r => setStatus(`You’re in. ${r.sent} sent, ${r.received} received.`))
    })
  }

  return (
    <>
      <Heading title="Account" sub="Back up your work and open it on another phone." />
      {email === undefined && <p role="status">Loading…</p>}
      {email === null && <form onSubmit={submit} className="card space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={!creating} className={`btn ${creating ? '' : 'btn-primary'}`} onClick={() => setCreating(false)}>Sign in</button>
          <button type="button" aria-pressed={creating} className={`btn ${creating ? 'btn-primary' : ''}`} onClick={() => setCreating(true)}>Create account</button>
        </div>
        {creating && !open && <p className="text-amber-200">New accounts aren’t open yet.</p>}
        <label className="block">Email<input type="email" required autoComplete="email" className="field mt-1" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
        <label className="block">Password<input type="password" required minLength={8} autoComplete={creating ? 'new-password' : 'current-password'} className="field mt-1" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label>
        {creating && <p className="text-xs text-slate-400">At least 8 characters. By creating an account you accept the <a className="underline" href="#/privacy">privacy and terms</a>.</p>}
        <button className="btn btn-primary w-full" disabled={!!busy || (creating && !open)}>{busy || (creating ? 'Create my account' : 'Sign in to my account')}</button>
        <p className="text-xs text-slate-500">Forgot your password? Contact us from the privacy page.</p>
      </form>}
      {email && <section className="card space-y-3 text-sm">
        <p>Signed in as <b className="break-all">{email}</b></p>
        <p className="text-slate-400">{lastSync() ? `Last synced ${when(lastSync())}.` : 'Not synced yet.'}</p>
        {claim && <div className="rounded-xl border border-amber-400/40 p-3">
          <p className="mb-2">The work on this phone was last synced to a different account. Copy it into this account too?</p>
          <button type="button" className="btn w-full" onClick={() => void doSync(true)}>Yes, copy it to {email}</button>
        </div>}
        <button type="button" className="btn btn-primary w-full" disabled={!!busy} onClick={() => void doSync()}>{busy || 'Sync now'}</button>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn" disabled={!!busy} onClick={() => void job('Signing out…', async () => { await signOut(); setEmail(null); setClaim(false) })}>Sign out</button>
          <button type="button" className="btn btn-danger" disabled={!!busy} onClick={() => setRemove(true)}>Delete account</button>
        </div>
      </section>}
      {status && <p role="status" className="mt-3 text-sm text-emerald-300">{status}</p>}
      <ErrorNote text={error} />
      <section className="card mt-4 text-sm text-slate-300">
        <h2 className="mb-1 font-semibold">What gets saved online</h2>
        <p>Projects with your writing, invoices, tasks, posts, campaigns and poster designs. Photos, videos, audio and video edits stay on this phone, so use a backup in Settings for those.</p>
      </section>
      {remove && <Confirm title="Delete account?" message="Your account and cloud copy are removed for good. Work on this phone stays." action="Delete account"
        onClose={() => setRemove(false)} onConfirm={() => { setRemove(false); void job('Deleting…', async () => { await deleteAccount(); setEmail(null); setStatus('Account deleted.') }) }} />}
    </>
  )
}
