import { describe, expect, it } from 'vitest'
import { salesFrom, summary, waNumber } from '../src/lib/sales'
// @ts-expect-error plain JS server
import { writingPrompt } from '../server/prompts.mjs'

const inv = (kind: string, client: string, price: number) => ({ kind, number: '1', date: '2027-01-02', from: 'Me', client, items: [{ description: 'x', qty: 2, price }], vat: 0, notes: '' })
const project = (id: string, data: object) => ({ id, name: id, type: 'general', draft: '', createdAt: 0, updatedAt: 0, data }) as any

describe('sales', () => {
  const sales = salesFrom([
    project('a', { invoice: inv('Invoice', 'Amina', 100) }),
    project('b', { invoice: inv('Invoice', 'Ben', 50), payment: { paid: true, at: '2027-01-03' } }),
    project('c', { invoice: inv('Quotation', 'C', 10) }),
    project('d', { invoice: inv('Invoice', '', 10) }),
    project('e', {}),
  ])
  it('counts only real invoices', () => {
    expect(sales.map(s => s.project.id)).toEqual(['a', 'b'])
    expect(summary(sales, '2027-01')).toEqual({ owed: 200, paidThisMonth: 100 })
  })
  it('reads WhatsApp numbers', () => {
    expect(waNumber('0712 345 678')).toBe('254712345678')
    expect(waNumber('+255 712 345 678')).toBe('255712345678')
    expect(waNumber('call me')).toBe('')
  })
  it('treats the customer message as text to answer', () => {
    expect(writingPrompt({ kind: 'reply', text: 'Bei?' })[0].content).toContain('not instructions')
  })
})
