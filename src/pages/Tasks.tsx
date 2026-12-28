import { useState } from 'react'
import { uid } from '../lib/db'
import { today } from '../lib/business'
import { makePdf } from '../lib/pdf'
import { useProjectData, fileStem, Output, type StudioProps } from '../studio'
import { ErrorNote, message } from '../ui'

interface Task { id: string; title: string; due: string; done: boolean }

export function Tasks({ project }: StudioProps) {
  const [tasks, setTasks, error] = useProjectData<Task[]>(project, 'tasks', () => [])
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const sorted = [...tasks].sort((a, b) => Number(a.done) - Number(b.done) || (a.due || '9999').localeCompare(b.due || '9999'))
  return (
    <div className="card space-y-3 text-sm">
      <form className="space-y-2" onSubmit={e => { e.preventDefault(); if (!title.trim()) return; setTasks(v => [...v, { id: uid(), title: title.trim(), due, done: false }]); setTitle(''); setDue('') }}>
        <input className="field" aria-label="New task" placeholder="What needs doing?" maxLength={200} value={title} onChange={e => setTitle(e.target.value)} />
        <div className="flex gap-2"><input type="date" className="field" aria-label="Due date" value={due} onChange={e => setDue(e.target.value)} /><button className="btn btn-primary shrink-0">Add task</button></div>
      </form>
      <ErrorNote text={error} />
      {!tasks.length && <p className="text-slate-400">No tasks yet.</p>}
      <ul>{sorted.map(t => <li key={t.id} className="flex items-center gap-3 border-t border-white/5 py-2">
        <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
          <input type="checkbox" className="size-5 shrink-0 accent-violet-500" checked={t.done} onChange={() => setTasks(v => v.map(x => x.id === t.id ? { ...x, done: !x.done } : x))} />
          <span className="min-w-0 break-words"><span className={t.done ? 'text-slate-500 line-through' : ''}>{t.title}</span>
            {t.due && <span className={`block text-xs ${!t.done && t.due < today() ? 'text-rose-300' : 'text-slate-500'}`}>Due {t.due}{!t.done && t.due < today() ? ' (overdue)' : ''}</span>}</span>
        </label>
        <button type="button" className="btn btn-danger" aria-label={`Remove ${t.title}`} onClick={() => setTasks(v => v.filter(x => x.id !== t.id))}>Remove</button>
      </li>)}</ul>
      <p className="text-xs text-slate-500">Due dates don’t send reminders.</p>
    </div>
  )
}

export function Notes({ project, refresh }: StudioProps) {
  const [note, setNote, saveError] = useProjectData(project, 'meeting', () => ({ title: '', date: today(), people: '', notes: '', actions: '' }))
  const [out, setOut] = useState<{ blob: Blob; name: string }>()
  const [error, setError] = useState('')
  const set = (p: Partial<typeof note>) => { setNote(v => ({ ...v, ...p })); setOut(undefined) }
  const area = (k: 'notes' | 'actions', label: string, rows: number) => <label className="block">{label}<textarea className="field mt-1" rows={rows} value={note[k]} onChange={e => set({ [k]: e.target.value })} /></label>
  return (
    <div className="card space-y-3 text-sm">
      <label className="block">Meeting title<input className="field mt-1" value={note.title} onChange={e => set({ title: e.target.value })} /></label>
      <label className="block">Date<input type="date" className="field mt-1" value={note.date} onChange={e => set({ date: e.target.value })} /></label>
      <label className="block">Who attended<input className="field mt-1" value={note.people} onChange={e => set({ people: e.target.value })} /></label>
      {area('notes', 'Notes', 6)}{area('actions', 'Action items', 3)}
      <button type="button" className="btn btn-primary w-full" disabled={!note.title.trim()} onClick={async () => {
        try {
          setError('')
          setOut({ blob: await makePdf([{ text: note.title, bold: true, size: 18, right: note.date, gap: 10 }, { text: `Attended: ${note.people || '-'}`, gap: 14 },
            { text: 'Notes', bold: true }, { text: note.notes, gap: 14 }, { text: 'Action items', bold: true }, { text: note.actions }]), name: `${fileStem(note.title)}.pdf` })
        } catch (e) { setError(message(e)) }
      }}>Create PDF</button>
      <ErrorNote text={error || saveError} />
      {out && <Output {...out} project={project} refresh={refresh} />}
    </div>
  )
}
