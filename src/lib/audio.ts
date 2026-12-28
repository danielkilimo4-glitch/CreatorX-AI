export interface Part { id: string; fileId: string; start: number; end: number }
export type AudioFormat = 'mp3' | 'wav' | 'm4a'
export const AUDIO_TYPES: Record<AudioFormat, string> = { mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4' }

export function audioArgs(parts: { input: string; start: number; end: number }[], volume: number, denoise: boolean, format: AudioFormat) {
  const inputs = parts.flatMap(p => ['-ss', String(p.start), '-t', String(p.end - p.start), '-i', p.input])
  const each = parts.map((_, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS[a${i}]`)
  const chain = [`concat=n=${parts.length}:v=0:a=1`, denoise && 'afftdn=nf=-25', `volume=${volume}`].filter(Boolean)
  const graph = [...each, `${parts.map((_, i) => `[a${i}]`).join('')}${chain.join(',')}[out]`].join(';')
  const codec = { mp3: ['-c:a', 'libmp3lame', '-q:a', '3'], wav: ['-c:a', 'pcm_s16le'], m4a: ['-c:a', 'aac', '-b:a', '160k'] }[format]
  return [...inputs, '-filter_complex', graph, '-map', '[out]', '-vn', ...codec, `output.${format}`]
}
