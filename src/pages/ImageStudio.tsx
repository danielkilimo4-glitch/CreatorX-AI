import { useEffect, useRef, useState } from 'react'
import { addFile, readFile } from '../lib/db'
import { Studio, Output, useProjectData, fileStem, type StudioProps } from '../studio'
import { ErrorNote, message } from '../ui'
import { autoLevels, sharpen } from '../lib/enhance'
import { imageReady, picture } from '../lib/ai'
import { loadBrand, logoBlob } from '../lib/brand'
import { zipSync } from 'fflate'
import { download } from '../lib/zip'
import ProGate from '../ProGate'

const SIZES = { Original: [0, 0], 'Square post 1:1': [1080, 1080], 'Portrait 4:5': [1080, 1350], 'Story or poster 9:16': [1080, 1920], 'YouTube thumbnail': [1280, 720] } as const
interface Design { imageId: string; size: keyof typeof SIZES; fit: 'fill' | 'fit'; x: number; y: number; rotate: number; brightness: number; contrast: number; saturate: number; gray: boolean; sharp?: boolean; warm?: number; bg: string; headline: string; subline: string; color: string; textSize: number; textY: number; footer?: string; logo?: boolean }
const start = (): Design => ({ imageId: '', size: 'Square post 1:1', fit: 'fill', x: 0.5, y: 0.5, rotate: 0, brightness: 100, contrast: 100, saturate: 100, gray: false, bg: '#4c1d95', headline: '', subline: '', color: '#ffffff', textSize: 8, textY: 0.5 })

function lines(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = []
  let current = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word
    if (current && ctx.measureText(next).width > width) { out.push(current); current = word } else current = next
  }
  return current ? [...out, current] : out
}

function draw(canvas: HTMLCanvasElement, d: Design, img?: ImageBitmap, logo?: ImageBitmap) {
  const turned = d.rotate % 180 !== 0
  const iw = img ? (turned ? img.height : img.width) : 0, ih = img ? (turned ? img.width : img.height) : 0
  let [W, H] = SIZES[d.size] as readonly number[]
  if (!W) { const k = img ? Math.min(1, 2400 / Math.max(iw, ih)) : 1; [W, H] = img ? [Math.round(iw * k), Math.round(ih * k)] : [1080, 1080] }
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = d.bg; ctx.fillRect(0, 0, W, H)
  if (img) {
    const scale = (d.fit === 'fill' ? Math.max : Math.min)(W / iw, H / ih)
    ctx.save()
    ctx.filter = `brightness(${d.brightness}%) contrast(${d.contrast}%) saturate(${d.saturate}%) grayscale(${d.gray ? 1 : 0}) sepia(${d.warm ?? 0}%)`
    ctx.translate((W - iw * scale) * d.x + iw * scale / 2, (H - ih * scale) * d.y + ih * scale / 2)
    ctx.rotate(d.rotate * Math.PI / 180)
    ctx.drawImage(img, -img.width * scale / 2, -img.height * scale / 2, img.width * scale, img.height * scale)
    ctx.restore()
    if (d.sharp) {
      const pixels = ctx.getImageData(0, 0, W, H)
      pixels.data.set(sharpen(pixels.data, W, H))
      ctx.putImageData(pixels, 0, 0)
    }
  }
  const size = Math.min(W, H) * d.textSize / 100
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = d.color
  ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = size * 0.3
  const rows = ([[d.headline, size, 800], [d.subline, size * 0.55, 500]] as const).flatMap(([text, s, weight]) => {
    const font = `${weight} ${s}px system-ui, Roboto, sans-serif`
    ctx.font = font
    return lines(ctx, text, W * 0.88).map(t => ({ t, font, h: s * 1.25 }))
  })
  const total = rows.reduce((a, r) => a + r.h, 0)
  let y = (H - total) * d.textY
  for (const r of rows) { ctx.font = r.font; ctx.fillText(r.t, W / 2, y + r.h / 2, W * 0.94); y += r.h }
  if (d.footer) { const s = Math.min(W, H) * 0.035; ctx.font = `700 ${s}px system-ui, Roboto, sans-serif`; ctx.fillText(d.footer, W / 2, H - s * 1.6, W * 0.92) }
  if (d.logo && logo) {
    const w = W * 0.2, h = w * logo.height / logo.width, m = W * 0.05
    ctx.shadowBlur = 0; ctx.drawImage(logo, W - w - m, m, w, h)
  }
}

