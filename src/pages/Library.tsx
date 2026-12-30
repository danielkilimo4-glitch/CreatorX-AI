import { useCallback, useEffect, useState } from 'react'
import { Download, Eye, Trash2 } from 'lucide-react'
import { deleteFile, listEvents, listFiles, listProjects, readFile, type Event, type FileMeta, type Project } from '../lib/db'
import { formatBytes } from '../lib/plans'
import { download } from '../lib/zip'
import { Heading, Modal, Confirm, ErrorNote, when, message } from '../ui'

const KINDS = { All: '', Videos: 'video/', Images: 'image/', Audio: 'audio/', Documents: 'other' } as const
const isOther = (mime: string) => !/^(video|image|audio)\//.test(mime)

function Preview({ file, onClose }: { file: FileMeta; onClose: () => void }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let u = '', live = true
    readFile(file).then(b => { if (live) setUrl(u = URL.createObjectURL(b)) }).catch(() => {})
    return () => { live = false; if (u) URL.revokeObjectURL(u) }
  }, [file.id])
  return <Modal title={file.name} onClose={onClose}>
    {!url ? <p role="status">Loading…</p>
      : file.mime.startsWith('image/') ? <img src={url} alt={file.name} className="max-h-[60dvh] w-full object-contain" />
      : file.mime.startsWith('video/') ? <video src={url} controls playsInline className="max-h-[60dvh] w-full" />
      : file.mime.startsWith('audio/') ? <audio src={url} controls className="w-full" />
      : <p className="text-sm text-slate-400">No preview for this type. Download it to open it.</p>}
  </Modal>
}

export default function Library() {
  const [data, setData] = useState<{ files: FileMeta[]; projects: Project[]; events: Event[] }>()
  const [kind, setKind] = useState<keyof typeof KINDS>('All')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<FileMeta>()
  const [remove, setRemove] = useState<FileMeta>()
  const [limit, setLimit] = useState(30)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    Promise.all([listFiles(), listProjects(), listEvents()]).then(([files, projects, events]) => setData({ files, projects, events })).catch(e => setError(message(e)))
  }, [])
  useEffect(load, [load])
  const shown = data?.files.filter(f => (kind === 'All' || (kind === 'Documents' ? isOther(f.mime) : f.mime.startsWith(KINDS[kind]))) && f.name.toLowerCase().includes(query.toLowerCase())) ?? []
  const projectName = (id: string) => data?.projects.find(p => p.id === id)?.name ?? ''

  return (
    <>
      <Heading title="Library" sub="Every saved file and your history." />
      <ErrorNote text={error} />
      <input type="search" className="field mb-2" placeholder="Search files" aria-label="Search files" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="mb-3 flex gap-2 overflow-x-auto">{(Object.keys(KINDS) as (keyof typeof KINDS)[]).map(k => <button key={k} type="button" aria-pressed={kind === k} className={`btn shrink-0 ${kind === k ? 'btn-primary' : ''}`} onClick={() => setKind(k)}>{k}</button>)}</div>
      {data && !shown.length && <p className="card text-slate-400">{data.files.length ? 'No files match.' : 'Nothing saved yet. In a studio, tap “Save to project” to keep a file here.'}</p>}
      <ul className="space-y-2">
        {shown.slice(0, limit).map(f => <li key={f.id} className="card flex items-center gap-2 !p-3">
          <div className="min-w-0 flex-1">
            <div data-no-translate className="truncate text-sm">{f.name}</div>
            <a href={`#/projects/${f.projectId}`} className="block truncate text-xs text-slate-400 underline">{projectName(f.projectId)}</a>
            <div className="text-xs text-slate-500">{formatBytes(f.size)} · {when(f.createdAt)}</div>
          </div>
          <button type="button" className="btn !px-3" aria-label={`Preview ${f.name}`} onClick={() => setView(f)}><Eye size={16} /></button>
          <button type="button" className="btn !px-3" aria-label={`Download ${f.name}`} onClick={() => readFile(f).then(b => download(b, f.name)).catch(e => setError(message(e)))}><Download size={16} /></button>
          <button type="button" className="btn btn-danger !px-3" aria-label={`Delete ${f.name}`} onClick={() => setRemove(f)}><Trash2 size={16} /></button>
        </li>)}
      </ul>
      {shown.length > limit && <button type="button" className="btn mt-2 w-full" onClick={() => setLimit(l => l + 30)}>Show more</button>}
      <details className="card mt-4">
        <summary className="min-h-11 cursor-pointer font-semibold">History</summary>
        {!data?.events.length && <p className="text-sm text-slate-400">Your actions will appear here.</p>}
        {data?.events.slice(0, 50).map(e => <div key={e.id} className="border-t border-white/5 py-2 text-sm"><div className="break-words">{e.text}</div><div className="text-xs text-slate-500">{when(e.at)}</div></div>)}
      </details>
      {view && <Preview file={view} onClose={() => setView(undefined)} />}
      {remove && <Confirm title="Delete file?" message={`“${remove.name}” will be removed from this device.`} action="Delete" onClose={() => setRemove(undefined)}
        onConfirm={() => { const f = remove; setRemove(undefined); deleteFile(f).then(load).catch(e => setError(message(e))) }} />}
    </>
  )
}
