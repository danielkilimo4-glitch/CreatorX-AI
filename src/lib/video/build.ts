/** Pure functions that turn an edit into FFmpeg arguments. No browser APIs, so they are unit-testable. */
export type Ratio = 'original' | '9:16' | '16:9' | '1:1' | '4:5'
export type Transition = 'none' | 'black' | 'white' | 'slide'
export type TextStyle = 'box' | 'outline' | 'yellow' | 'brand'
export type Corner = 'tl' | 'tr' | 'bl' | 'br'
/** speed, volume and transition are only set when a clip differs from the whole video. */
export interface Segment { id: string; fileId: string; start: number; end: number; photo?: boolean; speed?: number; volume?: number; transition?: Transition }
export interface Cue { id: string; start: number; end: number; text: string }
export interface EditDoc {
  segments: Segment[]; ratio: Ratio; fit: 'fill' | 'fit'; focusX: number; focusY: number
  quality: 480 | 720 | 1080; speed: number; fade: boolean; volume: number
  title: string; titlePos: 'top' | 'middle' | 'bottom'; subtitles: Cue[]
  musicId: string; musicVolume: number; musicRights: boolean
  look: Look; mirror: boolean; subSize: number
  textStyle: TextStyle; logoId: string; logoPos: Corner; logoSize: number
  /** Post caption written by the AI edit. */
  post: string
}
/** Colour looks: the FFmpeg filter used on export and a close CSS match for the preview. */
export const LOOKS = {
  none: { label: 'Original', ffmpeg: '', css: 'none' },
  bright: { label: 'Bright', ffmpeg: 'eq=brightness=0.06:contrast=1.05', css: 'brightness(1.12) contrast(1.05)' },
  vivid: { label: 'Vivid', ffmpeg: 'eq=saturation=1.35:contrast=1.08', css: 'saturate(1.35) contrast(1.08)' },
  warm: { label: 'Warm', ffmpeg: 'colorbalance=rs=0.08:bs=-0.08:rm=0.05:bm=-0.05', css: 'sepia(0.25) saturate(1.15)' },
  cinema: { label: 'Cinema', ffmpeg: 'eq=contrast=1.12:saturation=0.85,colorbalance=rs=-0.04:bs=0.05', css: 'contrast(1.12) saturate(0.85)' },
  mono: { label: 'Black and white', ffmpeg: 'hue=s=0', css: 'grayscale(1)' },
}
export type Look = keyof typeof LOOKS
export interface Info { duration: number; width: number; height: number; hasAudio: boolean }

export const emptyDoc = (): EditDoc => ({
  segments: [], ratio: '9:16', fit: 'fill', focusX: 0.5, focusY: 0.5, quality: 720, speed: 1, fade: false, volume: 1,
  title: '', titlePos: 'top', subtitles: [], musicId: '', musicVolume: 0.3, musicRights: false,
  look: 'none', mirror: false, subSize: 0.055, textStyle: 'box', logoId: '', logoPos: 'tr', logoSize: 0.2, post: '',
})

export const speedOf = (s: Segment, speed: number) => (s.photo ? 1 : s.speed ?? speed)
export const segmentLength = (s: Segment, speed: number) => Math.max(0, s.end - s.start) / speedOf(s, speed)
/** The transition at the start of clip i. The old "fade between clips" switch still counts. */
export const transitionAt = (d: EditDoc, i: number): Transition => (i <= 0 || i >= d.segments.length ? 'none' : d.segments[i].transition ?? (d.fade ? 'black' : 'none'))
export const totalLength = (d: EditDoc) => d.segments.reduce((t, s) => t + segmentLength(s, d.speed), 0)
export const offsetOf = (d: EditDoc, index: number) => d.segments.slice(0, index).reduce((t, s) => t + segmentLength(s, d.speed), 0)

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)
export function outputSize(ratio: Ratio, quality: number, first: Info): [number, number] {
  const [a, b] = ratio === 'original' ? [first.width, first.height] : ratio.split(':').map(Number)
  return a >= b ? [even(quality * a / b), quality] : [quality, even(quality * b / a)]
}

