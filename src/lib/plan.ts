/** Pro features stay open to everyone until real payments are switched on; then they need Pro. */
import { useEffect, useState } from 'react'
import { maybeSignedIn } from './cloud'
import { payStatus } from './pay'
declare const __AI_URL__: string

export type Access = 'launch' | 'pro' | 'locked'
let cached: Promise<Access> | undefined
async function find(): Promise<Access> {
  const health = await fetch(__AI_URL__ + '/health', { signal: AbortSignal.timeout(80_000) }).then(r => r.json())
  if (health.pay !== 'live') return 'launch'
  return maybeSignedIn() && (await payStatus()).paidUntil > Date.now() ? 'pro' : 'locked'
}
/** If the server can't be reached, nothing is locked: the person's own work matters more. */
export function useAccess() {
  const [access, setAccess] = useState<Access>('launch')
  useEffect(() => { let live = true; (cached ??= find().catch(() => { cached = undefined; return 'launch' as const })).then(a => live && setAccess(a)); return () => { live = false } }, [])
  return access
}
export const forgetAccess = () => { cached = undefined }
