import { useCallback, useEffect, useState } from 'react'
import { createProject, listProjects, type Project, type ProjectType } from '../lib/db'
import { Heading, Modal, ErrorNote, when, message } from '../ui'

export const TYPES: ProjectType[] = ['general', 'video', 'image', 'audio', 'writing', 'social', 'marketing']

export default function Projects({ creating }: { creating: boolean }) {
  const [projects, setProjects] = useState<Project[]>()
  const [query, setQuery] = useState('')
  const [name, setName] = useState('')
  const [only, setOnly] = useState('')
  const [type, setType] = useState<ProjectType>('general')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => { listProjects().then(setProjects).catch(e => setError(message(e))) }, [])
  useEffect(load, [load])

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try { location.hash = `/projects/${(await createProject(name, type)).id}` }
    catch (err) { setError(message(err)) }
    finally { setBusy(false) }
  }
  const shown = projects?.filter(p => p.name.toLowerCase().includes(query.toLowerCase()) && (!only || p.type === only))
  return (
    <>
      <Heading title="Projects" sub="Your files and drafts, saved on this device." />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input className="field" type="search" placeholder="Search projects" aria-label="Search projects" value={query} onChange={e => setQuery(e.target.value)} />
        <select className="field capitalize sm:!w-40" aria-label="Filter by type" value={only} onChange={e => setOnly(e.target.value)}><option value="">All types</option>{TYPES.map(t => <option key={t}>{t}</option>)}</select>
        <a href="#/projects/new" className="btn btn-primary shrink-0">New project</a>
      </div>
      {!creating && <ErrorNote text={error} />}
      {!projects && !error && <p role="status" className="text-slate-400">Loading…</p>}
      {shown?.length === 0 && <p className="card text-slate-400">{query || only ? 'No projects match your search.' : 'No projects yet.'}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown?.map(p =>
          <a key={p.id} href={`#/projects/${p.id}`} className="card transition hover:border-violet-500/50">
            <div data-no-translate className="truncate font-medium">{p.name}</div>
            <div className="mt-1 text-xs text-slate-400 capitalize">{p.type} · {when(p.updatedAt)}</div>
          </a>)}
      </div>
      {creating && <Modal title="New project" onClose={() => { if (location.hash === '#/projects/new') location.hash = '/projects' }}>
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">Name<input className="field mt-1" autoFocus required maxLength={80} value={name} onChange={e => setName(e.target.value)} /></label>
          <label className="block text-sm">Type<select className="field mt-1 capitalize" value={type} onChange={e => setType(e.target.value as ProjectType)}>{TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
          <ErrorNote text={error} />
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Creating…' : 'Create project'}</button>
        </form>
      </Modal>}
    </>
  )
}
