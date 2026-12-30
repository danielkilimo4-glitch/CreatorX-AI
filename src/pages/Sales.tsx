import { useEffect, useState } from 'react'
import { listProjects, saveData } from '../lib/db'
import { money, today } from '../lib/business'
import { reminder, salesCsv, salesFrom, summary, waLink, waNumber, type Payment, type Sale } from '../lib/sales'
import { makePdf } from '../lib/pdf'
import { loadBrand } from '../lib/brand'
import { download } from '../lib/zip'
import { Heading, ErrorNote, message } from '../ui'
import ProGate from '../ProGate'

async function receipt(s: Sale) {
  const brand = loadBrand()
  return makePdf([
    ...(brand.logo ? [{ text: '', image: brand.logo, gap: 12 }] : []),
    { text: 'RECEIPT', bold: true, size: 24, right: `For invoice ${s.invoice.number}`, gap: 8 },
    { text: s.invoice.from, bold: true, size: 13, right: s.payment.at ?? '', gap: 16 },
    { text: 'Received from', bold: true }, { text: s.invoice.client, gap: 20 },
    ...s.invoice.items.map(i => ({ text: `${i.description}  (${i.qty} × ${money(i.price)})`, gap: 6 })),
    { text: 'AMOUNT PAID', bold: true, size: 14, right: money(s.total), gap: 20 },
    { text: brand.phone },
  ])
}

export default function Sales() {
  const [sales, setSales] = useState<Sale[]>()
  const [error, setError] = useState('')
  const [only, setOnly] = useState<'all' | 'unpaid'>('all')
  const load = () => listProjects().then(p => setSales(salesFrom(p))).catch(e => setError(message(e)))
  useEffect(() => { void load() }, [])
  const save = (s: Sale, p: Payment) => {
    setSales(all => all?.map(x => x.project.id === s.project.id ? { ...x, payment: p } : x))
    saveData(s.project.id, 'payment', p).catch(e => setError(message(e)))
  }
  const sum = summary(sales ?? [], today().slice(0, 7))
  return (
    <>
      <Heading title="Sales" sub="Who has paid you, and who still owes." />
      <ErrorNote text={error} />
      {sales?.length === 0 && <div className="card space-y-2 text-sm"><p>No invoices yet. Make one with a client name and a price, and it shows here.</p><a className="btn btn-primary w-full" href="#/documents">Make an invoice</a></div>}
      {!!sales?.length && <>
        <div className="mb-4 grid grid-cols-2 gap-3">
          <div className="card"><p className="text-xs text-slate-400">Still owed</p><p data-testid="owed" className="text-lg font-bold text-amber-200">{money(sum.owed)}</p></div>
          <div className="card"><p className="text-xs text-slate-400">Paid this month</p><p data-testid="paid" className="text-lg font-bold text-emerald-300">{money(sum.paidThisMonth)}</p></div>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2">{(['all', 'unpaid'] as const).map(k => <button key={k} type="button" aria-pressed={only === k} className={`btn ${only === k ? 'btn-primary' : ''}`} onClick={() => setOnly(k)}>{k === 'all' ? 'All invoices' : 'Unpaid only'}</button>)}</div>
        <div className="space-y-3">{sales.filter(s => only === 'all' || !s.payment.paid).map(s => <article key={s.project.id} className="card space-y-2 text-sm">
          <div className="flex justify-between gap-3"><h2 data-no-translate className="font-semibold break-words">{s.invoice.client}</h2><b className="shrink-0">{money(s.total)}</b></div>
          <p className={s.payment.paid ? 'text-emerald-300' : 'text-amber-200'}>{s.payment.paid ? 'Paid' : 'Unpaid'}<span data-no-translate className="text-slate-500">{` · No. ${s.invoice.number} · ${s.invoice.date}`}</span></p>
          <button type="button" className="btn w-full" onClick={() => save(s, { ...s.payment, paid: !s.payment.paid, at: s.payment.paid ? undefined : today() })}>{s.payment.paid ? 'Mark as unpaid' : 'Mark as paid'}</button>
          {!s.payment.paid && <>
            <label className="block">Client’s WhatsApp number<input type="tel" className="field mt-1" placeholder="0712 345 678" value={s.payment.phone ?? ''} onChange={e => save(s, { ...s.payment, phone: e.target.value })} /></label>
            {waNumber(s.payment.phone ?? '') && <a className="btn w-full" target="_blank" rel="noreferrer" href={waLink(s.payment.phone!, reminder(s))}>Send reminder on WhatsApp</a>}
          </>}
          {s.payment.paid && <ProGate name="Receipts"><button type="button" className="btn w-full" onClick={() => receipt(s).then(b => download(b, `Receipt-${s.invoice.number.replace(/\W/g, '-')}.pdf`)).catch(e => setError(message(e)))}>Download receipt</button></ProGate>}
        </article>)}</div>
        <div className="mt-4"><ProGate name="Sales export"><button type="button" className="btn w-full" onClick={() => download(new Blob([salesCsv(sales)], { type: 'text/csv' }), 'sales.csv')}>Export to Excel (CSV)</button></ProGate></div>
      </>}
    </>
  )
}