function Editor({ project, files, refresh }: StudioProps) {
  const [d, setD, saveError] = useProjectData<Design>(project, 'image', start)
  const [img, setImg] = useState<ImageBitmap>()
  const [out, setOut] = useState<{ blob: Blob; name: string }>()
  const [format, setFormat] = useState('png')
  const [error, setError] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const [logo, setLogo] = useState<ImageBitmap>()
  const [brand] = useState(loadBrand)
  useEffect(() => { if (brand.logo) logoBlob(brand.logo).then(createImageBitmap).then(setLogo).catch(() => {}) }, [brand])
  const images = files.filter(f => f.mime.startsWith('image/'))
  const file = images.find(f => f.id === d.imageId)

  useEffect(() => {
    if (!file) { setImg(undefined); return }
    let live = true
    readFile(file).then(b => createImageBitmap(b)).then(i => live && setImg(i)).catch(() => live && setError('This image couldn’t be opened.'))
    return () => { live = false }
  }, [file?.id])
  useEffect(() => { if (canvas.current) draw(canvas.current, d, img, logo); setOut(undefined) }, [d, img, logo])
  const set = (p: Partial<Design>) => setD(v => ({ ...v, ...p }))
  const [prompt, setPrompt] = useState('')
  const [making, setMaking] = useState(false)
  const [canMake, setCanMake] = useState<boolean>()
  useEffect(() => { let live = true; imageReady().then(v => live && setCanMake(v)); return () => { live = false } }, [])
  const auto = () => {
    if (!img) return
    const small = document.createElement('canvas'), k = Math.min(1, 200 / Math.max(img.width, img.height))
    small.width = Math.max(1, Math.round(img.width * k)); small.height = Math.max(1, Math.round(img.height * k))
    const ctx = small.getContext('2d')!
    ctx.drawImage(img, 0, 0, small.width, small.height)
    set({ ...autoLevels(ctx.getImageData(0, 0, small.width, small.height).data), saturate: 110, sharp: true })
  }
  async function allSizes() {
    try {
      setError('')
      const files: Record<string, Uint8Array> = {}
      for (const size of Object.keys(SIZES).filter(s => s !== 'Original') as Design['size'][]) {
        const c = document.createElement('canvas')
        draw(c, { ...d, size }, img, logo)
        const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png'))
        if (!b) throw new Error('This phone couldn’t make one of the sizes.')
        files[`${fileStem(size.replace(':', 'x'))}.png`] = new Uint8Array(await b.arrayBuffer())
      }
      download(new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), `${fileStem(d.headline || project.name)}-all-sizes.zip`)
    } catch (e) { setError(message(e)) }
  }
  const look = (p: Partial<Design>) => set({ brightness: 100, contrast: 100, saturate: 100, warm: 0, gray: false, sharp: false, ...p })
  async function generate() {
    setMaking(true); setError('')
    try {
      const blob = await picture(prompt.trim())
      const meta = await addFile(project.id, new File([blob], `${fileStem(prompt.slice(0, 40))}.jpg`, { type: 'image/jpeg' }))
      await refresh(); set({ imageId: meta.id })
    } catch (e) { setError(message(e)) } finally { setMaking(false) }
  }
  const slider = (label: string, k: 'x' | 'y' | 'brightness' | 'contrast' | 'saturate' | 'textSize' | 'textY', min: number, max: number, step: number) =>
    <label>{label}<input type="range" className="w-full accent-violet-500" min={min} max={max} step={step} value={d[k]} onChange={e => set({ [k]: Number(e.target.value) })} /></label>

  return (
    <div className="space-y-4">
      <canvas ref={canvas} aria-label="Image preview" className="mx-auto max-h-[55dvh] max-w-full rounded-xl" />
      <section className="card space-y-2 text-sm">
        <h2 className="text-base font-semibold">Generate with AI</h2>
        <textarea className="field" rows={2} maxLength={1000} aria-label="Describe the picture" placeholder="e.g. fresh mandazi on a wooden table, warm morning light" value={prompt} onChange={e => setPrompt(e.target.value)} />
        <button type="button" className="btn btn-primary w-full" disabled={!canMake || making || !prompt.trim()} onClick={generate}>{making ? 'Painting…' : 'Generate picture'}</button>
        <p className="text-xs text-slate-500">{canMake === undefined ? 'Checking the AI server…' : canMake ? 'Your description is sent to the AI provider. Check the result before you use it.' : 'Not switched on yet: the site owner needs to add a free image AI key.'}</p>
      </section>
      <section className="card grid grid-cols-2 gap-3 text-sm">
        <h2 className="col-span-2 text-base font-semibold">Enhance</h2>
        <button type="button" className="btn btn-primary" disabled={!img} onClick={auto}>Auto enhance</button>
        <button type="button" className="btn" onClick={() => look({})}>Reset</button>
        <button type="button" className="btn" disabled={!img} onClick={() => look({ saturate: 135, contrast: 110 })}>Vivid</button>
        <button type="button" className="btn" disabled={!img} onClick={() => look({ warm: 30, saturate: 115 })}>Warm</button>
        <button type="button" className="btn" disabled={!img} onClick={() => look({ brightness: 110, contrast: 90, saturate: 90 })}>Soft</button>
        <button type="button" className="btn" disabled={!img} aria-pressed={!!d.sharp} onClick={() => set({ sharp: !d.sharp })}>{d.sharp ? 'Sharpen: on' : 'Sharpen: off'}</button>
      </section>
      <section className="card grid grid-cols-2 gap-3 text-sm">
        <label className="btn btn-primary col-span-2">Upload image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" aria-label="Upload image" onChange={async e => {
          const f = e.target.files?.[0]; e.target.value = ''
          if (!f) return
          try { setError(''); const m = await addFile(project.id, f); await refresh(); set({ imageId: m.id }) } catch (err) { setError(message(err)) }
        }} /></label>
        <label className="col-span-2">Image<select className="field mt-1" value={d.imageId} onChange={e => set({ imageId: e.target.value })}><option value="">No image (plain colour)</option>{images.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
        <label>Size<select className="field mt-1" aria-label="Size" value={d.size} onChange={e => set({ size: e.target.value as Design['size'] })}>{Object.keys(SIZES).map(s => <option key={s}>{s}</option>)}</select></label>
        <label>Fit<select className="field mt-1" value={d.fit} onChange={e => set({ fit: e.target.value as Design['fit'] })}><option value="fill">Crop to fill</option><option value="fit">Show all</option></select></label>
        {slider('Position left ↔ right', 'x', 0, 1, 0.01)}{slider('Position up ↔ down', 'y', 0, 1, 0.01)}
        {slider('Brightness', 'brightness', 40, 160, 5)}{slider('Contrast', 'contrast', 40, 160, 5)}{slider('Colour strength', 'saturate', 0, 200, 5)}
        <label>Background<input type="color" className="field mt-1" value={d.bg} onChange={e => set({ bg: e.target.value })} /></label>
        <button type="button" className="btn" onClick={() => set({ rotate: (d.rotate + 90) % 360 })}>Rotate</button>
        <button type="button" className="btn" aria-pressed={d.gray} onClick={() => set({ gray: !d.gray })}>{d.gray ? 'Colour' : 'Black and white'}</button>
      </section>
      <section className="card grid grid-cols-2 gap-3 text-sm">
        <label className="col-span-2">Headline<input className="field mt-1" maxLength={120} value={d.headline} onChange={e => set({ headline: e.target.value })} /></label>
        <label className="col-span-2">Smaller text<input className="field mt-1" maxLength={200} value={d.subline} onChange={e => set({ subline: e.target.value })} /></label>
        {slider('Text size', 'textSize', 3, 16, 0.5)}{slider('Text height', 'textY', 0.02, 0.98, 0.02)}
        <label>Text colour<input type="color" className="field mt-1" value={d.color} onChange={e => set({ color: e.target.value })} /></label>
        <label className="col-span-2">Bottom line<input className="field mt-1" maxLength={80} placeholder="Business name and phone" value={d.footer ?? ''} onChange={e => set({ footer: e.target.value })} /></label>
        {brand.logo ? <label className="col-span-2 flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-violet-500" checked={!!d.logo} onChange={e => set({ logo: e.target.checked })} />Show my brand logo</label>
          : <a className="btn col-span-2" href="#/brand">Set up your brand logo</a>}
      </section>
      <section className="card">
        <div className="flex gap-2">
          <select className="field" aria-label="Format" value={format} onChange={e => { setFormat(e.target.value); setOut(undefined) }}><option value="png">PNG</option><option value="jpeg">JPEG</option><option value="webp">WebP</option></select>
          <button type="button" className="btn btn-primary shrink-0" onClick={() => canvas.current!.toBlob(blob => {
            if (!blob || blob.type !== `image/${format}`) return setError(`This browser can’t export ${format.toUpperCase()}.`)
            setError(''); setOut({ blob, name: `${fileStem(d.headline || project.name)}.${format === 'jpeg' ? 'jpg' : format}` })
          }, `image/${format}`, 0.92)}>Create image</button>
        </div>
        <ErrorNote text={error || saveError} />
        {out && <Output {...out} project={project} refresh={refresh} />}
        <div className="mt-3"><ProGate name="All sizes in one tap"><button type="button" className="btn w-full" onClick={() => void allSizes()}>Download every size (ZIP)</button></ProGate></div>
        <p className="mt-2 text-xs text-slate-500">Background removal isn’t available yet.</p>
      </section>
    </div>
  )
}
export default () => <Studio title="Image Studio" sub="Create, edit and enhance pictures." type="image">{p => <Editor {...p} />}</Studio>
