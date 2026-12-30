import { useState } from 'react'
import { loadBrand, readLogo, saveBrand, type Brand } from '../lib/brand'
import { CAPTIONS, POSTERS, VIDEOS, makeCaption, makePoster, makeVideo } from '../lib/templates'
import { Heading, ErrorNote, message } from '../ui'

export function BrandKit() {
  const [brand, setBrand] = useState(loadBrand)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const set = (p: Partial<Brand>) => { setBrand(b => ({ ...b, ...p })); setStatus('') }
  return (
    <>
      <Heading title="Brand Kit" sub="Save your logo and colours once. Templates and invoices use them." />
      <form className="card space-y-3 text-sm" onSubmit={e => {
        e.preventDefault()
        if (saveBrand(brand)) { setStatus('Brand saved.'); setError('') } else setError('This phone’s storage is full or blocked, so the brand wasn’t saved.')
      }}>
        {([['name', 'Business name', 60], ['tagline', 'Tagline', 80], ['phone', 'Phone or M-Pesa till to show', 30]] as const).map(([k, label, max]) =>
          <label key={k} className="block">{label}<input className="field mt-1" maxLength={max} value={brand[k]} onChange={e => set({ [k]: e.target.value })} /></label>)}
        <div className="grid grid-cols-2 gap-3">
          <label>Brand colour<input type="color" className="field mt-1" value={brand.color} onChange={e => set({ color: e.target.value })} /></label>
          <label>Text colour<input type="color" className="field mt-1" value={brand.text} onChange={e => set({ text: e.target.value })} /></label>
        </div>
        {brand.logo && <img src={brand.logo} alt="Saved logo" className="mx-auto max-h-28 rounded-xl bg-white/10 p-2" />}
        <label className="btn w-full">{brand.logo ? 'Change logo' : 'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Upload brand logo" onChange={async e => {
          const f = e.target.files?.[0]; e.target.value = ''
          if (f) try { set({ logo: await readLogo(f) }); setError('') } catch (err) { setError(message(err)) }
        }} /></label>
        {brand.logo && <button type="button" className="btn btn-danger w-full" onClick={() => set({ logo: '' })}>Remove logo</button>}
        <div className="rounded-xl p-4 text-center" style={{ background: brand.color, color: brand.text }} aria-label="Brand preview">
          <p className="text-xl font-extrabold">{brand.name || 'Your business'}</p><p>{brand.tagline || 'Your tagline'}</p>
        </div>
        <button className="btn btn-primary w-full">Save brand</button>
        {status && <p role="status" className="text-emerald-300">{status}</p>}
        <ErrorNote text={error} />
        <a className="btn w-full" href="#/templates">Use it in a template</a>
        <p className="text-xs text-slate-500">Your brand is saved on this device only.</p>
      </form>
    </>
  )
}

export default function Templates() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const brand = loadBrand()
  const use = (make: () => Promise<string>) => async () => {
    setBusy(true); setError('')
    try { location.hash = (await make()).slice(1) } catch (e) { setError(message(e)); setBusy(false) }
  }
  const tile = 'card flex min-h-28 cursor-pointer flex-col justify-end text-left transition hover:border-violet-500/50 disabled:opacity-50'
  return (
    <>
      <Heading title="Templates" sub="Pick one, then add your own photo, video and details." />
      <a href="#/brand" className="btn mb-4 w-full">{brand.name || brand.logo ? `Using brand: ${brand.name || 'your logo'} (edit)` : 'Set up your brand first (optional)'}</a>
      <ErrorNote text={error} />
      <h2 className="mb-2 font-semibold">Posters</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{POSTERS.map(t => <button key={t.id} disabled={busy} className={tile} aria-label={`Poster template: ${t.name}`} onClick={use(() => makePoster(t, brand))}
        style={{ background: `linear-gradient(135deg, ${brand.name || brand.logo ? brand.color : t.bg}, #0f1428)` }}><span className="text-lg leading-tight font-extrabold">{t.headline}</span><span className="text-xs text-slate-200">{t.name}</span></button>)}</div>
      <h2 className="mt-6 mb-2 font-semibold">Videos</h2>
      <div className="grid gap-3 sm:grid-cols-2">{VIDEOS.map(t => <button key={t.id} disabled={busy} className={tile} aria-label={`Video template: ${t.name}`} onClick={use(() => makeVideo(t, brand))}>
        <span className="font-semibold">{t.name}</span><span className="text-sm text-slate-400">{t.hint}</span></button>)}</div>
      <h2 className="mt-6 mb-2 font-semibold">Words</h2>
      <div className="grid gap-3 sm:grid-cols-2">{CAPTIONS.map(t => <button key={t.name} disabled={busy} className={tile} aria-label={`Writing template: ${t.name}`} onClick={use(() => makeCaption(t, brand))}>
        <span className="font-semibold">{t.name}</span><span className="text-sm text-slate-400">{t.kind}</span></button>)}</div>
    </>
  )
}
