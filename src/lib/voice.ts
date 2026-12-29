/** Text and WAV helpers for voiceovers. */
export const VOICES = [['hannah', 'Hannah (female)'], ['autumn', 'Autumn (female)'], ['diana', 'Diana (female)'], ['austin', 'Austin (male)'], ['daniel', 'Daniel (male)'], ['troy', 'Troy (male)']]
export const MAX_SCRIPT = 600

/** Splits a script at sentence or word breaks into parts the voice service accepts. */
export function splitScript(text: string, max = 200) {
  const out: string[] = []
  for (const sentence of text.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]*\s*/g) ?? []) {
    for (const word of sentence.trim().split(' ').flatMap(w => w.match(new RegExp(`.{1,${max}}`, 'g')) ?? [])) {
      const last = out[out.length - 1]
      if (last !== undefined && last.length + word.length < max) out[out.length - 1] = `${last} ${word}`
      else out.push(word)
    }
  }
  return out
}

/** Joins WAV files that share a format into one. */
export function joinWav(files: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let fmt: Uint8Array | undefined
  const data: Uint8Array[] = []
  for (const f of files) {
    const view = new DataView(f.buffer, f.byteOffset, f.byteLength)
    for (let at = 12; at + 8 <= f.length;) {
      const id = String.fromCharCode(...f.subarray(at, at + 4))
      // Streamed files can declare a length larger than the file.
      const size = Math.min(view.getUint32(at + 4, true), f.length - at - 8)
      if (id === 'fmt ') fmt ??= f.subarray(at + 8, at + 8 + size)
      if (id === 'data') data.push(f.subarray(at + 8, at + 8 + size))
      at += 8 + size + (size % 2)
    }
  }
  if (!fmt || !data.length) throw new Error('The voice service sent an unreadable file.')
  const length = data.reduce((t, d) => t + d.length, 0)
  const out = new Uint8Array(28 + fmt.length + length), view = new DataView(out.buffer)
  const tag = (at: number, s: string) => [...s].forEach((c, i) => { out[at + i] = c.charCodeAt(0) })
  tag(0, 'RIFF'); view.setUint32(4, out.length - 8, true); tag(8, 'WAVE'); tag(12, 'fmt ')
  view.setUint32(16, fmt.length, true); out.set(fmt, 20)
  let at = 20 + fmt.length
  tag(at, 'data'); view.setUint32(at + 4, length, true); at += 8
  for (const d of data) { out.set(d, at); at += d.length }
  return out
}
