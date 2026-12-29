import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Volume2 } from 'lucide-react'
import { addFile } from '../lib/db'
import { aiStatus, speak } from '../lib/ai'
import { MAX_SCRIPT, VOICES, splitScript } from '../lib/voice'
import { Output, useProjectData, fileStem, type StudioProps } from '../studio'
import { ErrorNote, message } from '../ui'

export function Voiceover({ project, refresh }: StudioProps) {
  const [doc, setDoc, saveError] = useProjectData(project, 'voiceover', () => ({ script: '', voice: 'hannah' }))
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [out, setOut] = useState<{ blob: Blob; url: string; name: string }>()
  const [on, setOn] = useState<boolean>()
  useEffect(() => { let live = true; aiStatus().then(s => live && setOn(s === 'ready')); return () => { live = false; window.speechSynthesis?.cancel() } }, [])
  useEffect(() => () => { if (out) URL.revokeObjectURL(out.url) }, [out])
  const set = (p: Partial<typeof doc>) => { setDoc(v => ({ ...v, ...p })); setOut(undefined) }

  async function make() {
    setError(''); setOut(undefined)
    const parts = splitScript(doc.script)
    try {
      const blob = await speak(parts, doc.voice, done => setBusy(`Making part ${done + 1} of ${parts.length}…`))
      setOut({ blob, url: URL.createObjectURL(blob), name: `${fileStem(doc.script.slice(0, 30))}-voiceover.wav` })
    } catch (e) { setError(message(e)) } finally { setBusy('') }
  }
  function readAloud() {
    if (!window.speechSynthesis) return setError('This browser can’t read text aloud.')
    speechSynthesis.cancel()
    speechSynthesis.speak(new SpeechSynthesisUtterance(doc.script))
  }
  return (
    <section className="card space-y-3 text-sm">
      <label className="block">Script<textarea className="field mt-1 min-h-36" maxLength={MAX_SCRIPT} placeholder="Karibu! This week only…" value={doc.script} onChange={e => set({ script: e.target.value })} /></label>
      <p className="text-xs text-slate-400">{doc.script.length} of {MAX_SCRIPT} characters</p>
      <label className="block">AI voice (English)<select className="field mt-1" value={doc.voice} onChange={e => set({ voice: e.target.value })}>{VOICES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <button type="button" className="btn btn-primary w-full" disabled={!on || !!busy || !doc.script.trim()} onClick={make}>{busy || 'Make AI voiceover'}</button>
      <p className="text-xs text-slate-500">{on === false ? 'AI voiceover isn’t available right now.' : 'The script is sent to the AI provider. The free allowance is small, so preview first.'}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn" disabled={!doc.script.trim()} onClick={readAloud}><Volume2 size={16} />Preview free</button>
        <button type="button" className="btn" onClick={() => window.speechSynthesis?.cancel()}><Square size={16} />Stop</button>
      </div>
      <p className="text-xs text-slate-500">The free preview uses your phone’s own voice and can’t be downloaded.</p>
      <ErrorNote text={error || saveError} />
      {out && <><audio src={out.url} controls aria-label="Voiceover" className="w-full" /><Output blob={out.blob} name={out.name} project={project} refresh={refresh} /></>}
    </section>
  )
}

export function Recorder({ project, refresh }: StudioProps) {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const recorder = useRef<MediaRecorder>(undefined)
  useEffect(() => { if (!recording) return; const t = setInterval(() => setSeconds(s => s + 1), 1000); return () => clearInterval(t) }, [recording])
  // Leaving the screen stops the microphone; what was recorded is still saved.
  useEffect(() => () => { if (recorder.current?.state === 'recording') recorder.current.stop() }, [])

  async function start() {
    setError(''); setNote('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const chunks: Blob[] = [], r = new MediaRecorder(stream)
      recorder.current = r
      r.ondataavailable = e => chunks.push(e.data)
      r.onstop = async () => {
        stream.getTracks().forEach(t => t.stop()); setRecording(false)
        const type = (r.mimeType || 'audio/webm').split(';')[0].replace(/^video/, 'audio')
        const name = `Recording ${new Date().toLocaleString('en-KE').replace(/[^\w]+/g, '-')}.${type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'}`
        try { await addFile(project.id, new File(chunks, name, { type })); await refresh(); setNote(`Saved ${name} to this project.`) }
        catch (e) { setError(message(e)) }
      }
      r.start(); setSeconds(0); setRecording(true)
    } catch { setError('Couldn’t use the microphone. Allow microphone access for this site and try again.') }
  }
  return (
    <section className="card space-y-3 text-sm">
      <p className="text-slate-300">Record your own voiceover. It stays on this device.</p>
      {recording
        ? <button type="button" className="btn btn-danger w-full" onClick={() => recorder.current?.stop()}><Square size={16} />Stop and save ({Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')})</button>
        : <button type="button" className="btn btn-primary w-full" onClick={start}><Mic size={16} />Start recording</button>}
      {note && <p role="status" className="text-emerald-300">{note}</p>}
      <ErrorNote text={error} />
    </section>
  )
}
