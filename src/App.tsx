import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Menu } from 'lucide-react'
import { MODULES, type Module } from './lib/modules'
import { loadSettings } from './lib/settings'
import { Heading, Modal } from './ui'
import Dashboard from './pages/Dashboard'
import Projects from './pages/Projects'
import ProjectPage from './pages/Project'
const VideoStudio = lazy(() => import('./pages/Video'))
const VideoHome = lazy(() => import('./pages/Video').then(m => ({ default: m.VideoHome })))
import Home from './pages/Home'
const ImageStudio = lazy(() => import('./pages/ImageStudio'))
const AudioStudio = lazy(() => import('./pages/AudioStudio'))
const WritingStudio = lazy(() => import('./pages/WritingStudio'))
const Documents = lazy(() => import('./pages/Documents'))
const Social = lazy(() => import('./pages/Social'))
const Marketing = lazy(() => import('./pages/Marketing'))
import SettingsPage from './pages/Settings'
import Privacy from './pages/Privacy'
import { maybeSignedIn, sync } from './lib/cloud'
const Account = lazy(() => import('./pages/Account'))
const SharePage = lazy(() => import('./pages/Share'))
const Links = lazy(() => import('./pages/Share').then(m => ({ default: m.Links })))
const Pro = lazy(() => import('./pages/Pro'))
const Sales = lazy(() => import('./pages/Sales'))
const Tools = lazy(() => import('./pages/Tools'))
const Replies = lazy(() => import('./pages/Replies'))
const Templates = lazy(() => import('./pages/Templates'))
const BrandKit = lazy(() => import('./pages/Templates').then(m => ({ default: m.BrandKit })))
import LibraryPage from './pages/Library'
import Daniel, { Chat } from './Daniel'

/** A screen can fail to load when the site has just been updated or the connection drops. */
class LoadGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed
      ? <div className="card"><p className="mb-3">This screen didn’t load. Check your connection and reload.</p><button className="btn btn-primary" onClick={() => location.reload()}>Reload</button></div>
      : this.props.children
  }
}

const route = () => location.hash.slice(1) || '/'
type InstallEvent = globalThis.Event & { prompt: () => Promise<void> }

