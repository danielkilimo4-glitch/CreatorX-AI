import { useEffect, useRef, useState } from 'react'
import qrcode from 'qrcode-generator'
import { waLink, waNumber } from '../lib/sales'
import { loadBrand } from '../lib/brand'
import { download } from '../lib/zip'
import { Heading } from '../ui'

function drawQr(canvas: HTMLCanvasElement, text: string, label: string) {
  const qr = qrcode(0, 'M')
  qr.addData(text, 'Byte'); qr.make()
  const n = qr.getModuleCount(), cell = Math.floor(900 / (n + 8)), size = cell * (n + 8)
  canvas.width = size; canvas.height = size + (label ? 90 : 0)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#000'
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) ctx.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell)
  if (label) { ctx.font = '700 44px system-ui, Roboto, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, size / 2, size + 40, size - 40) }
}

export default function Tools() {
  const [phone, setPhone] = useState(() => loadBrand().phone)
  const [hello, setHello] = useState('Hello, I would like to order.')
  const [text, setText] = useState('')
  const [label, setLabel] = useState('Scan to order')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const link = waNumber(phone) ? waLink(phone, hello.trim()) : ''
  const content = text.trim() || link
  useEffect(() => {
    if (!content || !canvas.current) return
    try { drawQr(canvas.current, content, label.trim()); setError('') } catch { setError('That is too long for a QR code. Shorten it.') }
  }, [content, label])
  return (
    <>
      <Heading title="QR & WhatsApp Links" sub="Let customers reach you with one tap or one scan." />
      <section className="card mb-4 space-y-3 text-sm">
        <h2 className="text-base font-semibold">WhatsApp order link</h2>
        <label className="block">Your WhatsApp number<input type="tel" className="field mt-1" placeholder="0712 345 678" value={phone} onChange={e => setPhone(e.target.value)} /></label>
        <label className="block">Message the customer starts with<input className="field mt-1" maxLength={200} value={hello} onChange={e => setHello(e.target.value)} /></label>
        {link ? <>
          <input readOnly aria-label="WhatsApp link" className="field" value={link} onFocus={e => e.target.select()} />
          <button type="button" className="btn w-full" onClick={() => navigator.clipboard.writeText(link).then(() => setNote('Link copied.'), () => setNote('Hold the link above to copy it.'))}>Copy link</button>
          {note && <p role="status" className="text-emerald-300">{note}</p>}
        </> : <p className="text-slate-400">Enter your number to get your link.</p>}
      </section>
      <section className="card space-y-3 text-sm">
        <h2 className="text-base font-semibold">QR code</h2>
        <label className="block">Website or words (leave empty to use your WhatsApp link)<input className="field mt-1" maxLength={500} value={text} onChange={e => setText(e.target.value)} /></label>
        <label className="block">Words under the code<input className="field mt-1" maxLength={40} value={label} onChange={e => setLabel(e.target.value)} /></label>
        {content && !error && <>
          <canvas ref={canvas} aria-label="QR code" className="mx-auto max-w-64 rounded-xl" />
          <button type="button" className="btn btn-primary w-full" onClick={() => canvas.current!.toBlob(b => b && download(b, 'qr-code.png'))}>Download QR code</button>
        </>}
        {error && <><p role="alert" className="text-rose-300">{error}</p><canvas ref={canvas} hidden /></>}
      </section>
    </>
  )
}
