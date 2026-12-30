import { useEffect, useRef, useState } from 'react'
import { maybeSignedIn } from '../lib/cloud'
import { forgetAccess } from '../lib/plan'
import { checkPayment, payStatus, startPayment, type PayStatus } from '../lib/pay'
import { Heading, ErrorNote, when, message } from '../ui'

export default function Pro() {
  const signedIn = maybeSignedIn()
  const [info, setInfo] = useState<PayStatus>()
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState('')
  const [done, setDone] = useState('')
  const [error, setError] = useState('')
  const alive = useRef(true)
  const load = () => payStatus().then(setInfo).catch(e => setError(message(e)))
  useEffect(() => {
    alive.current = true
    if (signedIn) void load()
    return () => { alive.current = false }
  }, [signedIn])

  async function pay(e: React.FormEvent) {
    e.preventDefault(); setError(''); setDone(''); setBusy('Sending the request…')
    try {
      const { checkout } = await startPayment(phone)
      setBusy('Check your phone and enter your M-Pesa PIN…')
      for (let i = 0; i < 10 && alive.current; i++) {
        await new Promise(r => setTimeout(r, 12_000))
        // A single failed check is not a failed payment, so keep asking.
        const r = await checkPayment(checkout).catch(() => undefined)
        if (r?.state === 'paid') { forgetAccess(); setDone('Payment received. You’re on Pro.'); await load(); return }
        if (r?.state === 'failed') throw new Error(`${r.reason || 'The payment didn’t go through.'} You can try again.`)
      }
      setError('We haven’t received a confirmation yet. If M-Pesa took your money, don’t pay again: reopen this page in a few minutes, or contact us.')
    } catch (err) { setError(message(err)) } finally { setBusy('') }
  }

  return (
    <>
      <Heading title="CreatorX Pro" sub="KES 150 for 30 days." />
      <section className="card mb-4 text-sm">
        <ul className="list-disc space-y-1 pl-5">
          <li>Keep up to 100 client approval links</li>
          <li>Receipts and sales export</li>
          <li>Every poster size in one tap</li>
          <li>AI replies to customer messages</li>
          <li>More AI requests each day</li>
          <li>Part of the daily AI allowance held for Pro members</li>
        </ul>
        <p className="mt-3 text-xs text-slate-400">AI still depends on a shared daily allowance. No automatic renewal: you pay only when you choose to.</p>
      </section>
      {info?.mode !== 'live' && <p className="card mb-4 text-sm text-emerald-300">Launch offer: Pro features are free for everyone until payments open.</p>}
      {!signedIn && <p className="card text-sm">To get Pro, <a className="underline" href="#/account">sign in or create a free account</a> first.</p>}
      {signedIn && !info && !error && <p role="status">Loading… the free server can take up to a minute to wake up.</p>}
      {info && info.paidUntil > 0 && <p className="card mb-4 text-sm text-emerald-300">You’re on Pro until {when(info.paidUntil)}.</p>}
      {info && !info.enabled && <p className="card text-sm">M-Pesa payments aren’t switched on yet.</p>}
      {info?.enabled && <form onSubmit={pay} className="card space-y-3 text-sm">
        {info.mode === 'sandbox' && <p className="text-amber-200">Test mode. Only your test account sees this.</p>}
        <label className="block">M-Pesa phone number<input className="field mt-1" type="tel" inputMode="tel" autoComplete="tel" required placeholder="0712 345 678" value={phone} onChange={e => setPhone(e.target.value)} /></label>
        <button className="btn btn-primary w-full" disabled={!!busy}>{`Pay KES ${info.price} with M-Pesa`}</button>
        {busy && <p role="status">{busy}</p>}
      </form>}
      {done && <p role="status" className="mt-3 text-sm text-emerald-300">{done}</p>}
      <ErrorNote text={error} />
      {error && !info && <button type="button" className="btn mt-3 w-full" onClick={() => { setError(''); void load() }}>Try again</button>}
    </>
  )
}
