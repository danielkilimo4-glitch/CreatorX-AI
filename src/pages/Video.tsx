import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Scissors, Trash2 } from 'lucide-react'
import { addFile, createProject, getProject, listFiles, listProjects, readFile, saveVideo, uid, type FileMeta, type Project } from '../lib/db'
import { emptyDoc, keepRanges, LOOKS, offsetOf, parseSrt, sceneTimes, speechArgs, toCues, toSrt, totalLength, type Cue, type EditDoc, type Look, type Ratio, type Segment } from '../lib/video/build'
import { Engine } from '../lib/video/engine'
import { transcribe } from '../lib/ai'
import { loadSettings } from '../lib/settings'
import { load, renderVideo } from '../lib/video/render'
import { formatBytes } from '../lib/plans'
import { download } from '../lib/zip'
import { Heading, ErrorNote, message } from '../ui'

const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`

function probeDuration(blob: Blob) {
  return new Promise<number>(resolve => {
    const v = document.createElement('video'), url = URL.createObjectURL(blob)
    const done = (d: number) => { clearTimeout(timer); URL.revokeObjectURL(url); resolve(Number.isFinite(d) ? d : 0) }
    const timer = setTimeout(() => done(0), 8000)
    v.preload = 'metadata'; v.onloadedmetadata = () => done(v.duration); v.onerror = () => done(0); v.src = url
  })
}

/** Lets the user choose which project to edit. */
export function VideoHome() {
  const [projects, setProjects] = useState<Project[]>()
  const [error, setError] = useState('')
  useEffect(() => { listProjects().then(setProjects).catch(e => setError(message(e))) }, [])
  return (
    <>
      <Heading title="Video Studio" sub="Trim, join, resize and caption your videos on this device." />
      <ErrorNote text={error} />
      <button className="btn btn-primary w-full sm:w-auto" onClick={async () => {
        try { location.hash = `/video/${(await createProject(`Video ${new Date().toLocaleDateString('en-KE')}`, 'video')).id}` } catch (e) { setError(message(e)) }
      }}>New video edit</button>
      {!!projects?.length && <h2 className="mt-6 mb-2 font-semibold">Or open a project</h2>}
      <div className="grid gap-3 sm:grid-cols-2">
        {projects?.map(p => <a key={p.id} href={`#/video/${p.id}`} className="card truncate">{p.name}</a>)}
      </div>
    </>
  )
}

