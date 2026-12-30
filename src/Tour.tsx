import { useState } from 'react'

const STEPS = [
  { title: '1. Set up your brand', text: 'Add your logo, colours and phone number once.', href: '#/brand', button: 'Open Brand Kit' },
  { title: '2. Start from a template', text: 'Pick a poster, video or caption and change the words.', href: '#/templates', button: 'Browse templates' },
  { title: '3. Ask Daniel', text: 'Tap the Daniel button and say what you need. You approve before anything is saved.', href: '#/agent', button: 'Chat with him' },
]
const KEY = 'creatorx.tour'

/** A short welcome on the dashboard. It never blocks the page and stays closed once closed. */
export default function Tour() {
  const [open, setOpen] = useState(() => { try { return !localStorage.getItem(KEY) } catch { return false } })
  const [i, setI] = useState(0)
  if (!open) return null
  const close = () => { setOpen(false); try { localStorage.setItem(KEY, '1') } catch { /* storage blocked */ } }
  const s = STEPS[i]
  return (
    <section aria-label="Getting started" className="card fade mb-4 border-violet-500/50">
      <p className="text-xs text-violet-300">Getting started · {i + 1} of {STEPS.length}</p>
      <h2 className="mt-1 font-semibold">{s.title}</h2>
      <p className="text-sm text-slate-300">{s.text}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <a className="btn btn-primary col-span-2" href={s.href}>{s.button}</a>
        <button type="button" className="btn" onClick={close}>Close</button>
        <button type="button" className="btn" onClick={() => (i + 1 < STEPS.length ? setI(i + 1) : close())}>{i + 1 < STEPS.length ? 'Next' : 'Done'}</button>
      </div>
    </section>
  )
}
