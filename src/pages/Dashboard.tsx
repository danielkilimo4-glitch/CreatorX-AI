import { useEffect, useState } from 'react'
import { listEvents, listFiles, listProjects, type Event, type Project } from '../lib/db'
import { currentPlan, formatBytes } from '../lib/plans'
import { MODULES } from '../lib/modules'
import { matchTools } from '../lib/intent'
import { Heading, ErrorNote, when, message } from '../ui'

export default function Dashboard({ name }: { name: string }) {
  const [data, setData] = useState<{ projects: Project[]; files: number; bytes: number; events: Event[] }>()
  const [error, setError] = useState('')
  const [want, setWant] = useState('')
  const matches = matchTools(want)
  useEffect(() => {
    Promise.all([listProjects(), listFiles(), listEvents()])
      .then(([projects, files, events]) => setData({ projects, files: files.length, bytes: files.reduce((s, f) => s + f.size, 0), events: events.slice(0, 5) }))
      .catch(e => setError(message(e)))
  }, [])
  const pct = data ? Math.min(100, data.bytes / (currentPlan.storageMB * 1048576) * 100) : 0
  return (
    <>
      <Heading title={name ? `Welcome, ${name}` : 'Welcome to CREATORX AI'} sub="Create More. Do More." />
      <ErrorNote text={error} />
      <section className="card mb-4">
        <label className="block text-sm font-semibold">What do you want to make?
          <input className="field mt-2 font-normal" placeholder="e.g. a poster for my shop" value={want} onChange={e => setWant(e.target.value)} /></label>
        <div className="mt-2 flex flex-wrap gap-2">
          {MODULES.filter(m => matches.includes(m.path)).map(m => <a key={m.path} href={'#' + m.path} className="btn btn-primary"><m.icon size={18} />Open {m.label}</a>)}
        </div>
        <p className="mt-2 text-xs text-slate-500">{want && !matches.length ? 'No match. Try words like video, poster or invoice.' : 'Points you to the right tool. It isn’t AI.'}</p>
      </section>
      {!data && !error && <p role="status" className="text-slate-400">Loading…</p>}
      {data && <>
        <div className="grid grid-cols-3 gap-3">
          {[['Projects', data.projects.length], ['Files', data.files], ['Storage', formatBytes(data.bytes)]].map(([k, v]) =>
            <div key={k} className="card"><div className="text-xs text-slate-400">{k}</div><div className="mt-1 text-xl font-semibold">{v}</div></div>)}
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded bg-white/10"><div className="h-full bg-linear-to-r from-violet-500 to-blue-500" style={{ width: `${pct}%` }} /></div>
        <p className="mt-1 text-xs text-slate-400">{currentPlan.name} plan: {currentPlan.storageMB} MB on this device</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <a href="#/projects/new" className="btn btn-primary">New project</a>
          <a href="#/video" className="btn">Edit a video</a>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <section className="card">
            <h2 className="mb-2 font-semibold">Recent projects</h2>
            {data.projects.length === 0 && <p className="text-sm text-slate-400">No projects yet. Create one to start organising your files.</p>}
            {data.projects.slice(0, 5).map(p =>
              <a key={p.id} href={`#/projects/${p.id}`} className="flex min-h-11 items-center justify-between gap-3 border-t border-white/5 py-2">
                <span className="min-w-0 truncate">{p.name}</span><span className="shrink-0 text-xs text-slate-400">{when(p.updatedAt)}</span>
              </a>)}
          </section>
          <section className="card">
            <h2 className="mb-2 font-semibold">Activity</h2>
            {data.events.length === 0 && <p className="text-sm text-slate-400">Your actions will appear here.</p>}
            {data.events.map(e => <div key={e.id} className="border-t border-white/5 py-2 text-sm"><div className="break-words">{e.text}</div><div className="text-xs text-slate-500">{when(e.at)}</div></div>)}
          </section>
        </div>
      </>}
      <h2 className="mt-8 mb-3 font-semibold">All tools</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {MODULES.filter(m => m.phase || m.blurb).map(m =>
          <a key={m.path} href={'#' + m.path} className="card transition hover:border-violet-500/50">
            <m.icon className="mb-2 text-violet-300" size={22} />
            <div className="text-sm font-medium">{m.label}</div><div className="text-xs text-slate-500">{m.phase ? 'Coming soon' : 'Ready'}</div>
          </a>)}
      </div>
    </>
  )
}
