import { useEffect, useState } from 'react'
import { listEvents, listFiles, listProjects, type Event, type Project } from '../lib/db'
import { currentPlan, formatBytes } from '../lib/plans'
import { MODULES } from '../lib/modules'
import { matchTools } from '../lib/intent'
import Tour from '../Tour'
import { Heading, ErrorNote, when, message } from '../ui'

export default function Dashboard({ name }: { name: string }) {
  const [data, setData] = useState<{ projects: Project[]; files: number; bytes: number; events: Event[] }>()
  const [error, setError] = useState('')
  const [want, setWant] = useState('')
  const matches = matchTools(want)
  useEffect(() => {
    Promise.all([listProjects(), listFiles(), listEvents()])
      .then(([projects, files, events]) => setData({ projects, files: files.length, bytes: files.reduce((s, f) => s + f.size, 0), events: events.slice(0, 3) }))
      .catch(e => setError(message(e)))
  }, [])
  const pct = data ? Math.min(100, data.bytes / (currentPlan.storageMB * 1048576) * 100) : 0
  const cont = data?.projects[0]
  const link = (p: Project) => p.type === 'video' ? `#/video/${p.id}` : `#/projects/${p.id}`
  return (
    <>
      <Heading title={name ? `Welcome, ${name}` : 'Welcome to CREATORX AI'} sub="Create More. Do More." />
      <Tour />
      <ErrorNote text={error} />
      <section className="card mb-4 border-violet-500/30 bg-linear-to-br from-violet-600/20 to-blue-600/10">
        <label className="block text-sm font-semibold">What do you want to make?
          <input className="field mt-2 font-normal" placeholder="e.g. a poster for my shop" value={want} onChange={e => setWant(e.target.value)} /></label>
        <div className="mt-2 flex flex-wrap gap-2">
          {MODULES.filter(m => matches.includes(m.path)).map(m => <a key={m.path} href={'#' + m.path} className="btn btn-primary"><m.icon size={18} />Open {m.label}</a>)}
        </div>
        <p className="mt-2 text-xs text-slate-400">{want && !matches.length ? 'No match. Ask Daniel instead.' : 'Finds the right tool. For ideas and drafts, ask Daniel.'}</p>
      </section>

      <h2 className="mb-2 font-semibold">Create</h2>
      <div className="grid grid-cols-3 gap-2 md:grid-cols-4 lg:grid-cols-5">
        {MODULES.filter(m => m.blurb).map(m =>
          <a key={m.path} href={'#' + m.path} className="card flex min-h-24 flex-col items-center justify-center gap-2 !p-2 text-center transition hover:border-violet-500/50">
            <m.icon className="text-violet-300" size={24} /><span className="text-xs font-medium">{m.label}</span>
          </a>)}
      </div>

      {!data && !error && <p role="status" className="mt-4 text-slate-400">Loading…</p>}
      {data && <>
        {cont && <a href={link(cont)} className="btn btn-primary mt-4 w-full"><span className="truncate">Continue: {cont.name}</span></a>}
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <section className="card">
            <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Recent projects</h2><a href="#/projects/new" className="btn">New project</a></div>
            {data.projects.length === 0 && <p className="text-sm text-slate-400">No projects yet. Pick a studio above to start.</p>}
            {data.projects.slice(0, 5).map(p =>
              <a key={p.id} href={link(p)} className="flex min-h-11 items-center justify-between gap-3 border-t border-white/5 py-2">
                <span data-no-translate className="min-w-0 truncate">{p.name}</span><span className="shrink-0 text-xs text-slate-400">{when(p.updatedAt)}</span>
              </a>)}
          </section>
          <section className="card">
            <div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Saved work</h2><a href="#/library" className="btn">Open Library</a></div>
            <p className="text-sm text-slate-300">{data.files} file(s) · {formatBytes(data.bytes)} of {currentPlan.storageMB} MB</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded bg-white/10"><div className="h-full bg-linear-to-r from-violet-500 to-blue-500" style={{ width: `${pct}%` }} /></div>
            {data.events.map(e => <div key={e.id} className="mt-2 border-t border-white/5 pt-2 text-sm"><div className="break-words">{e.text}</div><div className="text-xs text-slate-500">{when(e.at)}</div></div>)}
          </section>
        </div>
      </>}
    </>
  )
}