function NavLink({ m, path, onClick }: { m: Module; path: string; onClick?: () => void }) {
  const active = path.startsWith(m.path)
  return (
    <a href={'#' + m.path} onClick={onClick} aria-current={active ? 'page' : undefined}
      className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm ${active ? 'bg-linear-to-r from-violet-600/30 to-blue-600/20 text-white' : 'text-slate-400 hover:bg-white/5'}`}>
      <m.icon size={19} /><span className="flex-1">{m.label}</span>
      {m.phase && <span className="text-[10px] text-slate-500">Soon</span>}
    </a>
  )
}

const Loading = () => <div role="status" className="space-y-3 py-6"><div className="spinner mx-auto" /><span className="sr-only">Loading…</span><div className="shimmer" /><div className="shimmer" /><div className="shimmer" /></div>

function Planned({ m }: { m: Module }) {
  return (
    <>
      <Heading title={m.label} sub={m.summary} />
      <div className="card">
        <p className="mb-3 inline-block rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs text-amber-200">Not built yet · Phase {m.phase}</p>
        <ul className="list-disc space-y-1 pl-5 text-slate-300">{m.planned!.map(x => <li key={x}>{x}</li>)}</ul>
        {m.needs && <p className="mt-4 text-sm text-slate-400">Requires: {m.needs}</p>}
      </div>
    </>
  )
}

export default function App() {
  const [path, setPath] = useState(route)
  const [settings, setSettings] = useState(loadSettings)
  const [more, setMore] = useState(false)
  const [install, setInstall] = useState<InstallEvent>()
  useEffect(() => {
    const onHash = () => { setPath(route()); setMore(false); window.scrollTo(0, 0) }
    const onInstall = (e: globalThis.Event) => { e.preventDefault(); setInstall(e as InstallEvent) }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('beforeinstallprompt', onInstall)
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener('beforeinstallprompt', onInstall) }
  }, [])

  // Signed-in people are synced when the app opens and when they leave it.
  useEffect(() => {
    const run = () => { if (maybeSignedIn()) sync().catch(() => { /* the Account page reports problems */ }) }
    const hidden = () => { if (document.visibilityState === 'hidden') setTimeout(run, 500) }
    run()
    document.addEventListener('visibilitychange', hidden)
    return () => document.removeEventListener('visibilitychange', hidden)
  }, [])

  const id = path.match(/^\/projects\/([\w-]+)$/)?.[1]
  const videoId = path.match(/^\/video\/([\w-]+)$/)?.[1]
  const module = MODULES.find(m => m.path === path)
  const page = videoId ? <VideoStudio key={videoId} id={videoId} />
    : path === '/video' ? <VideoHome />
    : id && id !== 'new' ? <ProjectPage key={id} id={id} />
    : path === '/projects' || id === 'new' ? <Projects key={id ?? 'list'} creating={id === 'new'} />
    : path === '/image' ? <ImageStudio />
    : path === '/audio' ? <AudioStudio />
    : path === '/writing' ? <WritingStudio />
    : path === '/documents' ? <Documents />
    : path === '/social' ? <Social />
    : path === '/marketing' ? <Marketing />
    : path === '/dashboard' ? <Dashboard name={settings.displayName} />
    : path === '/agent' ? <div className="flex h-[calc(100dvh-11rem)] min-h-[26rem] flex-col"><Heading title="AI Agent" sub="Daniel plans and drafts. You approve before anything is saved." /><Chat /></div>
    : path === '/templates' ? <Templates />
    : path === '/brand' ? <BrandKit />
    : path === '/links' ? <Links />
    : path === '/pro' ? <Pro />
    : path === '/sales' ? <Sales />
    : path === '/tools' ? <Tools />
    : path === '/replies' ? <Replies />
    : path === '/library' ? <LibraryPage />
    : path === '/account' ? <Account />
    : path === '/privacy' ? <Privacy />
    : path === '/settings' ? <SettingsPage settings={settings} onChange={setSettings} />
    : module?.phase ? <Planned m={module} />
    : <><Heading title="Page not found" /><a className="btn" href="#/dashboard">Go to dashboard</a></>

  const token = path.match(/^\/share\/([0-9a-f-]{36})$/i)?.[1]
  if (token) return <div className={settings.calm ? 'calm' : ''}><LoadGuard><Suspense fallback={<Loading />}><SharePage key={token} token={token} /></Suspense></LoadGuard></div>

  if (path === '/') return <div className={settings.calm ? 'calm' : ''}><Home /><Daniel raised={false} /></div>

  const tabs = ['/dashboard', '/projects', '/library'].map(p => MODULES.find(m => m.path === p)!)
  return (
    <div className={settings.calm ? 'calm' : ''}>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col gap-0.5 overflow-y-auto border-r border-white/10 bg-ink/80 p-3 lg:flex">
        <a href="#/" className="mb-3 px-3 py-2 text-lg font-extrabold tracking-wide">CREATOR<span className="text-violet-400">X</span> AI</a>
        {MODULES.map(m => <NavLink key={m.path} m={m} path={path} />)}
      </aside>
      <div className="lg:pl-60">
        <header className="flex items-center justify-between gap-3 px-4 py-3">
          <a href="#/" className="font-extrabold tracking-wide lg:invisible">CREATOR<span className="text-violet-400">X</span> AI</a>
          {install && <button className="btn" onClick={() => { void install.prompt(); setInstall(undefined) }}>Install app</button>}
        </header>
        <main key={path} className="fade mx-auto max-w-5xl px-4 pb-28 lg:pb-10"><LoadGuard><Suspense fallback={<Loading />}>{page}</Suspense></LoadGuard></main>
      </div>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-white/10 bg-ink/95 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tabs.map(m => <a key={m.path} href={'#' + m.path} className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${path.startsWith(m.path) ? 'text-violet-300' : 'text-slate-400'}`}><m.icon size={21} />{m.label}</a>)}
        <button className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 text-xs text-slate-400" onClick={() => setMore(true)}><Menu size={21} />More</button>
      </nav>
      {path !== '/agent' && <Daniel raised />}
      {more && <Modal title="All areas" onClose={() => setMore(false)}>
        <div className="grid grid-cols-1 gap-1">{MODULES.map(m => <NavLink key={m.path} m={m} path={path} onClick={() => setMore(false)} />)}</div>
      </Modal>}
    </div>
  )
}
