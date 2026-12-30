import { listFiles, readFile, type FileMeta } from '../db'
import { loadBrand } from '../brand'
import type { Engine } from './engine'
import { captionCues, concatArgs, musicArgs, voiceArgs, offsetOf, outputSize, parseInfo, segmentArgs, segmentLength, type EditDoc, type TextStyle, type Info, type Overlay } from './build'

/** Draws text to a transparent PNG, so any device font and language works. The preview uses it too. */
export async function textImage(text: string, W: number, H: number, scale: number, style: TextStyle = 'box') {
  const size = Math.round(Math.min(W, H) * scale), pad = Math.round(size * 0.35), line = Math.round(size * 1.25)
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!
  const font = `700 ${size}px system-ui, Roboto, sans-serif`
  ctx.font = font
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let current = ''
    for (const word of paragraph.split(/\s+/)) {
      const next = current ? `${current} ${word}` : word
      if (current && ctx.measureText(next).width > W * 0.86) { lines.push(current); current = word } else current = next
    }
    lines.push(current)
  }
  canvas.width = W
  canvas.height = Math.min(H, lines.length * line + pad * 2)
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  lines.forEach((l, i) => {
    const y = pad + line * i + line / 2, width = Math.min(ctx.measureText(l).width, W * 0.92)
    if (style === 'box' || style === 'brand') {
      ctx.fillStyle = style === 'box' ? 'rgba(0,0,0,.6)' : loadBrand().color; ctx.fillRect((W - width) / 2 - pad, y - line / 2, width + pad * 2, line)
    } else { ctx.strokeStyle = '#000'; ctx.lineWidth = size * 0.18; ctx.lineJoin = 'round'; ctx.strokeText(l, W / 2, y, W * 0.92) }
    ctx.fillStyle = style === 'yellow' ? '#fde047' : '#fff'; ctx.fillText(l, W / 2, y, W * 0.92)
  })
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/png'))
  if (!blob) throw new Error('Couldn’t draw the text overlay.')
  return { blob, height: canvas.height }
}

/** Photos are redrawn upright and no larger than the video needs, to save memory. */
export async function photoImage(blob: Blob, max = 2160) {
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' })
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, Math.round(bitmap.width * k)); canvas.height = Math.max(2, Math.round(bitmap.height * k))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close()
  const out = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.92))
  if (!out) throw new Error('Couldn’t read this photo.')
  return { blob: out, width: canvas.width, height: canvas.height }
}

/** The logo at the size it appears on a video W pixels wide. */
export async function logoImage(blob: Blob, W: number, size: number) {
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(2, Math.round(W * size)); canvas.height = Math.max(2, Math.round(canvas.width * bitmap.height / bitmap.width))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close()
  const out = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/png'))
  if (!out) throw new Error('Couldn’t read the logo.')
  return { blob: out, width: canvas.width, height: canvas.height }
}

const EMOJI_ONLY = /^[\p{Extended_Pictographic}\p{Emoji_Component}\s]+$/u
/** A sticker drawn just big enough for its words. Emoji get no box behind them. */
export async function stickerImage(text: string, W: number, H: number, scale: number, style: TextStyle) {
  const size = Math.round(Math.min(W, H) * scale), pad = Math.round(size * 0.3)
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!
  const font = `700 ${size}px system-ui, Roboto, sans-serif, "Noto Color Emoji"`
  ctx.font = font
  canvas.width = Math.min(W, Math.ceil(ctx.measureText(text).width) + pad * 2); canvas.height = Math.ceil(size * 1.3) + pad * 2
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const x = canvas.width / 2, y = canvas.height / 2, max = canvas.width - pad * 2
  if (!EMOJI_ONLY.test(text)) {
    if (style === 'box' || style === 'brand') { ctx.fillStyle = style === 'box' ? 'rgba(0,0,0,.6)' : loadBrand().color; ctx.fillRect(0, pad / 2, canvas.width, canvas.height - pad) }
    else { ctx.strokeStyle = '#000'; ctx.lineWidth = size * 0.18; ctx.lineJoin = 'round'; ctx.strokeText(text, x, y, max) }
  }
  ctx.fillStyle = style === 'yellow' ? '#fde047' : '#fff'; ctx.fillText(text, x, y, max)
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/png'))
  if (!blob) throw new Error('Couldn’t draw a sticker.')
  return { blob, width: canvas.width, height: canvas.height }
}

export const titleTop = (pos: EditDoc['titlePos'], h: number, H: number) => (pos === 'top' ? H * 0.08 : pos === 'middle' ? (H - h) / 2 : H * 0.74 - h)
export const cornerXY = (pos: EditDoc['logoPos'], w: number, h: number, W: number, H: number) => {
  const m = Math.round(W * 0.04)
  return [pos.endsWith('l') ? m : W - w - m, pos.startsWith('t') ? m : H - h - m]
}

export async function load(engine: Engine, file: FileMeta, name: string): Promise<Info> {
  await engine.write(name, await readFile(file))
  const info = parseInfo((await engine.exec(['-hide_banner', '-i', name])).log)
  return info
}

