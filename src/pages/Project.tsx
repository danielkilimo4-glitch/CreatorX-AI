import { forget } from '../lib/cloud'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Trash2, Eye } from 'lucide-react'
import { addFile, deleteFile, deleteProject, getProject, listEvents, listFiles, readFile, renameProject, saveDraft, type Event, type FileMeta, type Project } from '../lib/db'
import { formatBytes, currentPlan } from '../lib/plans'
import { download, exportProject, safeName } from '../lib/zip'
import { Heading, Modal, Confirm, ErrorNote, when, message } from '../ui'

function Preview({ file, onClose }: { file: FileMeta; onClose: () => void }) {
  const [state, setState] = useState<{ url?: string; text?: string; error?: string }>({})
  useEffect(() => {
    let url = '', live = true
    readFile(file).then(async blob => {
      if (!live) return
      if (file.mime.startsWith('text/') || file.mime === 'application/json') {
        const text = await blob.slice(0, 100_000).text()
        if (live) setState({ text })
      } else { url = URL.createObjectURL(blob); setState({ url }) }
    }).catch(e => live && setState({ error: message(e) }))
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [file])
  const fail = () => setState({ error: 'This browser can’t play or show this format. You can still download it.' })
  const { url, text, error } = state
  return (
    <Modal title={file.name} onClose={onClose}>
      <ErrorNote text={error || ''} />
      {!url && text === undefined && !error && <p role="status">Loading…</p>}
      {text !== undefined && <pre className="max-h-[60dvh] overflow-auto rounded-xl bg-black/30 p-3 text-sm whitespace-pre-wrap">{text}</pre>}
      {url && (file.mime.startsWith('image/') ? <img src={url} alt={file.name} onError={fail} className="mx-auto max-h-[60dvh] rounded-xl" />
        : file.mime.startsWith('video/') ? <video src={url} controls playsInline onError={fail} className="max-h-[60dvh] w-full rounded-xl" />
        : file.mime.startsWith('audio/') ? <audio src={url} controls onError={fail} className="w-full" />
        : <p className="text-slate-300">No preview for this file type. Download it to open it.</p>)}
    </Modal>
  )
}

export default function ProjectPage({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>()
  const [files, setFiles] = useState<FileMeta[]>([])
  const [events, setEvents] = useState<Event[]>([])
  const [draft, setDraft] = useState('')
  const [saved, setSaved] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [dialog, setDialog] = useState<{ kind: 'preview' | 'deleteFile'; file: FileMeta } | { kind: 'rename' | 'delete' }>()
  const [newName, setNewName] = useState('')
  const pending = useRef<{ timer?: number; text?: string }>({})

  const reload = useCallback(async () => {
    const [p, f, e] = await Promise.all([getProject(id), listFiles(id), listEvents(id)])
    setProject(p ?? null); setFiles(f); setEvents(e)
    return p
  }, [id])
  useEffect(() => { reload().then(p => setDraft(p?.draft ?? '')).catch(e => setError(message(e))) }, [reload])

  const flush = useCallback(() => {
    const { text, timer } = pending.current
    clearTimeout(timer); pending.current = {}
    if (text !== undefined) saveDraft(id, text).then(() => setSaved('Saved')).catch(e => { setSaved(''); setError(message(e)) })
  }, [id])
  // Save immediately when the user switches app or leaves the page.
  useEffect(() => {
    document.addEventListener('visibilitychange', flush)
    return () => { document.removeEventListener('visibilitychange', flush); flush() }
  }, [flush])

  function edit(text: string) {
    setDraft(text); setSaved('Saving…')
    clearTimeout(pending.current.timer)
    pending.current = { text, timer: window.setTimeout(flush, 500) }
  }

  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(label); setError('')
    try { await fn(); await reload() } catch (e) { setError(message(e)) } finally { setBusy('') }
  }

  async function upload(list: FileList) {
    const all = Array.from(list), problems: string[] = []
    setError('')
    for (const [i, f] of all.entries()) {
      setBusy(`Saving ${i + 1} of ${all.length}…`)
      try { await addFile(id, f) } catch (e) { problems.push(message(e)) }
    }
    setBusy('')
    setError(problems.join('\n'))
    await reload().catch(e => setError(message(e)))
  }

  if (project === undefined) return error ? <ErrorNote text={error} /> : <p role="status">Loading…</p>
  if (project === null) return <><Heading title="Project not found" /><a className="btn" href="#/projects">Back to projects</a></>
  const close = () => setDialog(undefined)

  return (
    <>
      <a href="#/projects" className="mb-2 inline-flex min-h-11 items-center text-sm text-slate-400">← Projects</a>
      <Heading title={project.name} sub={`${project.type[0].toUpperCase() + project.type.slice(1)} project · created ${when(project.createdAt)}`} />
      <div className="flex flex-wrap gap-2">
        <a className="btn btn-primary" href={`#/video/${id}`}>Edit video</a>
        <button className="btn" onClick={() => { setNewName(project.name); setDialog({ kind: 'rename' }) }}>Rename</button>
        <button className="btn" disabled={!!busy} onClick={() => run('Preparing ZIP…', async () => {
          flush()
          download(await exportProject({ ...project, draft }), safeName(`${project.name}.zip`, new Set()))
        })}>Export ZIP</button>
        <button className="btn btn-danger" onClick={() => setDialog({ kind: 'delete' })}>Delete project</button>
      </div>
      <ErrorNote text={error} />
      {busy && <p role="status" className="mt-3 text-sm text-violet-300">{busy}</p>}

      <section className="card mt-4">
        <h2 className="mb-2 font-semibold">Files</h2>
        <label className={`btn btn-primary w-full ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          Add files from device
          <input type="file" multiple className="sr-only" accept="video/*,audio/*,image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.md,.csv,.srt,.vtt,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
            onChange={e => { if (e.target.files?.length) void upload(e.target.files).finally(() => { e.target.value = '' }) }} />
        </label>
        <p className="mt-2 text-xs text-slate-400">Up to {currentPlan.maxFileMB} MB each. Files stay on this device and are not uploaded anywhere.</p>
        {files.length === 0 && <p className="mt-3 text-sm text-slate-400">No files yet.</p>}
        <ul className="mt-2">
          {files.map(f =>
            <li key={f.id} className="flex items-center gap-2 border-t border-white/5 py-2">
              <div className="min-w-0 flex-1"><div className="truncate text-sm">{f.name}</div><div className="text-xs text-slate-500">{formatBytes(f.size)}</div></div>
              <button className="btn !px-3" aria-label={`Preview ${f.name}`} onClick={() => setDialog({ kind: 'preview', file: f })}><Eye size={18} /></button>
              <button className="btn !px-3" aria-label={`Download ${f.name}`} onClick={() => run('Preparing download…', async () => download(await readFile(f), f.name))}><Download size={18} /></button>
              <button className="btn btn-danger !px-3" aria-label={`Delete ${f.name}`} onClick={() => setDialog({ kind: 'deleteFile', file: f })}><Trash2 size={18} /></button>
            </li>)}
        </ul>
      </section>

      <section className="card mt-4">
        <div className="mb-2 flex justify-between"><h2 className="font-semibold">Draft notes</h2><span role="status" className="text-xs text-slate-400">{saved}</span></div>
        <textarea className="field min-h-40" aria-label="Draft notes" placeholder="Ideas, scripts, captions…" value={draft} onChange={e => edit(e.target.value)} />
      </section>

      <section className="card mt-4">
        <h2 className="mb-2 font-semibold">History</h2>
        {events.map(e => <div key={e.id} className="border-t border-white/5 py-2 text-sm"><div className="break-words">{e.text}</div><div className="text-xs text-slate-500">{when(e.at)}</div></div>)}
      </section>

      {dialog?.kind === 'preview' && <Preview file={dialog.file} onClose={close} />}
      {dialog?.kind === 'deleteFile' && <Confirm title="Delete file?" message={`“${dialog.file.name}” will be permanently removed.`} action="Delete file" onClose={close}
        onConfirm={() => { const f = dialog.file; close(); void run('Deleting…', () => deleteFile(f)) }} />}
      {dialog?.kind === 'delete' && <Confirm title="Delete project?" message={`“${project.name}”, its ${files.length} file(s), draft and history will be permanently removed.`} action="Delete permanently" onClose={close}
        onConfirm={async () => {
          close(); clearTimeout(pending.current.timer); pending.current = {}
          try { await deleteProject(id); forget(id); location.hash = '/projects' } catch (e) { setError(message(e)) }
        }} />}
      {dialog?.kind === 'rename' && <Modal title="Rename project" onClose={close}>
        <form onSubmit={e => { e.preventDefault(); close(); void run('Renaming…', () => renameProject(id, newName)) }} className="space-y-3">
          <input className="field" aria-label="Project name" autoFocus required maxLength={80} value={newName} onChange={e => setNewName(e.target.value)} />
          <button className="btn btn-primary w-full">Save name</button>
        </form>
      </Modal>}
    </>
  )
}
