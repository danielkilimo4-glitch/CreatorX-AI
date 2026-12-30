export interface Item { description: string; qty: number; price: number }
export interface Invoice { kind: 'Invoice' | 'Quotation'; number: string; date: string; from: string; client: string; items: Item[]; vat: number; notes: string }
export interface Post { id: string; date: string; platform: string; caption: string; hashtags: string; shoot?: string; status: 'Idea' | 'Draft' | 'Ready' | 'Posted' }
export interface Campaign { name: string; goal: string; audience: string; offer: string; message: string; channels: string[]; budget: number; start: string; end: string; ideas?: Idea[] }
export interface Idea { platform: string; caption: string; hashtags: string; shoot?: string }

export const PLATFORMS = ['TikTok', 'Instagram', 'Facebook', 'YouTube', 'LinkedIn', 'X']
const cents = (n: number) => Math.round(n * 100) / 100
export function totals(items: Item[], vat: number) {
  const subtotal = cents(items.reduce((s, i) => s + cents(i.qty * i.price), 0))
  const tax = cents(subtotal * vat / 100)
  return { subtotal, tax, total: cents(subtotal + tax) }
}
export const money = (n: number) => 'KES ' + n.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const today = () => new Date().toLocaleDateString('en-CA')

/** Quotes every cell and neutralises spreadsheet formulas. */
export const toCsv = (rows: string[][]) => rows.map(r => r.map(c => `"${(/^[=+\-@\t\r]/.test(c) ? "'" + c : c).replace(/"/g, '""')}"`).join(',')).join('\r\n')

/** Reads the AI's campaign reply. Anything unexpected is dropped, never guessed. */
export function readPlan(text: string, channels: string[]) {
  let data: any
  try { data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) } catch { throw new Error('The AI reply couldn’t be read. Tap the button to try again.') }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 2000) : '')
  const ideas: Idea[] = (Array.isArray(data?.posts) ? data.posts : []).slice(0, 12).map((p: any, i: number) => ({
    platform: channels.find(c => c.toLowerCase() === str(p?.platform).toLowerCase()) ?? channels[i % channels.length],
    shoot: str(p?.shoot), caption: str(p?.caption), hashtags: Array.isArray(p?.hashtags) ? p.hashtags.map(str).join(' ') : str(p?.hashtags),
  })).filter((p: Idea) => p.caption)
  if (!ideas.length) throw new Error('The AI reply had no post ideas. Tap the button to try again.')
  return { goal: str(data.goal), audience: str(data.audience), message: str(data.message), ideas }
}

/** The AI's post ideas, or one plain idea per channel, spread evenly across the campaign dates. */
export function campaignPosts(c: Campaign, id: () => string): Post[] {
  const start = Date.parse(c.start), span = Math.max(0, Date.parse(c.end) - start)
  const used = (c.ideas ?? []).filter(x => c.channels.includes(x.platform))
  const ideas: Idea[] = used.length ? used : c.channels.map(platform => ({ platform, hashtags: '', caption: `${c.name}: ${c.message || c.offer}`.trim() }))
  return ideas.map(({ platform, caption, hashtags, shoot }, i) => ({
    id: id(), platform, caption, hashtags, ...(shoot ? { shoot } : {}), status: 'Idea',
    date: new Date(start + (ideas.length > 1 ? span * i / (ideas.length - 1) : 0)).toISOString().slice(0, 10),
  }))
}
