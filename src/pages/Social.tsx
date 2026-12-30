import { useState } from 'react'
import { write } from '../lib/ai'
import { loadSettings } from '../lib/settings'
import { PLATFORMS, toCsv, today, type Post } from '../lib/business'
import { uid } from '../lib/db'
import { download } from '../lib/zip'
import { Studio, useProjectData, fileStem, type StudioProps } from '../studio'
import { Confirm, ErrorNote, message } from '../ui'

function Editor({ project }: StudioProps) {
  const [posts, setPosts, saveError] = useProjectData<Post[]>(project, 'posts', () => [])
  const [remove, setRemove] = useState<string>()
  const [status, setStatus] = useState('')
  const set = (id: string, p: Partial<Post>) => setPosts(v => v.map(x => x.id === id ? { ...x, ...p } : x))
  const [writing, setWriting] = useState<string>()
  const [before, setBefore] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  async function improve(p: Post) {
    setError(''); setStatus(''); setWriting(p.id)
    try {
      const text = await write({ kind: `${p.platform} caption`, topic: p.caption.slice(0, 500), text: p.caption, platform: p.platform, tone: 'Friendly', language: loadSettings().language, length: 'Short' })
      setBefore(b => ({ ...b, [p.id]: p.caption })); set(p.id, { caption: text }); setStatus('Caption written. Check the facts before you post.')
    } catch (e) { setError(message(e)) } finally { setWriting(undefined) }
  }
  const sorted = [...posts].sort((a, b) => a.date.localeCompare(b.date))
  return (
    <div className="space-y-3 text-sm">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-primary" onClick={() => setPosts(v => [...v, { id: uid(), date: today(), platform: 'TikTok', caption: '', hashtags: '', status: 'Idea' }])}>Add post</button>
        <button type="button" className="btn" disabled={!posts.length} onClick={() => download(new Blob([toCsv([['Date', 'Platform', 'Status', 'Caption', 'Hashtags', 'What to film'], ...sorted.map(p => [p.date, p.platform, p.status, p.caption, p.hashtags, p.shoot ?? ''])])], { type: 'text/csv' }), `${fileStem(project.name)}-calendar.csv`)}>Export CSV</button>
      </div>
      <p className="text-slate-400">Type an idea and tap Write with AI (your idea is sent to the AI provider). Post from each app. Nothing is published or scheduled automatically.</p>
      <ErrorNote text={error || saveError} />
      {status && <p role="status" className="text-emerald-300">{status}</p>}
      {sorted.map((p, i) => <div key={p.id} className="card grid grid-cols-2 gap-2">
        <label>Date<input type="date" className="field" value={p.date} onChange={e => set(p.id, { date: e.target.value })} /></label>
        <label>Platform<select className="field" value={p.platform} onChange={e => set(p.id, { platform: e.target.value })}>{PLATFORMS.map(x => <option key={x}>{x}</option>)}</select></label>
        {p.shoot && <p className="col-span-2 text-slate-400">What to film: {p.shoot}</p>}
        <textarea className="field col-span-2" rows={3} aria-label={`Post ${i + 1} caption`} placeholder="Caption or idea" value={p.caption} onChange={e => set(p.id, { caption: e.target.value })} />
        <input className="field col-span-2" aria-label={`Post ${i + 1} hashtags`} placeholder="#hashtags" value={p.hashtags} onChange={e => set(p.id, { hashtags: e.target.value })} />
        <select className="field col-span-2" aria-label={`Post ${i + 1} status`} value={p.status} onChange={e => set(p.id, { status: e.target.value as Post['status'] })}><option>Idea</option><option>Draft</option><option>Ready</option><option value="Posted">Posted (marked by you)</option></select>
        <button type="button" className="btn btn-primary col-span-2" disabled={!!writing || !p.caption.trim()} onClick={() => improve(p)}>{writing === p.id ? 'Writing…' : 'Write with AI'}</button>
        {p.id in before && <button type="button" className="btn col-span-2" onClick={() => { set(p.id, { caption: before[p.id] }); setBefore(({ [p.id]: _, ...rest }) => rest) }}>Undo AI caption</button>}
        <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(`${p.caption}\n\n${p.hashtags}`.trim()).then(() => setStatus('Caption copied.')).catch(() => setStatus('Copying was blocked.'))}>Copy</button>
        <button type="button" className="btn btn-danger" onClick={() => setRemove(p.id)}>Delete</button>
      </div>)}
      {remove && <Confirm title="Delete post?" message="This removes it from the calendar." action="Delete post" onClose={() => setRemove(undefined)} onConfirm={() => { setPosts(v => v.filter(p => p.id !== remove)); setRemove(undefined) }} />}
    </div>
  )
}
export default () => <Studio title="Social Media" sub="Your content calendar." type="social">{p => <Editor {...p} />}</Studio>
