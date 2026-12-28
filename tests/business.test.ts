import { describe, it, expect } from 'vitest'
import { campaignPosts, toCsv, totals } from '../src/lib/business'
import { makePdf } from '../src/lib/pdf'
import { PDFDocument } from 'pdf-lib'

describe('business tools', () => {
  it('totals with VAT without float drift', () => {
    expect(totals([{ description: 'a', qty: 3, price: 0.1 }, { description: 'b', qty: 1, price: 1000 }], 16)).toEqual({ subtotal: 1000.3, tax: 160.05, total: 1160.35 })
  })
  it('neutralises spreadsheet formulas', () => expect(toCsv([['=1+1', 'a"b']])).toBe(`"'=1+1","a""b"`))
  it('spreads campaign posts across the dates', () => {
    const posts = campaignPosts({ name: 'C', goal: '', audience: '', offer: 'o', message: '', channels: ['TikTok', 'X', 'Instagram'], budget: 0, start: '2027-01-01', end: '2027-01-11' }, () => 'i')
    expect(posts.map(p => p.date)).toEqual(['2027-01-01', '2027-01-06', '2027-01-11'])
  })
  it('makes multi-page PDFs and survives emoji and long words', async () => {
    const blob = await makePdf([{ text: 'Habari 🚀 ' + 'x'.repeat(500) + '\nline'.repeat(200) }])
    expect((await PDFDocument.load(await blob.arrayBuffer())).getPageCount()).toBeGreaterThan(1)
  })
})