export default function VideoStudio({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>()
  const [files, setFiles] = useState<FileMeta[]>([])
  const [doc, setDoc] = useState<EditDoc>(emptyDoc)
  const [selected, setSelected] = useState(0)
  const [url, setUrl] = useState('')
  const [time, setTime] = useState(0)
  const [busy, setBusy] = useState<{ text: string; fraction?: number }>()
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [out, setOut] = useState<{ blob: Blob; url: string; name: string }>()
  const [consent, setConsent] = useState(false)
  const [speech, setSpeech] = useState(loadSettings().language === 'Kiswahili' ? 'sw' : 'en')
  const [subNote, setSubNote] = useState('')
  const stop = useRef<AbortController>(undefined)
  const player = useRef<HTMLVideoElement>(null)
  const engine = useRef<Engine>(undefined)
  const loaded = useRef(false)
  const latest = useRef(doc); latest.current = doc

  useEffect(() => {
    let live = true
    Promise.all([getProject(id), listFiles(id)]).then(([p, f]) => {
      if (!live) return
      setProject(p ?? null); setFiles(f)
      if (p?.video) {
        const have = new Set(f.map(x => x.id))
        setDoc({ ...emptyDoc(), ...p.video, segments: p.video.segments.filter(s => have.has(s.fileId)), musicId: have.has(p.video.musicId) ? p.video.musicId : '' })
      }
      loaded.current = !!p
    }).catch(e => setError(message(e)))
    return () => { live = false; engine.current?.abort(); stop.current?.abort() }
  }, [id])

  // Autosave the edit.
  const save = useCallback(() => { if (loaded.current) saveVideo(id, latest.current).catch(e => setError(message(e))) }, [id])
  useEffect(() => { const t = setTimeout(save, 400); return () => clearTimeout(t) }, [doc, save])
  useEffect(() => { document.addEventListener('visibilitychange', save); return () => { document.removeEventListener('visibilitychange', save); save() } }, [save])

  const seg = doc.segments[selected] as Segment | undefined
  const file = files.find(f => f.id === seg?.fileId)
  useEffect(() => {
    if (!file) { setUrl(''); return }
    let u = '', live = true
    readFile(file).then(b => { if (live) setUrl(u = URL.createObjectURL(b)) }).catch(e => setError(message(e)))
    return () => { live = false; if (u) URL.revokeObjectURL(u) }
  }, [file])
  useEffect(() => { if (player.current && seg) player.current.currentTime = seg.start }, [selected, seg?.start, url])
  useEffect(() => () => { if (out) URL.revokeObjectURL(out.url) }, [out])

  const patch = (p: Partial<EditDoc>) => { setDoc(d => ({ ...d, ...p })); setOut(undefined); setNote('') }
  const setSegments = (segments: Segment[], select = selected) => { patch({ segments }); setSelected(Math.max(0, Math.min(select, segments.length - 1))) }
  const replace = (pieces: Segment[]) => setSegments(doc.segments.flatMap((s, i) => i === selected ? pieces : [s]))
  const videos = useMemo(() => files.filter(f => f.mime.startsWith('video/')), [files])
  const audios = useMemo(() => files.filter(f => f.mime.startsWith('audio/')), [files])
  const total = totalLength(doc)
  /** Position of the preview playhead on the finished video's timeline. */
  const playhead = seg ? offsetOf(doc, selected) + Math.max(0, Math.min(time, seg.end) - seg.start) / doc.speed : 0

  async function getEngine() {
    if (engine.current && !engine.current.dead) return engine.current
    const e = new Engine(); engine.current = e
    try { await e.load(text => setBusy({ text })) } catch (err) { e.abort(); throw err }
    return e
  }
  async function job(fn: () => Promise<void>) {
    setError(''); setNote(''); setBusy({ text: 'Preparing…' })
    let lock: { release(): Promise<void> } | undefined
    try { lock = await (navigator as any).wakeLock?.request('screen') } catch { /* optional */ }
    try { await fn() } catch (e) { setError(message(e)) } finally { setBusy(undefined); lock?.release().catch(() => {}) }
  }

  async function addVideo(meta: FileMeta) {
    let duration = await probeDuration(await readFile(meta))
    if (!duration) {
      const e = await getEngine()
      duration = (await load(e, meta, 'probe')).duration
      await e.remove('probe')
    }
    if (!duration) throw new Error(`${meta.name}: couldn’t read this video.`)
    setDoc(d => ({ ...d, segments: [...d.segments, { id: uid(), fileId: meta.id, start: 0, end: Math.round(duration * 100) / 100 }] }))
    setOut(undefined)
  }
  const importFiles = (list: File[], video: boolean) => job(async () => {
    const problems: string[] = []
    for (const f of list) {
      setBusy({ text: `Saving ${f.name}…` })
      try {
        const meta = await addFile(id, f)
        setFiles(await listFiles(id))
        if (video && meta.mime.startsWith('video/')) await addVideo(meta)
        else if (!video && meta.mime.startsWith('audio/')) patch({ musicId: meta.id, musicRights: false })
        else problems.push(`${f.name}: not ${video ? 'a video' : 'an audio'} file.`)
      } catch (e) { problems.push(message(e)) }
    }
    if (problems.length) throw new Error(problems.join('\n'))
  })

  function split() {
    if (!seg) return
    if (time <= seg.start + 0.1 || time >= seg.end - 0.1) return setError('Pause the preview inside the trimmed part, then split.')
    setError('')
    replace([{ ...seg, end: time }, { ...seg, id: uid(), start: time }])
  }

  const analyse = (kind: 'silence' | 'scenes') => job(async () => {
    const e = await getEngine(), s = seg!
    setBusy({ text: kind === 'silence' ? 'Listening for silence…' : 'Looking for scene changes…' })
    await load(e, file!, 'scan')
    const filter = kind === 'silence' ? ['-vn', '-af', 'silencedetect=noise=-30dB:d=0.6'] : ['-an', '-vf', 'scale=320:-2,select=gt(scene\\,0.35),showinfo']
    const { code, log } = await e.exec(['-ss', String(s.start), '-t', String(s.end - s.start), '-i', 'scan', ...filter, '-f', 'null', '-'])
    await e.remove('scan')
    if (code !== 0) throw new Error(kind === 'silence' ? 'Couldn’t analyse the audio. Does this clip have sound?' : 'Couldn’t analyse this clip.')
    let ranges: [number, number][]
    if (kind === 'silence') {
      ranges = keepRanges(log, s.start, s.end)
      if (!ranges.length) throw new Error('This clip is silent from start to end, so nothing was changed.')
      if (ranges.length === 1 && ranges[0][1] - ranges[0][0] > s.end - s.start - 0.2) return setNote('No long pauses found.')
    } else {
      const cuts = sceneTimes(log).map(t => s.start + t).filter(t => t > s.start + 0.3 && t < s.end - 0.3)
      if (!cuts.length) return setNote('No clear scene changes found.')
      const points = [s.start, ...cuts, s.end]
      ranges = points.slice(1).map((end, i) => [points[i], end])
    }
    replace(ranges.map(([start, end]) => ({ id: uid(), fileId: s.fileId, start: Math.round(start * 100) / 100, end: Math.round(end * 100) / 100 })))
    setNote(kind === 'silence' ? `Removed pauses. ${ranges.length} part(s) kept.` : `Split into ${ranges.length} scenes.`)
  })

  const extractAudio = () => job(async () => {
    const e = await getEngine(), s = seg!
    setBusy({ text: 'Extracting audio…' })
    const info = await load(e, file!, 'src')
    if (!info.hasAudio) { await e.remove('src'); throw new Error('This clip has no sound to extract.') }
    await e.make(['-ss', String(s.start), '-t', String(s.end - s.start), '-i', 'src', '-vn', '-c:a', 'libmp3lame', '-q:a', '3', 'audio.mp3'], 'audio.mp3')
    const data = await e.read('audio.mp3')
    await e.remove('src'); await e.remove('audio.mp3')
    const name = `${file!.name.replace(/\.[^.]+$/, '')}-audio.mp3`
    const blob = new Blob([data], { type: 'audio/mpeg' })
    download(blob, name)
    await addFile(id, new File([blob], name, { type: 'audio/mpeg' }))
    setFiles(await listFiles(id))
    setNote(`Saved ${name} to this project and started the download.`)
  })

  const autoSubtitles = () => job(async () => {
    setSubNote('')
    const doc = latest.current, abort = new AbortController(); stop.current = abort
    const e = await getEngine()
    const sources = new Map<string, boolean>(), made: string[] = []
    let data: BlobPart
    try {
      for (const s of doc.segments) if (!sources.has(s.fileId)) {
        const meta = files.find(f => f.id === s.fileId)!
        setBusy({ text: `Reading ${meta.name}…` })
        made.push(`in-${s.fileId}`)
        sources.set(s.fileId, (await load(e, meta, `in-${s.fileId}`)).hasAudio)
      }
      if (![...sources.values()].some(Boolean)) throw new Error('These clips have no sound, so there is nothing to transcribe.')
      setBusy({ text: 'Preparing the sound…' })
      made.push('speech.mp3')
      await e.make(speechArgs(doc.segments.map(s => ({ input: `in-${s.fileId}`, seg: s, hasAudio: sources.get(s.fileId)! })), doc.speed, 'speech.mp3'), 'speech.mp3')
      data = await e.read('speech.mp3')
    } finally { if (!e.dead) for (const name of made) await e.remove(name) }
    setBusy({ text: 'Transcribing… the free server can take a minute to wake up.' })
    const cues = toCues(await transcribe(new Blob([data], { type: 'audio/mpeg' }), speech, abort.signal))
    if (!cues.length) return setSubNote('No speech was found.')
    // One undo step is simply deleting; typed subtitles are kept.
    patch({ subtitles: [...latest.current.subtitles, ...cues.map(c => ({ ...c, id: uid() }))] })
    setSubNote(`Added ${cues.length} subtitle(s). Read them through and fix any mistakes.`)
  })

  const exportVideo = () => job(async () => {
    save(); setOut(undefined)
    const e = await getEngine()
    const blob = await renderVideo(e, id, latest.current, (text, fraction) => setBusy({ text, fraction }))
    const name = `${project!.name.replace(/[^\p{L}\p{N} _-]/gu, '-').trim() || 'video'}-${latest.current.ratio.replace(':', 'x')}.mp4`
    setOut({ blob, url: URL.createObjectURL(blob), name })
  })

  const cue = (cid: string, p: Partial<Cue>) => patch({ subtitles: doc.subtitles.map(c => c.id === cid ? { ...c, ...p } : c) })
  const number = (v: string) => Math.max(0, Number(v) || 0)

  if (project === undefined) return error ? <ErrorNote text={error} /> : <p role="status">Loading…</p>
  if (!project) return <><Heading title="Project not found" /><a className="btn" href="#/video">Back</a></>

  return (
    <>
      <a href="#/video" className="mb-2 inline-flex min-h-11 items-center text-sm text-slate-400">← Video Studio</a>
      <Heading title={project.name} sub={`${doc.segments.length} clip(s) · ${clock(total)}`} />

      <fieldset disabled={!!busy} className="min-w-0 space-y-4">
        <section className="card">
          <h2 className="mb-2 font-semibold">1. Clips</h2>
          <label className="btn btn-primary w-full">Upload videos
            <input type="file" accept="video/*" multiple className="sr-only" aria-label="Upload videos"
              onChange={e => { const l = Array.from(e.target.files ?? []); e.target.value = ''; if (l.length) void importFiles(l, true) }} />
          </label>
          {!!videos.length && <select className="field mt-2" aria-label="Add from project" value=""
            onChange={e => { const f = videos.find(v => v.id === e.target.value); if (f) void job(() => addVideo(f)) }}>
            <option value="">Add a video already in this project…</option>
            {videos.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>}
          <ol className="mt-3 space-y-2">
            {doc.segments.map((s, i) => {
              const name = files.find(f => f.id === s.fileId)?.name
              const move = (to: number) => { const a = [...doc.segments]; [a[i], a[to]] = [a[to], a[i]]; setSegments(a, to) }
              return <li key={s.id} className={`flex items-center gap-2 rounded-xl border p-2 ${i === selected ? 'border-violet-500 bg-violet-500/10' : 'border-white/10'}`}>
                <button type="button" className="min-h-11 min-w-0 flex-1 cursor-pointer text-left" onClick={() => setSelected(i)} aria-pressed={i === selected}>
                  <div className="truncate text-sm">{i + 1}. {name}</div>
                  <div className="text-xs text-slate-400">{clock(s.start)} – {clock(s.end)}</div>
                </button>
                <button type="button" className="btn !px-3" aria-label={`Move clip ${i + 1} up`} disabled={i === 0} onClick={() => move(i - 1)}><ArrowUp size={16} /></button>
                <button type="button" className="btn !px-3" aria-label={`Move clip ${i + 1} down`} disabled={i === doc.segments.length - 1} onClick={() => move(i + 1)}><ArrowDown size={16} /></button>
                <button type="button" className="btn btn-danger !px-3" aria-label={`Remove clip ${i + 1}`} onClick={() => setSegments(doc.segments.filter((_, x) => x !== i))}><Trash2 size={16} /></button>
              </li>
            })}
          </ol>
        </section>

        {seg && <section className="card">
          <h2 className="mb-2 font-semibold">2. Trim and split clip {selected + 1}</h2>
          {url && <video ref={player} src={url} controls playsInline className="max-h-[50dvh] w-full rounded-xl bg-black" style={{ filter: LOOKS[doc.look]?.css, transform: doc.mirror ? 'scaleX(-1)' : undefined }}
            onTimeUpdate={e => setTime(e.currentTarget.currentTime)} onSeeked={e => setTime(e.currentTarget.currentTime)}
            onLoadedMetadata={e => { e.currentTarget.currentTime = seg.start }} />}
          <p className="mt-2 text-sm text-slate-400">Playhead {clock(time)}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(['start', 'end'] as const).map(k => <div key={k}>
              <label className="text-sm capitalize">{k} (seconds)
                <input className="field mt-1" type="number" step="0.1" min="0" value={seg[k]} aria-label={`Clip ${k}`}
                  onChange={e => replace([{ ...seg, [k]: number(e.target.value) }])} /></label>
              <button type="button" className="btn mt-1 w-full" onClick={() => replace([{ ...seg, [k]: Math.round(time * 100) / 100 }])}>Use playhead</button>
            </div>)}
          </div>
          {seg.end <= seg.start && <ErrorNote text="End must be after start." />}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className="btn" onClick={split}><Scissors size={16} />Split here</button>
            <button type="button" className="btn" onClick={extractAudio}>Extract audio</button>
            <button type="button" className="btn" onClick={() => analyse('silence')}>Cut silences</button>
            <button type="button" className="btn" onClick={() => analyse('scenes')}>Detect scenes</button>
          </div>
        </section>}

        <section className="card grid grid-cols-2 gap-3 text-sm">
          <h2 className="col-span-2 text-base font-semibold">3. Format</h2>
          <label>Aspect ratio<select className="field mt-1" value={doc.ratio} onChange={e => patch({ ratio: e.target.value as Ratio })}>
            <option value="9:16">9:16 TikTok, Reels</option><option value="16:9">16:9 YouTube</option><option value="1:1">1:1 Square</option><option value="4:5">4:5 Portrait</option><option value="original">Original</option></select></label>
          <label>Fit<select className="field mt-1" value={doc.fit} onChange={e => patch({ fit: e.target.value as EditDoc['fit'] })}><option value="fill">Crop to fill</option><option value="fit">Show all (bars)</option></select></label>
          {doc.fit === 'fill' && (['focusX', 'focusY'] as const).map(k => <label key={k}>{k === 'focusX' ? 'Crop: left ↔ right' : 'Crop: top ↔ bottom'}
            <input type="range" min="0" max="1" step="0.05" className="w-full accent-violet-500" value={doc[k]} onChange={e => patch({ [k]: Number(e.target.value) })} /></label>)}
          <label>Quality<select className="field mt-1" value={doc.quality} onChange={e => patch({ quality: Number(e.target.value) as EditDoc['quality'] })}><option value={480}>480p (fastest)</option><option value={720}>720p</option><option value={1080}>1080p (needs a strong phone)</option></select></label>
          <label>Speed<select className="field mt-1" value={doc.speed} onChange={e => patch({ speed: Number(e.target.value) })}>{[0.5, 0.75, 1, 1.25, 1.5, 2].map(v => <option key={v} value={v}>{v}×</option>)}</select></label>
          <label>Look<select className="field mt-1" aria-label="Look" value={doc.look} onChange={e => patch({ look: e.target.value as Look })}>{Object.entries(LOOKS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label>Subtitle size<select className="field mt-1" aria-label="Subtitle size" value={doc.subSize} onChange={e => patch({ subSize: Number(e.target.value) })}><option value={0.045}>Small</option><option value={0.055}>Medium</option><option value={0.072}>Large</option></select></label>
          <label className="col-span-2 flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-violet-500" checked={doc.mirror} onChange={e => patch({ mirror: e.target.checked })} />Mirror the picture</label>
          <label className="col-span-2 flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-violet-500" checked={doc.fade} onChange={e => patch({ fade: e.target.checked })} />Fade through black between clips</label>
        </section>

        <section className="card space-y-3 text-sm">
          <h2 className="text-base font-semibold">4. Text and subtitles</h2>
          <label className="block">Title text (whole video)<input className="field mt-1" maxLength={120} value={doc.title} onChange={e => patch({ title: e.target.value })} /></label>
          <label className="block">Title position<select className="field mt-1" value={doc.titlePos} onChange={e => patch({ titlePos: e.target.value as EditDoc['titlePos'] })}><option value="top">Top</option><option value="middle">Middle</option><option value="bottom">Bottom</option></select></label>
          {doc.subtitles.map((c, i) => <div key={c.id} className="rounded-xl border border-white/10 p-2">
            <textarea className="field" rows={2} aria-label={`Subtitle ${i + 1} text`} placeholder="Subtitle text" value={c.text} onChange={e => cue(c.id, { text: e.target.value })} />
            <div className="mt-2 flex items-end gap-2">
              {(['start', 'end'] as const).map(k => <label key={k} className="min-w-0 flex-1 capitalize">{k}
                <input className="field" type="number" step="0.1" min="0" aria-label={`Subtitle ${i + 1} ${k}`} value={c[k]} onChange={e => cue(c.id, { [k]: number(e.target.value) })} /></label>)}
              <button type="button" className="btn btn-danger !px-3" aria-label={`Delete subtitle ${i + 1}`} onClick={() => patch({ subtitles: doc.subtitles.filter(x => x.id !== c.id) })}><Trash2 size={16} /></button>
            </div>
          </div>)}
          <div className="space-y-2 rounded-xl border border-violet-500/40 p-3">
            <h3 className="font-semibold">Auto subtitles (AI)</h3>
            <label className="block">Spoken language<select className="field mt-1" value={speech} onChange={e => setSpeech(e.target.value)}><option value="en">English</option><option value="sw">Kiswahili</option></select></label>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 shrink-0 accent-violet-500" checked={consent} onChange={e => setConsent(e.target.checked)} />Send the sound of these clips to the AI server to be transcribed</label>
            <button type="button" className="btn btn-primary w-full" disabled={!consent || !doc.segments.length || doc.segments.some(s => s.end - s.start < 0.1)} onClick={autoSubtitles}>Make subtitles</button>
            {subNote && <p role="status" className="text-emerald-300">{subNote}</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn" onClick={() => { const start = Math.round(playhead * 10) / 10; patch({ subtitles: [...doc.subtitles, { id: uid(), start, end: start + 2, text: '' }] }) }}>Add subtitle</button>
            <label className="btn">Import SRT<input type="file" accept=".srt,.vtt" className="sr-only" aria-label="Import SRT" onChange={async e => {
              const f = e.target.files?.[0]; e.target.value = ''
              if (!f) return
              const cues = parseSrt(await f.text())
              if (!cues.length) return setError('No subtitles found in that file.')
              setError(''); patch({ subtitles: [...doc.subtitles, ...cues.map(c => ({ ...c, id: uid() }))] })
            }} /></label>
          </div>
          {!!doc.subtitles.length && <button type="button" className="btn w-full" onClick={() => download(new Blob([toSrt(doc.subtitles)], { type: 'text/plain' }), 'subtitles.srt')}>Download SRT</button>}
          <p className="text-xs text-slate-500">Times are seconds in the finished video. If you change clips or speed afterwards, check the timing.</p>
        </section>

        <section className="card space-y-3 text-sm">
          <h2 className="text-base font-semibold">5. Sound</h2>
          <label className="block">Original volume {Math.round(doc.volume * 100)}%<input type="range" min="0" max="2" step="0.1" className="w-full accent-violet-500" value={doc.volume} onChange={e => patch({ volume: Number(e.target.value) })} /></label>
          <label className="block">Background audio<select className="field mt-1" value={doc.musicId} onChange={e => patch({ musicId: e.target.value, musicRights: false })}>
            <option value="">None</option>{audios.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <p className="text-xs text-slate-500">For a voiceover, make one in <a className="underline" href="#/audio">Voice Studio</a>, save it to this project, then pick it here.</p>
          <label className="btn w-full">Upload audio<input type="file" accept="audio/*" className="sr-only" aria-label="Upload audio"
            onChange={e => { const l = Array.from(e.target.files ?? []); e.target.value = ''; if (l.length) void importFiles(l, false) }} /></label>
          {doc.musicId && <>
            <label className="block">Background volume {Math.round(doc.musicVolume * 100)}%<input type="range" min="0" max="1" step="0.05" className="w-full accent-violet-500" value={doc.musicVolume} onChange={e => patch({ musicVolume: Number(e.target.value) })} /></label>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 shrink-0 accent-violet-500" checked={doc.musicRights} onChange={e => patch({ musicRights: e.target.checked })} />I have the right to use this audio</label>
          </>}
        </section>
      </fieldset>

      <section className="card mt-4">
        <h2 className="mb-2 font-semibold">6. Export</h2>
        <ErrorNote text={error} />
        {note && <p role="status" className="mb-2 text-sm text-emerald-300">{note}</p>}
        {busy ? <div role="status">
          <p className="text-sm text-violet-300">{busy.text}{busy.fraction !== undefined && ` ${Math.round(busy.fraction * 100)}%`}</p>
          {busy.fraction !== undefined && <progress className="mt-2 w-full accent-violet-500" value={busy.fraction} max={1} />}
          <p className="my-2 text-xs text-slate-400">Keep this screen open. Phones can take several minutes.</p>
          <button type="button" className="btn w-full" onClick={() => { engine.current?.abort(); stop.current?.abort() }}>Cancel</button>
        </div> : <button type="button" className="btn btn-primary w-full" disabled={!doc.segments.length || doc.segments.some(s => s.end - s.start < 0.1)} onClick={exportVideo}>Export MP4</button>}
        {out && <div className="mt-3">
          <video src={out.url} controls playsInline aria-label="Exported video" className="max-h-[60dvh] w-full rounded-xl bg-black" />
          <p className="my-2 text-sm text-slate-400">{out.name} · {formatBytes(out.blob.size)}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-primary" onClick={() => download(out.blob, out.name)}>Download</button>
            <button type="button" className="btn" onClick={() => job(async () => {
              await addFile(id, new File([out.blob], out.name, { type: 'video/mp4' })); setFiles(await listFiles(id)); setNote('Saved to the project.')
            })}>Save to project</button>
          </div>
        </div>}
      </section>
    </>
  )
}
