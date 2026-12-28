export interface Item { description: string; qty: number; price: number }
export interface Invoice { kind: 'Invoice' | 'Quotation'; number: string; date: string; from: string; client: string; items: Item[]; vat: number; notes: string }
export interface Post { id: string; date: string; platform: string; caption: string; hashtags: string; status: 'Idea' | 'Draft' | 'Ready' | 'Posted' }
export interface Campaign { name: string; goal: string; audience: string; offer: string; message: string; channels: string[]; budget: number; start: string; end: string }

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

/** One post idea per channel, spread evenly across the campaign dates. */
export function campaignPosts(c: Campaign, id: () => string): Post[] {
  const start = Date.parse(c.start), span = Math.max(0, Date.parse(c.end) - start)
  return c.channels.map((platform, i) => ({
    id: id(), platform, status: 'Idea', hashtags: '',
    date: new Date(start + (c.channels.length > 1 ? span * i / (c.channels.length - 1) : 0)).toISOString().slice(0, 10),
    caption: `${c.name}: ${c.message || c.offer}`.trim(),
  }))
}
