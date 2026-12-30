import { useEffect, useState } from 'react'
import { deleteEverything, usedBytes } from '../lib/db'
import { clearSettings, loadSettings, saveSettings, type Settings } from '../lib/settings'
import { currentPlan, formatBytes } from '../lib/plans'
import { Heading, Confirm, ErrorNote, message } from '../ui'
import { createBackup, restoreBackup } from '../lib/backup'
import { signOut } from '../lib/cloud'
import { clearBrand } from '../lib/brand'
import { download } from '../lib/zip'
import { today } from '../lib/business'

export default function SettingsPage({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const [form, setForm] = useState(settings)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [used, setUsed] = useState(0)
  const [persisted, setPersisted] = useState<boolean>()
  const [confirm, setConfirm] = useState(false)
  const [backup, setBackup] = useState('')
  const [working, setWorking] = useState(false)
  async function work(fn: () => Promise<string>) {
    setWorking(true); setError(''); setBackup('Working…')
    try { setBackup(await fn()) } catch (e) { setBackup(''); setError(message(e)) } finally { setWorking(false) }
  }
  useEffect(() => {
    usedBytes().then(setUsed).catch(e => setError(message(e)))
    navigator.storage?.persisted?.().then(setPersisted).catch(() => {})
  }, [])
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => { setForm({ ...form, [k]: v }); setStatus('') }

  return (
    <>
      <Heading title="Settings" />
      <form className="card space-y-3" onSubmit={e => {
        e.preventDefault()
        const relabel = form.ui !== settings.ui
        if (saveSettings(form)) { if (relabel) return location.reload(); onChange(form); setStatus('Settings saved.'); setError('') }
        else setError('This browser is blocking storage, so settings can’t be saved.')
      }}>
        <label className="block text-sm">Your name<input className="field mt-1" maxLength={60} value={form.displayName} onChange={e => set('displayName', e.target.value)} /></label>
        <label className="block text-sm">Business or brand<input className="field mt-1" maxLength={80} value={form.business} onChange={e => set('business', e.target.value)} /></label>
        <label className="block text-sm">Preferred content language<select className="field mt-1" value={form.language} onChange={e => set('language', e.target.value as Settings['language'])}><option>English</option><option>Kiswahili</option></select></label>
        <label className="block text-sm">App language<select className="field mt-1" data-testid="ui-language" value={form.ui} onChange={e => set('ui', e.target.value as Settings['ui'])}><option value="en">English</option><option value="sw">Kiswahili</option></select></label>
        <p className="text-xs text-slate-500">Menus and main buttons change to Kiswahili. Some longer messages stay in English.</p>
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-violet-500" checked={form.calm} onChange={e => set('calm', e.target.checked)} />Reduce animations</label>
        <button className="btn btn-primary">Save settings</button>
        {status && <p role="status" className="text-sm text-emerald-300">{status}</p>}
      </form>
      <ErrorNote text={error} />

      <section className="card mt-4 text-sm">
        <h2 className="mb-2 text-base font-semibold">Plan and usage</h2>
        <p>{currentPlan.name} plan: {formatBytes(used)} of {currentPlan.storageMB} MB, {currentPlan.maxFileMB} MB per file, {currentPlan.maxProjects} projects.</p>
        <p className="mt-1 text-slate-400">Paid plans and payments are not available.</p>
        {persisted !== undefined && <p className="mt-3">{persisted ? 'Storage is protected from automatic cleanup.' : 'Your browser may clear app data if the phone runs low on space.'}</p>}
        {persisted === false && <button className="btn mt-2" onClick={async () => {
          const ok = await navigator.storage.persist().catch(() => false)
          setPersisted(ok); if (!ok) setError('The browser declined. Installing the app to your home screen may help. Keep ZIP exports of important projects.')
        }}>Protect my data</button>}
      </section>

      <section className="card mt-4 text-sm">
        <h2 className="mb-2 text-base font-semibold">Backup</h2>
        <p className="mb-3 text-slate-300">Save all your work to one file, or bring it into another phone or browser. Restoring never overwrites existing projects.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-primary" disabled={working} onClick={() => work(async () => { download(await createBackup(), `creatorx-backup-${today()}.zip`); return 'Backup downloaded. Keep it somewhere safe.' })}>Back up</button>
          <label className={`btn ${working ? 'pointer-events-none opacity-50' : ''}`}>Restore<input type="file" accept=".zip,application/zip" className="sr-only" aria-label="Restore backup" onChange={e => {
            const file = e.target.files?.[0]; e.target.value = ''
            if (file) void work(async () => {
              const r = await restoreBackup(file)
              const s = loadSettings(); setForm(s); onChange(s); setUsed(await usedBytes())
              if (r.problems.length) setError(r.problems.join('\n'))
              return `Restored ${r.added} project(s). ${r.skipped} already here.`
            })
          }} /></label>
        </div>
        {backup && <p role="status" className="mt-2 text-emerald-300">{backup}</p>}
      </section>

      <section className="card mt-4 text-sm">
        <h2 className="mb-2 text-base font-semibold">Privacy</h2>
        <p className="text-slate-300">Projects, files, settings and your chat with Daniel are saved in this browser. If you sign in, projects (not media files or video edits) are also copied to our cloud database. Deleting data here signs you out but keeps the cloud copy; delete that on the Account page. When you use AI, the text you send (chat messages, writing details, voiceover scripts, picture descriptions) goes through our server to an AI provider (Groq by default). Auto subtitles send the sound of your clips, only after you agree. Our server does not store or log that content; the provider has its own privacy terms. Videos and images are not uploaded. <a className="underline" href="#/privacy">Read the privacy and terms page.</a> Anyone who can use this browser can see them. Clearing browser data deletes them.</p>
        <button className="btn btn-danger mt-3" onClick={() => setConfirm(true)}>Delete all my data</button>
      </section>
      {confirm && <Confirm title="Delete all data?" message="Every project, file, draft and setting on this device will be permanently removed." action="Delete everything" onClose={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false)
          try { await signOut(); await deleteEverything(); localStorage.removeItem('creatorx.daniel'); clearSettings(); clearBrand(); const s = loadSettings(); setForm(s); onChange(s); setUsed(0); setStatus('All data deleted.') }
          catch (e) { setError(message(e)) }
        }} />}
    </>
  )
}
