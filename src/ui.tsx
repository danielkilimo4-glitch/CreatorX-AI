import { useEffect, useRef, type ReactNode } from 'react'

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal?.() }, [])
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}
      className="m-auto max-h-[90dvh] w-[min(34rem,94vw)] rounded-2xl border border-white/10 bg-panel p-5 text-slate-100 backdrop:bg-black/70">
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold break-words">{title}</h2>
        <button className="btn" onClick={onClose}>Close</button>
      </div>
      {children}
    </dialog>
  )
}

export function Confirm({ title, message, action, onConfirm, onClose }: { title: string; message: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="mb-4 text-slate-300">{message}</p>
      <button className="btn btn-danger w-full" onClick={onConfirm}>{action}</button>
    </Modal>
  )
}

export const Heading = ({ title, sub }: { title: string; sub?: string }) => (
  <header className="mb-5">
    <h1 className="text-2xl font-bold tracking-tight break-words">{title}</h1>
    {sub && <p className="mt-1 text-slate-400">{sub}</p>}
  </header>
)
export const ErrorNote = ({ text }: { text: string }) => text
  ? <p role="alert" className="my-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm whitespace-pre-line text-rose-200">{text}</p> : null
export const when = (t: number) => new Date(t).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
export const message = (e: unknown) =>
  e instanceof DOMException && e.name === 'QuotaExceededError' ? 'Your device is out of storage space.' : e instanceof Error ? e.message : 'Something went wrong.'