export function parseInfo(log: string): Info {
  const d = log.match(/Duration: (\d+):(\d+):([\d.]+)/)
  const video = log.split('\n').find(l => /Stream #.*Video:/.test(l))
  const size = video?.match(/, (\d{2,5})x(\d{2,5})/)
  const rotated = /rotation of -?90|rotate\s*:\s*(90|270)/.test(log)
  const w = size ? Number(size[1]) : 0, h = size ? Number(size[2]) : 0
  return {
    duration: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0,
    width: rotated ? h : w, height: rotated ? w : h,
    hasAudio: /Stream #.*Audio:/.test(log),
  }
}

export interface Overlay { file: string; x?: number; y: number; from?: number; to?: number }
const n = (x: number) => x.toFixed(3)

/** Render one timeline segment to a normalised MP4 so that segments can be joined without re-encoding. */
export function segmentArgs(o: { doc: EditDoc; seg: Segment; input: string; info: Info; size: [number, number]; overlays: Overlay[]; index: number; count: number; output: string }) {
  const { doc, seg, input, info, size: [W, H], overlays, index, count, output } = o
  const len = segmentLength(seg, doc.speed), speed = speedOf(seg, doc.speed), volume = seg.volume ?? doc.volume
  const args = seg.photo ? ['-loop', '1', '-framerate', '30', '-t', n(len), '-i', input] : ['-ss', n(seg.start), '-t', n(seg.end - seg.start), '-i', input]
  for (const ov of overlays) args.push('-i', ov.file)
  if (!info.hasAudio) args.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo')

  const frame = doc.fit === 'fill'
    ? `scale=${W}:${H}:force_original_aspect_ratio=increase:force_divisible_by=2,crop=${W}:${H}:(iw-ow)*${doc.focusX}:(ih-oh)*${doc.focusY}`
    : `scale=${W}:${H}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black`
  const v = [frame, ...(doc.mirror ? ['hflip'] : []), ...(LOOKS[doc.look]?.ffmpeg ? [LOOKS[doc.look].ffmpeg] : []), 'setsar=1', `setpts=(PTS-STARTPTS)/${speed}`, 'fps=30']
  const into = index > 0 ? seg.transition ?? (doc.fade ? 'black' : 'none') : 'none'
  const next = doc.segments[index + 1]
  const after = index < count - 1 ? next?.transition ?? (doc.fade ? 'black' : 'none') : 'none'
  const fadeIn = into === 'black' || into === 'white', fadeOut = after === 'black' || after === 'white'
  const fd = Math.min(0.3, len / 2)
  const graph = [`[0:v]${v.join(',')}[v0]`]
  let top = 'v0'
  if (into === 'slide') {
    graph.push(`color=c=black:s=${W}x${H}:r=30:d=${n(len)}[bg]`, `[bg][v0]overlay=x='max(0,W*(1-t/${n(Math.min(0.4, len / 2))}))':y=0:shortest=1[sl]`)
    top = 'sl'
  }
  overlays.forEach((ov, i) => {
    const enable = ov.from === undefined ? '' : `:enable='between(t,${n(ov.from)},${n(ov.to!)})'`
    graph.push(`[${top}][${i + 1}:v]overlay=${ov.x ?? 0}:${ov.y}${enable}[v${i + 1}]`)
    top = `v${i + 1}`
  })
  const tail = [fadeIn && `fade=t=in:st=0:d=${n(fd)}:color=${into}`, fadeOut && `fade=t=out:st=${n(len - fd)}:d=${n(fd)}:color=${after}`, 'format=yuv420p'].filter(Boolean)
  graph.push(`[${top}]${tail.join(',')}[v]`)

  const a = info.hasAudio
    ? [`asetpts=PTS-STARTPTS`, `atempo=${speed}`, `volume=${volume}`, 'aresample=44100', 'aformat=channel_layouts=stereo', 'apad',
       fadeIn && `afade=t=in:st=0:d=${n(fd)}`, fadeOut && `afade=t=out:st=${n(len - fd)}:d=${n(fd)}`].filter(Boolean)
    : ['anull']
  graph.push(`[${info.hasAudio ? 0 : overlays.length + 1}:a]${a.join(',')}[a]`)

  args.push('-filter_complex', graph.join(';'), '-map', '[v]', '-map', '[a]', '-t', n(len),
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', output)
  return args
}

export const concatArgs = (list: string, output: string) => ['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', output]

export const musicArgs = (video: string, music: string, volume: number, output: string) => [
  '-i', video, '-stream_loop', '-1', '-i', music,
  '-filter_complex', `[1:a]volume=${volume},aresample=44100[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]`,
  '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', output,
]

/** Turns FFmpeg silencedetect output into the spoken/sounding ranges to keep. */
export function keepRanges(log: string, start: number, end: number, pad = 0.15): [number, number][] {
  const length = end - start
  const events = [...log.matchAll(/silence_(start|end): (-?[\d.]+)/g)]
  const keep: [number, number][] = []
  let from: number | null = 0
  for (const [, kind, value] of events) {
    const t = Math.min(length, Math.max(0, Number(value)))
    if (kind === 'start' && from !== null) {
      if (t > from + 0.05) keep.push([from, Math.min(length, t + pad)])
      from = null
    } else if (kind === 'end') from = Math.max(0, t - pad)
  }
  if (from !== null && length - from > pad + 0.05) keep.push([from, length])
  return keep.map(([a, b]) => [start + a, start + b])
}

export const sceneTimes = (log: string) => [...log.matchAll(/pts_time:([\d.]+)/g)].map(m => Number(m[1]))

const stamp = (t: number) => {
  const ms = Math.round(t * 1000), p = (x: number, l = 2) => String(x).padStart(l, '0')
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`
}
export const toSrt = (cues: Cue[]) => [...cues].sort((a, b) => a.start - b.start)
  .map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n')

export function parseSrt(text: string): Omit<Cue, 'id'>[] {
  const time = /(?:(\d+):)?(\d\d):(\d\d)[,.](\d{3})\s*-->\s*(?:(\d+):)?(\d\d):(\d\d)[,.](\d{3})/
  const sec = (h: string | undefined, m: string, s: string, ms: string) => Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000
  return text.replace(/\r/g, '').split(/\n\s*\n/).flatMap(block => {
    const lines = block.split('\n'), i = lines.findIndex(l => time.test(l))
    if (i < 0) return []
    const m = lines[i].match(time)!
    const body = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim()
    return body ? [{ start: sec(m[1], m[2], m[3], m[4]), end: sec(m[5], m[6], m[7], m[8]), text: body }] : []
  })
}

/** The finished video's sound as one small mono file, so subtitle times match the export. */
export function speechArgs(parts: { input: string; seg: Segment; hasAudio: boolean }[], speed: number, output: string) {
  const args: string[] = [], graph: string[] = []
  let inputs = 0
  parts.forEach((p, i) => {
    const len = n(segmentLength(p.seg, speed))
    if (p.hasAudio) {
      args.push('-ss', n(p.seg.start), '-t', n(p.seg.end - p.seg.start), '-i', p.input)
      graph.push(`[${inputs++}:a]asetpts=PTS-STARTPTS,atempo=${speedOf(p.seg, speed)},aresample=16000,aformat=channel_layouts=mono,apad,atrim=0:${len}[a${i}]`)
    } else graph.push(`anullsrc=r=16000:cl=mono,atrim=0:${len}[a${i}]`)
  })
  graph.push(`${parts.map((_, i) => `[a${i}]`).join('')}concat=n=${parts.length}:v=0:a=1[a]`)
  return [...args, '-filter_complex', graph.join(';'), '-map', '[a]', '-c:a', 'libmp3lame', '-b:a', '32k', output]
}

/** Splits long transcript lines into phone-sized captions, sharing the time by length. */
export function toCues(lines: { start: number; end: number; text: string }[], max = 60) {
  return lines.flatMap(l => {
    const words = l.text.trim().split(/\s+/).filter(Boolean), chunks: string[] = []
    for (const w of words) {
      const last = chunks[chunks.length - 1]
      if (last !== undefined && last.length + w.length < max) chunks[chunks.length - 1] = `${last} ${w}`
      else chunks.push(w)
    }
    const total = chunks.reduce((t, c) => t + c.length, 0), span = Math.max(0, l.end - l.start)
    let at = l.start
    return chunks.map(text => {
      const start = at
      at += span * text.length / total
      return { start: Math.round(start * 100) / 100, end: Math.round(at * 100) / 100, text }
    })
  })
}

export interface AutoStyle { title: string; caption: string; hashtags: string; look?: Look; speed?: number; transition?: Transition; textStyle?: TextStyle; ratio?: Ratio }
/** Reads the AI's editing choices. Anything outside the allowed values is ignored. */
export function readStyle(text: string): AutoStyle {
  let data: any
  try { data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) } catch { throw new Error('the AI reply couldn’t be read') }
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const one = <T,>(v: unknown, allowed: readonly T[]) => (allowed.includes(v as T) ? (v as T) : undefined)
  return {
    title: str(data?.title, 80), caption: str(data?.caption, 1500), hashtags: str(data?.hashtags, 300),
    look: one(data?.look, Object.keys(LOOKS) as Look[]), speed: one(data?.speed, [0.75, 1, 1.25, 1.5]),
    transition: one(data?.transition, ['none', 'black', 'white', 'slide'] as const), textStyle: one(data?.textStyle, ['box', 'outline', 'yellow', 'brand'] as const),
    ratio: one(data?.ratio, ['9:16', '16:9', '1:1', '4:5'] as const),
  }
}
