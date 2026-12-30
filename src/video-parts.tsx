/** Video Studio pieces: undo history, clip pictures, the timeline and the live preview. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { readFile, type FileMeta } from './lib/db'
import { captionCues, outputSize, segmentLength, speedOf, LOOKS, type EditDoc, type Segment } from './lib/video/build'
import { cornerXY, stickerImage, textImage, titleTop } from './lib/video/render'

/** Changes made close together count as one step. */
export function useHistory(doc: EditDoc, restore: (d: EditDoc) => void) {
  const past = useRef<EditDoc[]>([]), future = useRef<EditDoc[]>([]), current = useRef(doc), latest = useRef(doc)
  latest.current = doc
  const [, redraw] = useState(0)
  const commit = useCallback(() => {
    if (latest.current === current.current) return
    past.current = [...past.current.slice(-39), current.current]; future.current = []; current.current = latest.current
    redraw(n => n + 1)
  }, [])
  useEffect(() => { const t = setTimeout(commit, 500); return () => clearTimeout(t) }, [doc, commit])
  const step = (from: typeof past, to: typeof past) => {
    commit()
    const d = from.current.pop()
    if (!d) return
    to.current.push(current.current); current.current = latest.current = d; restore(d); redraw(n => n + 1)
  }
  return {
    reset: (d: EditDoc) => { past.current = []; future.current = []; current.current = latest.current = d },
    undo: () => step(past, future), redo: () => step(future, past),
    canUndo: past.current.length > 0 || doc !== current.current, canRedo: future.current.length > 0 && doc === current.current,
  }
}

export interface Thumb { src: string; width: number; height: number }
const key = (s: Segment) => `${s.fileId}:${s.photo ? 0 : s.start}`

function draw(media: HTMLImageElement | HTMLVideoElement, width: number, height: number): Thumb {
  const canvas = document.createElement('canvas'), k = 128 / Math.max(width, height, 1)
  canvas.width = Math.max(1, Math.round(width * k)); canvas.height = Math.max(1, Math.round(height * k))
  canvas.getContext('2d')!.drawImage(media, 0, 0, canvas.width, canvas.height)
  return { src: canvas.toDataURL('image/jpeg', 0.6), width, height }
}

function capture(blob: Blob, s: Segment) {
  return new Promise<Thumb | undefined>(resolve => {
    const url = URL.createObjectURL(blob)
    const done = (t?: Thumb) => { clearTimeout(timer); URL.revokeObjectURL(url); resolve(t) }
    const timer = setTimeout(() => done(), 8000)
    if (s.photo) {
      const img = new Image()
      img.onload = () => done(draw(img, img.naturalWidth, img.naturalHeight)); img.onerror = () => done(); img.src = url
    } else {
      const v = document.createElement('video')
      v.muted = true; v.preload = 'auto'; v.playsInline = true
      v.onloadeddata = () => { v.currentTime = s.start + 0.05 }
      v.onseeked = () => done(draw(v, v.videoWidth, v.videoHeight)); v.onerror = () => done(); v.src = url
    }
  })
}

/** One small picture per clip. A phone that can't decode a clip simply gets no picture. */
export function useThumbs(segments: Segment[], files: FileMeta[]) {
  const [thumbs, setThumbs] = useState<Record<string, Thumb>>({})
  const tried = useRef(new Set<string>())
  useEffect(() => {
    const t = setTimeout(async () => {
      for (const s of segments) {
        const k = key(s), file = files.find(f => f.id === s.fileId)
        if (!file || tried.current.has(k)) continue
        tried.current.add(k)
        const thumb = await readFile(file).then(b => capture(b, s)).catch(() => undefined)
        if (thumb) setThumbs(all => ({ ...all, [k]: thumb }))
      }
    }, 300)
    return () => clearTimeout(t)
  }, [segments, files])
  return (s: Segment | undefined) => (s ? thumbs[key(s)] : undefined)
}

export function Timeline({ doc, selected, thumb, onSelect }: { doc: EditDoc; selected: number; thumb: ReturnType<typeof useThumbs>; onSelect: (i: number) => void }) {
  return (
    <div className="mt-2 flex gap-1 overflow-x-auto pb-1" role="group" aria-label="Timeline">
      {doc.segments.map((s, i) => <button key={s.id} type="button" aria-label={`Timeline clip ${i + 1}`} aria-pressed={i === selected} onClick={() => onSelect(i)}
        className={`relative h-14 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 bg-slate-800 ${i === selected ? 'border-violet-500' : 'border-transparent'}`}
        style={{ width: Math.round(Math.min(200, Math.max(48, segmentLength(s, doc.speed) * 16))) }}>
        {thumb(s) && <img src={thumb(s)!.src} alt="" className="size-full object-cover" />}
        <span className="absolute right-0 bottom-0 bg-black/70 px-1 text-[10px]">{segmentLength(s, doc.speed).toFixed(1)}s</span>
      </button>)}
    </div>
  )
}

