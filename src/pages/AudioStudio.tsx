import { useEffect, useRef, useState } from 'react'
import { addFile, readFile, uid, type FileMeta } from '../lib/db'
import { audioArgs, AUDIO_TYPES, type AudioFormat, type Part } from '../lib/audio'
import { Engine } from '../lib/video/engine'
import { load } from '../lib/video/render'
import { Studio, Output, useProjectData, fileStem, type StudioProps } from '../studio'
import { ErrorNote, message } from '../ui'
import { Recorder, Voiceover } from './Voice'

function Player({ file }: { file: FileMeta }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let u = '', live = true
    readFile(file).then(b => { if (live) setUrl(u = URL.createObjectURL(b)) }).catch(() => {})
    return () => { live = false; if (u) URL.revokeObjectURL(u) }
  }, [file.id])
  return <audio src={url || undefined} controls className="mt-2 w-full" />
}

function Editor({ project, files, refresh }: StudioProps) {
  const [edit, setEdit, saveError] = useProjectData(project, 'audio', () => ({ parts: [] as Part[], volume: 1, denoise: false, format: 'mp3' as AudioFormat }))
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [out, setOut] = useState<{ blob: Blob; name: string }>()
  const engine = useRef<Engine>(undefined)
  useEffect(() => () => engine.current?.abort(), [])
  useEffect(() => setOut(undefined), [edit])
  const audios = files.filter(f => f.mime.startsWith('audio/') || f.mime.startsWith('video/'))
  const parts = edit.parts.filter(p => files.some(f => f.id === p.fileId))

  async function getEngine() {
    if (engine.current && !engine.current.dead) return engine.current
    const e = new Engine(); engine.current = e
    try { await e.load(setBusy) } catch (err) { e.abort(); throw err }
    return e
  }
  async function job(fn: () => Promise<void>) {
    setError(''); setBusy('Preparing…')
    try { await fn() } catch (e) { setError(message(e)) } finally { setBusy('') }
  }
  async function add(meta: FileMeta) {
    const e = await getEngine()
    setBusy(`Reading ${meta.name}…`)
    const info = await load(e, meta, 'probe')
    await e.remove('probe')
    if (!info.hasAudio || !info.duration) throw new Error(`${meta.name}: no readable audio.`)
    setEdit(v => ({ ...v, parts: [...v.parts, { id: uid(), fileId: meta.id, start: 0, end: Math.floor(info.duration * 100) / 100 }] }))
  }
  const run = () => job(async () => {
    const e = await getEngine()
    const made: string[] = []
    try {
      const inputs = []
      for (const [i, p] of parts.entries()) {
        const name = `au${i}`
        made.push(name)
        await e.write(name, await readFile(files.find(f => f.id === p.fileId)!))
        inputs.push({ input: name, start: p.start, end: p.end })
      }
      setBusy('Processing audio…')
      const output = `output.${edit.format}`
      made.push(output)
      await e.make(audioArgs(inputs, edit.volume, edit.denoise, edit.format), output)
      const data = await e.read(output)
      if (!data.length) throw new Error('The export came out empty.')
      setOut({ blob: new Blob([data], { type: AUDIO_TYPES[edit.format] }), name: `${fileStem(project.name)}.${edit.format}` })
    } finally { if (!e.dead) for (const n of made) await e.remove(n) }
  })
  const change = (id: string, p: Partial<Part>) => setEdit(v => ({ ...v, parts: v.parts.map(x => x.id === id ? { ...x, ...p } : x) }))

  return (
    <div className="space-y-4">
      <fieldset disabled={!!busy} className="card min-w-0 space-y-3 text-sm">
        <label className="btn btn-primary w-full">Upload audio<input type="file" accept="audio/*" multiple className="sr-only" aria-label="Upload audio" onChange={e => {
          const list = Array.from(e.target.files ?? []); e.target.value = ''
          if (list.length) void job(async () => { for (const f of list) { const m = await addFile(project.id, f); await refresh(); await add(m) } })
        }} /></label>
        {!!audios.length && <select className="field" aria-label="Add from project" value="" onChange={e => { const f = audios.find(a => a.id === e.target.value); if (f) void job(() => add(f)) }}>
          <option value="">Add from this project…</option>{audios.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}
        {parts.map((p, i) => { const file = files.find(f => f.id === p.fileId)!; return <div key={p.id} className="rounded-xl border border-white/10 p-2">
          <div className="truncate">{i + 1}. {file.name}</div>
          <Player file={file} />
          <div className="mt-2 flex items-end gap-2">
            {(['start', 'end'] as const).map(k => <label key={k} className="min-w-0 flex-1 capitalize">{k} (s)<input type="number" step="0.1" min="0" className="field" aria-label={`Part ${i + 1} ${k}`} value={p[k]} onChange={e => change(p.id, { [k]: Math.max(0, Number(e.target.value) || 0) })} /></label>)}
            <button type="button" className="btn btn-danger" onClick={() => setEdit(v => ({ ...v, parts: v.parts.filter(x => x.id !== p.id) }))}>Remove</button>
          </div>
        </div> })}
        <label className="block">Volume {Math.round(edit.volume * 100)}%<input type="range" min="0" max="3" step="0.1" className="w-full accent-violet-500" value={edit.volume} onChange={e => setEdit(v => ({ ...v, volume: Number(e.target.value) }))} /></label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-violet-500" checked={edit.denoise} onChange={e => setEdit(v => ({ ...v, denoise: e.target.checked }))} />Reduce background noise</label>
        <label className="block">Format<select className="field mt-1" value={edit.format} onChange={e => setEdit(v => ({ ...v, format: e.target.value as AudioFormat }))}><option value="mp3">MP3</option><option value="wav">WAV</option><option value="m4a">M4A</option></select></label>
      </fieldset>
      <section className="card">
        {busy ? <><p role="status" className="mb-2 text-sm text-violet-300">{busy}</p><button type="button" className="btn w-full" onClick={() => engine.current?.abort()}>Cancel</button></>
          : <button type="button" className="btn btn-primary w-full" disabled={!parts.length || parts.some(p => p.end - p.start < 0.1)} onClick={run}>Export audio</button>}
        <ErrorNote text={error || saveError} />
        {out && <Output {...out} project={project} refresh={refresh} />}
        <p className="mt-2 text-xs text-slate-500">Parts are joined in order. For subtitles from speech, use Video Studio.</p>
      </section>
    </div>
  )
}
const TABS = ['AI voiceover', 'Record', 'Edit audio'] as const
function Tabs(p: StudioProps) {
  const [tab, setTab] = useState<typeof TABS[number]>('AI voiceover')
  return <>
    <div className="mb-4 grid grid-cols-3 gap-2">{TABS.map(t => <button key={t} type="button" aria-pressed={tab === t} className={`btn !px-2 ${tab === t ? 'btn-primary' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === 'AI voiceover' ? <Voiceover {...p} /> : tab === 'Record' ? <Recorder {...p} /> : <Editor {...p} />}
  </>
}
export default () => <Studio title="Voice Studio" sub="Voiceovers, recording and audio editing." type="audio">{p => <Tabs {...p} />}</Studio>
