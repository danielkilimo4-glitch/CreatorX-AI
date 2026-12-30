import SendToClient from './SendToClient'
import { canShare } from './lib/share'
/** Shared pieces for studios: choosing a project, and saving per-project data and output files. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { addFile, createProject, getProject, listFiles, listProjects, saveData, type FileMeta, type Project, type ProjectType } from './lib/db'
import { download } from './lib/zip'
import { Heading, ErrorNote, message } from './ui'

export interface StudioProps { project: Project; files: FileMeta[]; refresh: () => Promise<void> }

export function Studio({ title, sub, type, children }: { title: string; sub: string; type: ProjectType; children: (p: StudioProps) => React.ReactNode }) {
  const [projects, setProjects] = useState<Project[]>()
  const [current, setCurrent] = useState<{ project: Project; files: FileMeta[] }>()
  const [error, setError] = useState('')
  const key = `creatorx.last.${type}`

  const open = useCallback(async (id: string) => {
    const [project, files] = await Promise.all([getProject(id), listFiles(id)])
    if (!project) return
    setCurrent({ project, files })
    try { localStorage.setItem(key, id) } catch { /* storage blocked */ }
  }, [key])

  useEffect(() => {
    listProjects().then(async all => {
      setProjects(all)
      let last: string | null = null
      try { last = localStorage.getItem(key) } catch { /* storage blocked */ }
      if (last && all.some(p => p.id === last)) await open(last)
    }).catch(e => setError(message(e)))
  }, [open, key])

  useEffect(() => {
    const saved = (e: Event) => {
      const { id, type: made } = (e as CustomEvent<{ id: string; type: ProjectType }>).detail
      if (made === type) listProjects().then(all => { setProjects(all); return open(id) }).catch(err => setError(message(err)))
    }
    window.addEventListener('creatorx:saved', saved)
    return () => window.removeEventListener('creatorx:saved', saved)
  }, [open, type])

  async function create() {
    try {
      const p = await createProject(`${title} ${new Date().toLocaleDateString('en-KE')}`, type)
      setProjects(await listProjects()); await open(p.id)
    } catch (e) { setError(message(e)) }
  }
  return (
    <>
      <Heading title={title} sub={sub} />
      <ErrorNote text={error} />
      <div className="mb-4 flex gap-2">
        <select className="field min-w-0" aria-label="Project" value={current?.project.id ?? ''} onChange={e => void open(e.target.value)}>
          <option value="" disabled>Choose a project…</option>
          {projects?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className="btn shrink-0" onClick={create}>New</button>
      </div>
      {current ? <div key={current.project.id}>{children({ ...current, refresh: () => open(current.project.id) })}</div>
        : <p className="card text-slate-400">Choose a project or tap New to start. Your work is saved inside it.</p>}
    </>
  )
}

/** State that autosaves into the project. */
export function useProjectData<T>(project: Project, key: string, initial: () => T) {
  const [value, setValue] = useState<T>(() => (project.data?.[key] as T) ?? initial())
  const [error, setError] = useState('')
  const latest = useRef(value); latest.current = value
  const dirty = useRef(false)
  const flush = useCallback(() => {
    if (!dirty.current) return
    dirty.current = false
    project.data = { ...project.data, [key]: latest.current }
    saveData(project.id, key, latest.current).catch(e => setError(message(e)))
  }, [project.id, key])
  useEffect(() => { const t = setTimeout(flush, 200); return () => clearTimeout(t) }, [value, flush])
  useEffect(() => { document.addEventListener('visibilitychange', flush); return () => { document.removeEventListener('visibilitychange', flush); flush() } }, [flush])
  const set = useCallback((next: T | ((v: T) => T)) => { dirty.current = true; setValue(next) }, [])
  return [value, set, error] as const
}

/** Download a finished file, or keep it in the project. */
export function Output({ blob, name, project, refresh, title, summary }: { blob: Blob; name: string; title?: string; summary?: string } & Pick<StudioProps, 'project' | 'refresh'>) {
  const [status, setStatus] = useState('')
  return (
    <div className="mt-3">
      <p className="mb-2 text-sm break-all text-slate-400">{name} is ready.</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-primary" onClick={() => download(blob, name)}>Download</button>
        <button type="button" className="btn" onClick={async () => {
          try { await addFile(project.id, new File([blob], name, { type: blob.type })); setStatus('Saved to the project.'); await refresh() }
          catch (e) { setStatus(message(e)) }
        }}>Save to project</button>
      </div>
      {status && <p role="status" className="mt-2 text-sm text-emerald-300">{status}</p>}
      {canShare(blob) && <SendToClient key={name + blob.size} blob={blob} title={title || name} summary={summary} />}
    </div>
  )
}
export const fileStem = (s: string) => s.replace(/[^\p{L}\p{N} _-]/gu, '-').trim() || 'creatorx'