export async function renderVideo(engine: Engine, projectId: string, doc: EditDoc, progress: (text: string, fraction?: number) => void) {
  if (!doc.segments.length) throw new Error('Add at least one clip to the timeline.')
  if (doc.musicId && !doc.musicRights) throw new Error('Confirm you have the right to use the background audio.')
  const files = new Map((await listFiles(projectId)).map(f => [f.id, f]))
  const sources = new Map<string, { name: string; info: Info }>()
  const made: string[] = []
  const put = async (name: string, blob: Blob) => { made.push(name); await engine.write(name, blob) }
  try {
    for (const seg of doc.segments) {
      if (sources.has(seg.fileId)) continue
      const file = files.get(seg.fileId)
      if (!file) throw new Error('A clip on the timeline was deleted from the project. Remove it and try again.')
      progress(`Reading ${file.name}…`)
      const name = `in${sources.size}`
      made.push(name)
      let info: Info
      if (seg.photo) {
        const photo = await photoImage(await readFile(file))
        await engine.write(name, photo.blob)
        info = { duration: 0, width: photo.width, height: photo.height, hasAudio: false }
      } else info = await load(engine, file, name)
      if (!info.width) throw new Error(`${file.name} has no readable video.`)
      sources.set(seg.fileId, { name, info })
    }
    const size = outputSize(doc.ratio, doc.quality, sources.get(doc.segments[0].fileId)!.info)
    const [W, H] = size, parts: string[] = []
    for (const [index, seg] of doc.segments.entries()) {
      const at = offsetOf(doc, index), len = segmentLength(seg, doc.speed)
      const overlays: Overlay[] = []
      const images: string[] = []
      const addText = async (text: string, scale: number, pos: (h: number) => number, window?: [number, number]) => {
        const img = await textImage(text, W, H, scale, doc.textStyle), name = `t${index}_${overlays.length}.png`
        await put(name, img.blob); images.push(name)
        overlays.push({ file: name, y: Math.round(pos(img.height)), from: window?.[0], to: window?.[1] })
      }
      if (doc.title.trim()) await addText(doc.title.trim(), 0.075, h => titleTop(doc.titlePos, h, H))
      for (const cue of captionCues(doc)) {
        const from = Math.max(0, cue.start - at), to = Math.min(len, cue.end - at)
        if (to - from > 0.03 && cue.text.trim()) await addText(cue.text.trim(), doc.subSize || 0.055, h => H * 0.9 - h, [from, to])
      }
      for (const st of doc.stickers) {
        const from = Math.max(0, st.start - at), to = Math.min(len, st.end - at)
        if (to - from <= 0.03 || !st.text.trim()) continue
        const img = await stickerImage(st.text.trim(), W, H, st.size, doc.textStyle), name = `s${index}_${overlays.length}.png`
        await put(name, img.blob); images.push(name)
        overlays.push({ file: name, x: Math.round(st.x * W - img.width / 2), y: Math.round(st.y * H - img.height / 2), from, to })
      }
      if (doc.logoId) {
        const meta = files.get(doc.logoId)
        if (!meta) throw new Error('The logo file was deleted. Choose it again or remove it.')
        const logo = await logoImage(await readFile(meta), W, doc.logoSize), name = `logo${index}.png`
        const [x, y] = cornerXY(doc.logoPos, logo.width, logo.height, W, H)
        await put(name, logo.blob); images.push(name)
        overlays.push({ file: name, x: Math.round(x), y: Math.round(y) })
      }
      const source = sources.get(seg.fileId)!, output = `part${index}.mp4`
      made.push(output)
      const label = `Rendering clip ${index + 1} of ${doc.segments.length}`
      progress(label, index / doc.segments.length)
      engine.onLog = line => {
        const m = line.match(/time=(\d+):(\d+):([\d.]+)/)
        if (m) progress(label, (index + Math.min(1, (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) / len)) / doc.segments.length)
      }
      await engine.make(segmentArgs({ doc, seg, input: source.name, info: source.info, size, overlays, index, count: doc.segments.length, output }), output)
      engine.onLog = () => {}
      for (const i of images) await engine.remove(i)
      parts.push(output)
    }
    progress('Joining clips…', 0.97)
    await put('list.txt', new Blob([parts.map(p => `file '${p}'`).join('\n')]))
    made.push('joined.mp4')
    let result = await engine.make(concatArgs('list.txt', 'joined.mp4'), 'joined.mp4')
    if (doc.musicId) {
      const music = files.get(doc.musicId)
      if (!music) throw new Error('The background audio file was deleted.')
      progress('Mixing background audio…', 0.98)
      await put('music', await readFile(music))
      made.push('mixed.mp4')
      result = await engine.make(musicArgs('joined.mp4', 'music', doc.musicVolume, 'mixed.mp4'), 'mixed.mp4')
    }
    if (doc.voiceId) {
      const voice = files.get(doc.voiceId)
      if (!voice) throw new Error('The voiceover file was deleted.')
      progress('Adding your voiceover…', 0.99)
      await put('voice', await readFile(voice))
      made.push('voiced.mp4')
      result = await engine.make(voiceArgs(result, 'voice', doc.voiceStart, doc.voiceVolume, 'voiced.mp4'), 'voiced.mp4')
    }
    const data = await engine.read(result)
    if (!data.length) throw new Error('The export came out empty.')
    return new Blob([data], { type: 'video/mp4' })
  } finally {
    engine.onLog = () => {}
    if (!engine.dead) for (const name of made) await engine.remove(name)
  }
}