interface Over { src: string; top: number }

/** The clip as it will be framed, with the text and logo on top. */
export function Preview({ doc, seg, src, logo, first, playhead, player, onTime, onEnd, onMove }: {
  doc: EditDoc; seg: Segment; src: string; logo: string; first?: Thumb; playhead: number
  player: React.RefObject<HTMLVideoElement | null>; onTime: (t: number) => void; onEnd: () => void
  onMove: (id: string, x: number, y: number) => void
}) {
  const [W, H] = outputSize(doc.ratio, 360, { duration: 0, width: first?.width || 9, height: first?.height || 16, hasAudio: false })
  const cue = captionCues(doc).filter(c => playhead >= c.start - 0.01 && playhead < c.end).map(c => c.text.trim()).filter(Boolean)
  const title = doc.title.trim(), cues = cue.join('\n')
  const [over, setOver] = useState<Over[]>([])
  useEffect(() => {
    let live = true
    const make = async (text: string, scale: number, top: (h: number) => number): Promise<Over> => {
      const img = await textImage(text, W, H, scale, doc.textStyle)
      const data = await new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(img.blob) })
      return { src: data, top: top(img.height) / H * 100 }
    }
    Promise.all([
      ...(title ? [make(title, 0.075, h => titleTop(doc.titlePos, h, H))] : []),
      ...(cues ? [make(cues, doc.subSize || 0.055, h => H * 0.9 - h)] : []),
    ]).then(o => { if (live) setOver(o) }).catch(() => {})
    return () => { live = false }
  }, [title, cues, W, H, doc.textStyle, doc.titlePos, doc.subSize])
  const box = useRef<HTMLDivElement>(null)
  const showing = doc.stickers.filter(s => s.text.trim() && playhead >= s.start - 0.01 && playhead < s.end)
  const shownKey = JSON.stringify(showing.map(s => [s.id, s.text, s.size]))
  const [images, setImages] = useState<Record<string, { src: string; w: number }>>({})
  useEffect(() => {
    let live = true
    Promise.all(showing.map(async s => {
      const img = await stickerImage(s.text.trim(), W, H, s.size, doc.textStyle)
      const data = await new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(img.blob) })
      return [s.id, { src: data, w: img.width / W * 100 }] as const
    })).then(all => { if (live) setImages(Object.fromEntries(all)) }).catch(() => {})
    return () => { live = false }
  }, [shownKey, W, H, doc.textStyle])
  const drag = (id: string) => (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect(), at = (v: number) => Math.round(Math.min(0.97, Math.max(0.03, v)) * 100) / 100
    onMove(id, at((e.clientX - r.left) / r.width), at((e.clientY - r.top) / r.height))
  }
  const style: React.CSSProperties = { objectFit: doc.fit === 'fill' ? 'cover' : 'contain', objectPosition: `${doc.focusX * 100}% ${doc.focusY * 100}%`, filter: LOOKS[doc.look]?.css, transform: doc.mirror ? 'scaleX(-1)' : undefined }
  const left = cornerXY(doc.logoPos, doc.logoSize * 100, 0, 100, 0)[0]
  const bottom = doc.logoPos.startsWith('b')
  return (
    <div ref={box} className="relative mx-auto overflow-hidden rounded-xl bg-black" style={{ aspectRatio: `${W} / ${H}`, width: `min(100%, ${(50 * W / H).toFixed(1)}dvh)` }}>
      {seg.photo ? <img src={src} alt="Photo clip" className="size-full" style={style} />
        : <video ref={player} src={src} controls playsInline className="size-full" style={style}
          onTimeUpdate={e => onTime(e.currentTarget.currentTime)} onSeeked={e => onTime(e.currentTarget.currentTime)} onEnded={onEnd}
          onLoadedMetadata={e => { e.currentTarget.currentTime = seg.start; e.currentTarget.playbackRate = speedOf(seg, doc.speed) }} />}
      {over.map((o, i) => <img key={i} src={o.src} alt="" data-testid="text-preview" className="pointer-events-none absolute left-0 w-full" style={{ top: `${o.top}%` }} />)}
      {showing.map(s => images[s.id] && <img key={s.id} src={images[s.id].src} alt={`Sticker ${s.text}`} draggable={false}
        className="absolute -translate-x-1/2 -translate-y-1/2 cursor-move touch-none select-none" style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${images[s.id].w}%` }}
        onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(s.id)(e) }} />)}
      {logo && <img src={logo} alt="Your logo" className="pointer-events-none absolute" style={{ width: `${doc.logoSize * 100}%`, left: `${left}%`, ...(bottom ? { bottom: `${4 * W / H}%` } : { top: `${4 * W / H}%` }) }} />}
    </div>
  )
}
