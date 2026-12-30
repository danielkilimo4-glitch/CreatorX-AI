/** Who has paid and who hasn't, worked out from the invoices already made. */
import { money, toCsv, totals, type Invoice } from './business'
import type { Project } from './db'

export interface Payment { paid: boolean; at?: string; phone?: string }
export interface Sale { project: Project; invoice: Invoice; total: number; payment: Payment }

export function salesFrom(projects: Project[]): Sale[] {
  return projects.flatMap(project => {
    const invoice = project.data?.invoice as Invoice | undefined
    if (!invoice || invoice.kind !== 'Invoice' || !invoice.client?.trim()) return []
    const total = totals(invoice.items, invoice.vat).total
    return total > 0 ? [{ project, invoice, total, payment: (project.data?.payment as Payment) ?? { paid: false } }] : []
  }).sort((a, b) => b.invoice.date.localeCompare(a.invoice.date))
}
export function summary(sales: Sale[], month: string) {
  const sum = (s: Sale[]) => s.reduce((a, x) => a + x.total, 0)
  return { owed: sum(sales.filter(s => !s.payment.paid)), paidThisMonth: sum(sales.filter(s => s.payment.paid && s.payment.at?.startsWith(month))) }
}
/** A Kenyan or international number in the form WhatsApp links need, or '' when it isn't one. */
export function waNumber(v: string) {
  const d = v.replace(/[\s()+-]/g, '')
  if (/^0[17]\d{8}$/.test(d)) return '254' + d.slice(1)
  return /^[1-9]\d{9,14}$/.test(d) ? d : ''
}
export const waLink = (phone: string, text: string) => `https://wa.me/${waNumber(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`
export const reminder = (s: Sale) => `Hello ${s.invoice.client}, a friendly reminder that invoice ${s.invoice.number} from ${s.invoice.from} for ${money(s.total)}, dated ${s.invoice.date}, is still unpaid. Thank you.`
export const salesCsv = (sales: Sale[]) => toCsv([['Date', 'Invoice', 'Client', 'Total (KES)', 'Status', 'Paid on'], ...sales.map(s => [s.invoice.date, s.invoice.number, s.invoice.client, s.total.toFixed(2), s.payment.paid ? 'Paid' : 'Unpaid', s.payment.at ?? ''])])
