import { useState } from 'react'
import { money, today, totals, type Invoice } from '../lib/business'
import { makePdf } from '../lib/pdf'
import { loadSettings } from '../lib/settings'
import { loadBrand } from '../lib/brand'
import { Studio, Output, useProjectData, fileStem, type StudioProps } from '../studio'
import { ErrorNote, message } from '../ui'
import { Tasks, Notes } from './Tasks'

function Editor({ project, refresh }: StudioProps) {
  const [inv, setInv, saveError] = useProjectData<Invoice>(project, 'invoice', () => ({ kind: 'Invoice', number: '001', date: today(), from: loadBrand().name || loadSettings().business, client: '', items: [{ description: '', qty: 1, price: 0 }], vat: 0, notes: '' }))
  const [out, setOut] = useState<{ blob: Blob; name: string; title: string; summary: string }>()
  const [error, setError] = useState('')
  const set = (p: Partial<Invoice>) => { setInv(v => ({ ...v, ...p })); setOut(undefined); setError('') }
  const item = (i: number, p: Partial<Invoice['items'][number]>) => set({ items: inv.items.map((x, n) => n === i ? { ...x, ...p } : x) })
  const sum = totals(inv.items, inv.vat)

  async function create() {
    if (!inv.from.trim() || !inv.client.trim()) return setError('Enter your business name and the client.')
    if (inv.items.some(i => !i.description.trim() || i.qty <= 0)) return setError('Every item needs a description and a quantity.')
    try {
      const brand = loadBrand()
      const blob = await makePdf([
        ...(brand.logo ? [{ text: '', image: brand.logo, gap: 12 }] : []),
        { color: brand.name || brand.logo ? brand.color : undefined, text: inv.kind.toUpperCase(), bold: true, size: 24, right: `No. ${inv.number}`, gap: 8 },
        { text: inv.from, bold: true, size: 13, right: inv.date, gap: 16 },
        { text: inv.kind === 'Invoice' ? 'Bill to' : 'Prepared for', bold: true }, { text: inv.client, gap: 20 },
        ...inv.items.map(i => ({ text: `${i.description}  (${i.qty} × ${money(i.price)})`, right: money(totals([i], 0).total), gap: 6 })),
        { text: 'Subtotal', right: money(sum.subtotal) },
        ...(inv.vat ? [{ text: `VAT ${inv.vat}%`, right: money(sum.tax) }] : []),
        { text: 'TOTAL', bold: true, size: 14, right: money(sum.total), gap: 20 },
        { text: inv.notes },
        ...(brand.phone ? [{ text: brand.phone }] : []),
      ])
      setOut({ blob, name: `${inv.kind}-${fileStem(inv.number)}.pdf`, title: `${inv.kind} ${inv.number} from ${inv.from}`,
        summary: [`For ${inv.client} · ${inv.date}`, ...inv.items.map(i => `${i.description} (${i.qty} × ${money(i.price)})`), ...(inv.vat ? [`VAT ${inv.vat}%: ${money(sum.tax)}`] : []), `TOTAL: ${money(sum.total)}`, inv.notes].filter(Boolean).join('\n') })
    } catch (e) { setError(message(e)) }
  }
  return (
    <div className="space-y-4 text-sm">
      <section className="card grid grid-cols-2 gap-3">
        <label>Type<select className="field mt-1" value={inv.kind} onChange={e => set({ kind: e.target.value as Invoice['kind'] })}><option>Invoice</option><option>Quotation</option></select></label>
        <label>Number<input className="field mt-1" value={inv.number} onChange={e => set({ number: e.target.value })} /></label>
        <label className="col-span-2">Date<input type="date" className="field mt-1" value={inv.date} onChange={e => set({ date: e.target.value })} /></label>
        <label className="col-span-2">Your business<input className="field mt-1" value={inv.from} onChange={e => set({ from: e.target.value })} /></label>
        <label className="col-span-2">Client<input className="field mt-1" value={inv.client} onChange={e => set({ client: e.target.value })} /></label>
      </section>
      <section className="card space-y-3">
        {inv.items.map((it, i) => <div key={i} className="grid grid-cols-3 items-end gap-2 border-b border-white/5 pb-3">
          <label className="col-span-3">Item<input className="field" aria-label={`Item ${i + 1} description`} value={it.description} onChange={e => item(i, { description: e.target.value })} /></label>
          {(['qty', 'price'] as const).map(k => <label key={k}>{k === 'qty' ? 'Quantity' : 'Price (KES)'}<input type="number" min="0" inputMode="decimal" className="field" aria-label={`Item ${i + 1} ${k}`} value={it[k] || ''} onChange={e => item(i, { [k]: Math.max(0, Number(e.target.value) || 0) })} /></label>)}
          <button type="button" className="btn btn-danger" disabled={inv.items.length === 1} onClick={() => set({ items: inv.items.filter((_, n) => n !== i) })}>Remove</button>
        </div>)}
        <button type="button" className="btn w-full" onClick={() => set({ items: [...inv.items, { description: '', qty: 1, price: 0 }] })}>Add item</button>
        <label className="block">VAT %<input type="number" min="0" max="100" className="field mt-1" value={inv.vat || ''} placeholder="0" onChange={e => set({ vat: Math.min(100, Math.max(0, Number(e.target.value) || 0)) })} /></label>
        <label className="block">Notes and payment details<textarea className="field mt-1" rows={3} value={inv.notes} onChange={e => set({ notes: e.target.value })} /></label>
        <p className="text-lg font-semibold">Total {money(sum.total)}</p>
        <button type="button" className="btn btn-primary w-full" onClick={create}>Create PDF</button>
        <ErrorNote text={error || saveError} />
        {out && <Output {...out} project={project} refresh={refresh} />}
        <p className="text-xs text-slate-500">These are not KRA eTIMS tax invoices.</p>
      </section>
    </div>
  )
}
const TABS = ['Invoices', 'Tasks', 'Meeting notes'] as const
function Tabs(p: StudioProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Invoices')
  return (
    <>
      <div className="mb-4 grid grid-cols-3 gap-2">{TABS.map(t => <button key={t} type="button" aria-pressed={tab === t} className={`btn !px-2 ${tab === t ? 'btn-primary' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'Invoices' ? <Editor {...p} /> : tab === 'Tasks' ? <Tasks {...p} /> : <Notes {...p} />}
    </>
  )
}
export default () => <Studio title="Documents" sub="Invoices, quotations, tasks and meeting notes." type="general">{p => <Tabs {...p} />}</Studio>
