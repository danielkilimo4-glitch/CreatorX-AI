import { useState } from 'react'
import { write } from '../lib/ai'
import { message } from '../ui'
import { makePdf } from '../lib/pdf'
import { loadSettings } from '../lib/settings'
import { Studio, Output, useProjectData, fileStem, type StudioProps } from '../studio'
import { ErrorNote } from '../ui'

/** Blank structures to fill in. They are templates, not generated writing. */
const TEMPLATES: Record<string, string> = {
  'YouTube script': 'HOOK (first 5 seconds)\n\nINTRO\n\nPOINT 1\n\nPOINT 2\n\nPOINT 3\n\nCALL TO ACTION',
  'TikTok script': 'HOOK (first 2 seconds)\n\nSHOW / TELL\n\nPAYOFF\n\nCALL TO ACTION',
  'Instagram caption': 'First line that stops the scroll\n\nStory or value\n\nCall to action\n\nHashtags',
  'Facebook post': 'Opening question\n\nDetails\n\nOffer\n\nHow to order',
  'Blog article': 'TITLE\n\nIntroduction\n\nSection 1\n\nSection 2\n\nConclusion',
  'Product description': 'Product name\n\nWho it is for\n\nKey benefits\n\nDetails and price',
  'Advertising copy': 'HEADLINE\n\nProblem\n\nSolution\n\nOffer\n\nCall to action',
  'Business proposal': 'SUMMARY\n\nCLIENT NEED\n\nOUR SOLUTION\n\nTIMELINE\n\nPRICE\n\nNEXT STEPS',
  Email: 'Subject:\n\nHello ,\n\n\nRegards,',
  Story: 'Character\n\nWhat they want\n\nWhat gets in the way\n\nTurning point\n\nEnding',
  'Video description': 'Summary\n\nChapters\n\nLinks\n\nHashtags',
  'SEO page': 'Target keyword:\nPage title:\nMeta description:\n\nHeading\n\nContent\n\nFrequently asked questions',
}

function Editor({ project, refresh }: StudioProps) {
  const [doc, setDoc, saveError] = useProjectData(project, 'writing', () => ({ kind: 'TikTok script', topic: '', platform: '', audience: '', tone: 'Friendly', language: loadSettings().language as string, length: 'Short', text: '' }))
  const [status, setStatus] = useState('')
  const [out, setOut] = useState<{ blob: Blob; name: string }>()
  const [writing, setWriting] = useState(false)
  const [error, setError] = useState('')
  const set = (p: Partial<typeof doc>) => { setDoc(v => ({ ...v, ...p })); setOut(undefined); setStatus('') }
  const copy = (text: string, done: string) => navigator.clipboard.writeText(text).then(() => setStatus(done)).catch(() => setStatus('Copying was blocked. Select the text and copy it.'))
  const field = (k: 'topic' | 'platform' | 'audience', label: string) => <label>{label}<input className="field mt-1" value={doc[k]} onChange={e => set({ [k]: e.target.value })} /></label>
  const words = doc.text.trim() ? doc.text.trim().split(/\s+/).length : 0
  const name = fileStem(doc.topic || doc.kind)
  return (
    <div className="space-y-4">
      <section className="card grid grid-cols-2 gap-3 text-sm">
        <label className="col-span-2">What are you writing?<select className="field mt-1" value={doc.kind} onChange={e => set({ kind: e.target.value })}>{Object.keys(TEMPLATES).map(k => <option key={k}>{k}</option>)}</select></label>
        <div className="col-span-2">{field('topic', 'Topic')}</div>
        {field('platform', 'Platform')}{field('audience', 'Audience')}
        <label>Tone<select className="field mt-1" value={doc.tone} onChange={e => set({ tone: e.target.value })}>{['Friendly', 'Professional', 'Bold', 'Funny', 'Inspiring'].map(t => <option key={t}>{t}</option>)}</select></label>
        <label>Length<select className="field mt-1" value={doc.length} onChange={e => set({ length: e.target.value })}>{['Short', 'Medium', 'Long'].map(t => <option key={t}>{t}</option>)}</select></label>
        <label className="col-span-2">Language<select className="field mt-1" value={doc.language} onChange={e => set({ language: e.target.value })}><option>English</option><option>Kiswahili</option></select></label>
        <button type="button" className="btn btn-primary col-span-2" disabled={writing || !doc.topic.trim()} onClick={async () => {
          setError(''); setStatus(''); setWriting(true)
          try {
            const text = await write({ kind: doc.kind, topic: doc.topic, platform: doc.platform, audience: doc.audience, tone: doc.tone, language: doc.language, length: doc.length, text: doc.text })
            // Keep the old words: the draft goes underneath.
            setDoc(v => ({ ...v, text: (v.text ? v.text + '\n\n--- AI draft ---\n' : '') + text })); setOut(undefined); setStatus('AI draft added. Check the facts before you use it.')
          } catch (e) { setError(message(e)) } finally { setWriting(false) }
        }}>{writing ? 'Writing… (first time can take a minute)' : 'Write with AI'}</button>
        <p className="col-span-2 text-xs text-slate-500">Add a topic first. Your details and any text below are sent to the AI provider.</p>
        {error && <div className="col-span-2"><ErrorNote text={error} /></div>}
        <button type="button" className="btn" onClick={() => set({ text: (doc.text ? doc.text + '\n\n' : '') + TEMPLATES[doc.kind] })}>Insert outline</button>
        <button type="button" className="btn" onClick={() => copy(`Write a ${doc.length.toLowerCase()} ${doc.kind} in ${doc.language}. Topic: ${doc.topic || '(add topic)'}. Platform: ${doc.platform || 'any'}. Audience: ${doc.audience || 'general'}. Tone: ${doc.tone}. Don't invent facts, prices or statistics.`, 'Brief copied. Paste it into an AI assistant, then paste the result here.')}>Copy AI brief</button>
      </section>
      <section className="card">
        <textarea className="field min-h-72" aria-label="Your text" placeholder="Write here…" value={doc.text} onChange={e => set({ text: e.target.value })} />
        <p className="my-2 text-xs text-slate-400">{words} words. Saved automatically.</p>
        {status && <p role="status" className="mb-2 text-sm text-emerald-300">{status}</p>}
        <ErrorNote text={saveError} />
        <div className="grid grid-cols-3 gap-2">
          <button type="button" className="btn" disabled={!doc.text} onClick={() => copy(doc.text, 'Text copied.')}>Copy</button>
          <button type="button" className="btn" disabled={!doc.text} onClick={() => setOut({ blob: new Blob([doc.text], { type: 'text/plain' }), name: `${name}.txt` })}>Text file</button>
          <button type="button" className="btn" disabled={!doc.text} onClick={async () => setOut({ blob: await makePdf([{ text: doc.text }]), name: `${name}.pdf` })}>PDF</button>
        </div>
        {out && <Output {...out} project={project} refresh={refresh} />}
      </section>
    </div>
  )
}
export default () => <Studio title="Writing Studio" sub="Scripts, captions, emails and proposals." type="writing">{p => <Editor {...p} />}</Studio>
