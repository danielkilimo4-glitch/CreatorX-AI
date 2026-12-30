import { describe, expect, it } from 'vitest'
import { campaignPosts, readPlan, type Campaign } from '../src/lib/business'

const c: Campaign = { name: 'Sale', goal: '', audience: '', offer: 'Shoes', message: '', channels: ['TikTok', 'Facebook'], budget: 0, start: '2027-01-01', end: '2027-01-11' }
let n = 0
const id = () => String(n++)

describe('AI campaign plan', () => {
  it('reads a fenced reply and keeps only the chosen channels', () => {
    const plan = readPlan('```json\n{"goal":"g","posts":[{"platform":"tiktok","caption":"a","hashtags":["#x","#y"]},{"platform":"Snapchat","caption":"b"},{"caption":""}]}\n```', c.channels)
    expect(plan.ideas).toEqual([{ platform: 'TikTok', caption: 'a', hashtags: '#x #y', shoot: '' }, { platform: 'Facebook', caption: 'b', hashtags: '', shoot: '' }])
    expect(plan.audience).toBe('')
  })
  it('rejects prose and empty plans', () => {
    expect(() => readPlan('Sure! Here are ideas', c.channels)).toThrow('couldn’t be read')
    expect(() => readPlan('{"posts":[]}', c.channels)).toThrow('no post ideas')
  })
  it('spreads ideas over the dates, and falls back to one per channel', () => {
    const posts = campaignPosts({ ...c, ideas: [1, 2, 3].map(i => ({ platform: 'TikTok', caption: `p${i}`, hashtags: '' })) }, id)
    expect(posts.map(p => p.date)).toEqual(['2027-01-01', '2027-01-06', '2027-01-11'])
    expect(campaignPosts(c, id).map(p => p.platform)).toEqual(['TikTok', 'Facebook'])
  })
})
