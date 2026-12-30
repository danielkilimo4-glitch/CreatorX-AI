/** Accounts and cloud saving (Supabase). The key below is public by design: row level security
 *  in the database lets each signed-in person reach only their own rows. */
import type { SupabaseClient } from '@supabase/supabase-js'
import { listProjects, putProject } from './db'
import { fromRow, plan, type Row } from './sync'

declare const __SUPABASE_URL__: string
const KEY = 'sb_publishable_YevBiH3Fmt-qgsD7O2BbvQ_7xqu9OSD'
const SESSION = 'creatorx.auth', OWNER = 'creatorx.cloudOwner', DELETED = 'creatorx.deleted', LAST = 'creatorx.lastSync'

const read = (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } }
const write = (k: string, v: string) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch { /* storage blocked */ } }
/** True when someone has signed in here; avoids downloading the account code for everyone else. */
export const maybeSignedIn = () => !!read(SESSION)
export const lastSync = () => Number(read(LAST)) || 0

let client: Promise<SupabaseClient> | undefined
export function supabase() {
  return (client ??= import('@supabase/supabase-js').then(m => m.createClient(__SUPABASE_URL__, KEY, { auth: { storageKey: SESSION, detectSessionInUrl: false } })))
}
export function fail(error: { message: string } | null) {
  if (!error) return
  if (/fetch/i.test(error.message)) throw new Error('Couldn’t reach the account server. Check your internet.')
  throw new Error(error.message)
}

export async function accessToken() {
  if (!maybeSignedIn()) return
  return (await (await supabase()).auth.getSession()).data.session?.access_token
}

export async function currentUser() {
  const { data } = await (await supabase()).auth.getSession()
  return data.session?.user
}

/** New accounts only work when email confirmation is off, because no email sender is set up. */
export async function signUpOpen() {
  try {
    const res = await fetch(`${__SUPABASE_URL__}/auth/v1/settings`, { headers: { apikey: KEY } })
    const s = await res.json()
    return !s.disable_signup && !!s.mailer_autoconfirm
  } catch { return false }
}

export async function signUp(email: string, password: string) {
  const { data, error } = await (await supabase()).auth.signUp({ email, password })
  fail(error)
  if (!data.session) throw new Error('Sign-up isn’t fully open yet. Please try again later.')
}
export async function signIn(email: string, password: string) {
  fail((await (await supabase()).auth.signInWithPassword({ email, password })).error)
}
export async function signOut() {
  if (maybeSignedIn()) await (await supabase()).auth.signOut({ scope: 'local' })
  write(SESSION, ''); write(LAST, '')
}
export async function deleteAccount() {
  fail((await (await supabase()).rpc('delete_my_account')).error)
  write(OWNER, ''); write(DELETED, '')
  await signOut()
}

/** Remembers a local deletion so the cloud copy is removed on the next sync. */
export function forget(id: string) {
  if (!read(OWNER)) return
  write(DELETED, JSON.stringify([...deletedIds(), id].slice(-200)))
}
function deletedIds(): string[] {
  try { return JSON.parse(read(DELETED)) || [] } catch { return [] }
}

export class OtherAccount extends Error {
  constructor() { super('The work on this phone was last synced to a different account.') }
}

let running: Promise<{ sent: number; received: number; tooBig: string[] }> | undefined
/** `claim` confirms that the work on this device belongs to the signed-in account. */
export function sync(claim = false) {
  return (running ??= run(claim).finally(() => { running = undefined }))
}
async function run(claim: boolean) {
  const db = await supabase(), user = await currentUser()
  if (!user) throw new Error('Sign in first.')
  const owner = read(OWNER), local = await listProjects()
  if (owner && owner !== user.id) {
    if (local.length && !claim) throw new OtherAccount()
    write(DELETED, '')
  }
  const { data, error } = await db.from('cloud_projects').select('id,name,type,content,created_at,updated_at,deleted')
  fail(error)
  const gone = deletedIds(), steps = plan(local, data as Row[], gone)
  write(OWNER, user.id)
  if (steps.push.length) fail((await db.from('cloud_projects').upsert(steps.push.map(r => ({ ...r, user_id: user.id })), { onConflict: 'user_id,id' })).error)
  for (const id of steps.remove) fail((await db.from('cloud_projects').update({ deleted: true, content: {}, updated_at: Date.now() }).eq('id', id)).error)
  for (const row of steps.pull) await putProject(fromRow(row, local.find(p => p.id === row.id)))
  write(DELETED, JSON.stringify(deletedIds().filter(id => !gone.includes(id))))
  write(LAST, String(Date.now()))
  return { sent: steps.push.length + steps.remove.length, received: steps.pull.length, tooBig: steps.tooBig }
}
