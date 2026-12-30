import type { ReactNode } from 'react'
import { Star } from 'lucide-react'
import { useAccess } from './lib/plan'

export default function ProGate({ name, children }: { name: string; children: ReactNode }) {
  const access = useAccess()
  if (access === 'locked') return <div className="card space-y-2 text-sm">
    <p className="flex items-center gap-2 font-semibold"><Star size={16} className="text-amber-300" />{name} is a Pro feature</p>
    <a className="btn btn-primary w-full" href="#/pro">See CreatorX Pro</a>
  </div>
  return <>
    <p className="mb-1 flex items-center gap-1 text-xs text-amber-200"><Star size={12} />{access === 'pro' ? 'Pro' : 'Pro · free during launch'}</p>
    {children}
  </>
}
