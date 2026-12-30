import { useState } from 'react'
import { write } from '../lib/ai'
import { loadSettings } from '../lib/settings'
import { campaignPosts, readPlan, money, PLATFORMS, today, type Campaign, type Post } from '../lib/business'
import { saveData, getProject, uid } from '../lib/db'
import { makePdf } from '../lib/pdf'
import { Studio, Output, useProjectData, fileStem, type StudioProps } from '../studio'
import { ErrorNote, message } from '../ui'

const QUESTIONS = [['goal', 'Goal', 'e.g. 30 orders this month'], ['audience', 'Ideal customer', 'Age, place, what they care about, where they spend time'], ['offer', 'Offer', 'What you sell and why now'], ['message', 'Key message', 'One sentence people should remember']] as const

function Editor({ project, refresh }: StudioProps) {
  const [c, setC, saveError] = useProjectData<Campaign>(project, 'campaign', () => ({ name: '', goal: '', audience: '', offer: '', message: '', channels: ['Instagram'], budget: 0, start: today(), end: new Date(Date.now() + 13 * 86_400_000).toLocaleDateString('en-CA') }))
  const [out, setOut] = useState<{ blob: Blob; name: string }>()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [writing, setWriting] = useState(false)
  const [language, setLanguage] = useState<string>(() => loadSettings().language)
  const set = (p: Partial<Campaign>) => { setC(v => ({ ...v, ...p })); setOut(undefined); setStatus(''); setError('') }
  const valid = () => !c.name.trim() || !c.channels.length ? 'Add a campaign name and at least one channel.' : !c.start || !c.end || c.end < c.start ? 'The end date must be on or after the start date.' : ''
  async function act(fn: () => Promise<void>) {
    const problem = valid()
    if (problem) return setError(problem)
    try { setError(''); await fn() } catch (e) { setError(message(e)) }
  }
  const planWithAi = () => act(async () => {
    if (!c.offer.trim()) return setError('Write what you sell in the Offer box first.')
    setStatus(''); setWriting(true)
    try {
      const plan = readPlan(await write({ kind: 'campaign', topic: c.name, platform: c.channels.join(', '), language,
        text: `Offer: ${c.offer}\nGoal: ${c.goal || 'suggest one'}\nIdeal customer: ${c.audience || 'suggest one'}\nKey message: ${c.message || 'suggest one'}\nDates: ${c.start} to ${c.end}` }), c.channels)
      // What you typed stays; the AI only fills the empty boxes.
      setC(v => ({ ...v, goal: v.goal || plan.goal, audience: v.audience || plan.audience, message: v.message || plan.message, ideas: plan.ideas })); setOut(undefined)
      setStatus(`${plan.ideas.length} post ideas are ready below. Check them, then add them to your calendar.`)
    } finally { setWriting(false) }
  })
  return (
    <div className="card space-y-3 text-sm">
      <label className="block">Campaign name<input className="field mt-1" value={c.name} onChange={e => set({ name: e.target.value })} /></label>
      {QUESTIONS.map(([k, label, hint]) => <label key={k} className="block">{label}<textarea className="field mt-1" rows={2} placeholder={hint} value={c[k]} onChange={e => set({ [k]: e.target.value })} /></label>)}
      <fieldset><legend className="mb-1">Channels</legend><div className="grid grid-cols-2">{PLATFORMS.map(p => <label key={p} className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-violet-500" checked={c.channels.includes(p)} onChange={e => set({ channels: e.target.checked ? [...c.channels, p] : c.channels.filter(x => x !== p) })} />{p}</label>)}</div></fieldset>
      <label className="block">Budget (KES)<input type="number" min="0" className="field mt-1" value={c.budget || ''} onChange={e => set({ budget: Math.max(0, Number(e.target.value) || 0) })} /></label>
      <div className="grid grid-cols-2 gap-2">{(['start', 'end'] as const).map(k => <label key={k} className="capitalize">{k}<input type="date" className="field mt-1" value={c[k]} onChange={e => set({ [k]: e.target.value })} /></label>)}</div>
      <label className="block">AI language<select className="field mt-1" value={language} onChange={e => setLanguage(e.target.value)}><option>English</option><option>Kiswahili</option></select></label>
      <button type="button" className="btn btn-primary w-full" disabled={writing} onClick={planWithAi}>{writing ? 'Planning… (first time can take a minute)' : 'Plan it with AI'}</button>
      <p className="text-xs text-slate-500">Fill in the name and offer first. These details are sent to the AI provider.</p>
      {status && <p role="status" className="text-emerald-300">{status}</p>}
      <ErrorNote text={error || saveError} />
      {!!c.ideas?.length && <section aria-label="Post ideas" className="space-y-2">{c.ideas.map((p, i) => <div key={i} className="rounded-xl border border-white/10 p-3"><p className="text-xs font-semibold text-violet-300">{p.platform}</p>{p.shoot && <p className="mb-1 text-slate-400">What to film: {p.shoot}</p>}<p className="whitespace-pre-line">{p.caption}</p><p className="text-slate-400">{p.hashtags}</p></div>)}</section>}
      <button type="button" className="btn w-full" onClick={() => act(async () => {
        const blob = await makePdf([{ text: c.name, bold: true, size: 20, gap: 12 }, ...QUESTIONS.flatMap(([k, label]) => [{ text: label, bold: true }, { text: c[k] || '-', gap: 8 }]),
          { text: 'Channels', bold: true }, { text: c.channels.join(', '), gap: 8 }, { text: `Budget: ${money(c.budget)}` }, { text: `Dates: ${c.start} to ${c.end}`, gap: 8 },
          ...(c.ideas?.length ? [{ text: 'Post ideas', bold: true }, ...c.ideas.map(p => ({ text: `${p.platform}: ${p.shoot ? `(What to film: ${p.shoot}) ` : ''}${p.caption} ${p.hashtags}`, gap: 8 }))] : [])])
        setOut({ blob, name: `${fileStem(c.name)}-plan.pdf` })
      })}>Create plan PDF</button>
      <button type="button" className="btn w-full" onClick={() => act(async () => {
        const existing = ((await getProject(project.id))?.data?.posts as Post[] | undefined) ?? []
        // Tapping twice must not fill the calendar with copies.
        const added = campaignPosts(c, uid).filter(n => !existing.some(p => p.platform === n.platform && p.caption === n.caption))
        await saveData(project.id, 'posts', [...existing, ...added])
        setStatus(added.length ? `Added ${added.length} post idea(s) to your content calendar.` : 'These are already in your content calendar.')
      })}>Add to content calendar</button>
      <a className="btn w-full" href="#/social" onClick={() => { try { localStorage.setItem('creatorx.last.social', project.id) } catch { /* storage blocked */ } }}>Open content calendar</a>
      {out && <Output {...out} project={project} refresh={refresh} />}
      <p className="text-xs text-slate-500">Competitor research and auto-posting aren’t connected.</p>
    </div>
  )
}
export default () => <Studio title="Marketing" sub="Plan a campaign from goal to calendar." type="marketing">{p => <Editor {...p} />}</Studio>
