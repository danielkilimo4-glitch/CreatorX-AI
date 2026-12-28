import { useState } from 'react'
import { campaignPosts, money, PLATFORMS, today, type Campaign, type Post } from '../lib/business'
import { saveData, getProject, uid } from '../lib/db'
import { makePdf } from '../lib/pdf'
import { Studio, Output, useProjectData, fileStem, type StudioProps } from '../studio'
import { ErrorNote, message } from '../ui'

const QUESTIONS = [['goal', 'Goal', 'e.g. 30 orders this month'], ['audience', 'Ideal customer', 'Age, place, what they care about, where they spend time'], ['offer', 'Offer', 'What you sell and why now'], ['message', 'Key message', 'One sentence people should remember']] as const

function Editor({ project, refresh }: StudioProps) {
  const [c, setC, saveError] = useProjectData<Campaign>(project, 'campaign', () => ({ name: '', goal: '', audience: '', offer: '', message: '', channels: ['Instagram'], budget: 0, start: today(), end: today() }))
  const [out, setOut] = useState<{ blob: Blob; name: string }>()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const set = (p: Partial<Campaign>) => { setC(v => ({ ...v, ...p })); setOut(undefined); setStatus(''); setError('') }
  const valid = () => !c.name.trim() || !c.channels.length ? 'Add a campaign name and at least one channel.' : !c.start || !c.end || c.end < c.start ? 'The end date must be on or after the start date.' : ''
  async function act(fn: () => Promise<void>) {
    const problem = valid()
    if (problem) return setError(problem)
    try { setError(''); await fn() } catch (e) { setError(message(e)) }
  }
  return (
    <div className="card space-y-3 text-sm">
      <label className="block">Campaign name<input className="field mt-1" value={c.name} onChange={e => set({ name: e.target.value })} /></label>
      {QUESTIONS.map(([k, label, hint]) => <label key={k} className="block">{label}<textarea className="field mt-1" rows={2} placeholder={hint} value={c[k]} onChange={e => set({ [k]: e.target.value })} /></label>)}
      <fieldset><legend className="mb-1">Channels</legend><div className="grid grid-cols-2">{PLATFORMS.map(p => <label key={p} className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-violet-500" checked={c.channels.includes(p)} onChange={e => set({ channels: e.target.checked ? [...c.channels, p] : c.channels.filter(x => x !== p) })} />{p}</label>)}</div></fieldset>
      <label className="block">Budget (KES)<input type="number" min="0" className="field mt-1" value={c.budget || ''} onChange={e => set({ budget: Math.max(0, Number(e.target.value) || 0) })} /></label>
      <div className="grid grid-cols-2 gap-2">{(['start', 'end'] as const).map(k => <label key={k} className="capitalize">{k}<input type="date" className="field mt-1" value={c[k]} onChange={e => set({ [k]: e.target.value })} /></label>)}</div>
      <button type="button" className="btn btn-primary w-full" onClick={() => act(async () => {
        const blob = await makePdf([{ text: c.name, bold: true, size: 20, gap: 12 }, ...QUESTIONS.flatMap(([k, label]) => [{ text: label, bold: true }, { text: c[k] || '-', gap: 8 }]),
          { text: 'Channels', bold: true }, { text: c.channels.join(', '), gap: 8 }, { text: `Budget: ${money(c.budget)}` }, { text: `Dates: ${c.start} to ${c.end}` }])
        setOut({ blob, name: `${fileStem(c.name)}-plan.pdf` })
      })}>Create plan PDF</button>
      <button type="button" className="btn w-full" onClick={() => act(async () => {
        const existing = ((await getProject(project.id))?.data?.posts as Post[] | undefined) ?? []
        await saveData(project.id, 'posts', [...existing, ...campaignPosts(c, uid)])
        setStatus(`Added ${c.channels.length} post idea(s) to this project’s content calendar.`)
      })}>Add to content calendar</button>
      {status && <p role="status" className="text-emerald-300">{status}</p>}
      <ErrorNote text={error || saveError} />
      {out && <Output {...out} project={project} refresh={refresh} />}
      <p className="text-xs text-slate-500">You write the strategy here. AI suggestions and competitor research aren’t connected.</p>
    </div>
  )
}
export default () => <Studio title="Marketing" sub="Plan a campaign from goal to calendar." type="marketing">{p => <Editor {...p} />}</Studio>
