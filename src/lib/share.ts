/** Client approval links. Only the one poster or PDF the person chooses to send is uploaded.
 *  Clients need no account: two database functions let anyone holding the link view and answer it. */
import { fail, supabase } from './cloud'

export interface Share { token: string; title: string; status: 'waiting' | 'approved' | 'changes'; reply_name: string; reply_comment: string; created_at: string; expires_at: string }
export interface Shared { kind: 'image' | 'pdf'; title: string; summary: string; data: string; status: Share['status']; reply_name: string; reply_comment: string }
export const LIMIT = 900_000
export const STATUS = { waiting: 'Waiting for the client', approved: 'Approved', changes: 'Changes requested' }

export const linkFor = (token: string) => `${location.origin}${location.pathname}#/share/${token}`
export const canShare = (b: Blob) => b.type === 'application/pdf' || b.type.startsWith('image/')

const dataUrl = (b: Blob) => new Promise<string>((done, bad) => {
  const r = new FileReader()
  r.onload = () => done(r.result as string); r.onerror = () => bad(new Error('Couldn’t read the file.'))
  r.readAsDataURL(b)
})

/** Posters are shrunk to a JPEG small enough to store; PDFs are sent as they are. */
async function prepare(blob: Blob) {
  if (blob.type === 'application/pdf') return dataUrl(blob)
  const img = await createImageBitmap(blob), k = Math.min(1, 1400 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height)
  let out = ''
  for (const q of [0.88, 0.75, 0.6, 0.45]) if ((out = c.toDataURL('image/jpeg', q)).length <= LIMIT) break
  return out
}

export async function createShare(blob: Blob, title: string, summary = '') {
  const data = await prepare(blob)
  if (data.length > LIMIT) throw new Error('This file is too big to send as a link. Try one with fewer pages or a smaller logo.')
  const { data: row, error } = await (await supabase()).from('shares')
    .insert({ kind: blob.type === 'application/pdf' ? 'pdf' : 'image', title: title.slice(0, 120), summary: summary.slice(0, 3000), data }).select('token').single()
  fail(error)
  return linkFor((row as { token: string }).token)
}
export async function listShares() {
  const { data, error } = await (await supabase()).from('shares').select('token,title,status,reply_name,reply_comment,created_at,expires_at').order('created_at', { ascending: false })
  fail(error)
  return data as Share[]
}
export async function deleteShare(token: string) {
  fail((await (await supabase()).from('shares').delete().eq('token', token)).error)
}
export async function getShare(token: string) {
  const { data, error } = await (await supabase()).rpc('get_share', { share_token: token })
  fail(error)
  const s = (data as Shared[])[0]
  // Only ever show the two file types the app creates.
  return s && /^data:(image\/jpeg|application\/pdf);base64,/.test(s.data) ? s : undefined
}
export async function respondShare(token: string, answer: 'approved' | 'changes', who: string, note: string) {
  const { data, error } = await (await supabase()).rpc('respond_share', { share_token: token, answer, who, note })
  fail(error)
  if (!data) throw new Error('Your answer couldn’t be saved. The link may have expired or already been approved.')
}
