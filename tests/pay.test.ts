import { afterAll, beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error plain JS server
import { makeServer } from '../server/index.mjs'
// @ts-expect-error plain JS server
import { msisdn } from '../server/pay.mjs'

const payments = new Map<string, any>(), pro = new Map<string, string>()
let answer: string | undefined, sent: any, logins = 0
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
async function fake(url: string, init: any = {}) {
  const u = new URL(url), body = init.body ? JSON.parse(init.body) : undefined
  if (u.pathname === '/auth/v1/user') {
    const who = init.headers.authorization.slice(7)
    return reply({ id: who, email: `${who}@x.ke` })
  }
  if (u.pathname === '/oauth/v1/generate' && ++logins) return reply({ access_token: 't' })
  if (u.pathname.endsWith('/processrequest')) { sent = body; return reply({ CheckoutRequestID: 'ws_' + (payments.size + 1) }) }
  if (u.pathname.endsWith('/query')) return answer === undefined ? reply({ errorCode: '500.001.1001' }, 500) : reply({ ResultCode: answer })
  const rpc = u.pathname.split('/rpc/')[1]
  if (rpc && body.secret !== 'dbs') return reply({}, 401)
  if (rpc === 'pay_add') { payments.set(body.checkout, { user_id: body.uid, mode: body.mode, status: 'pending' }); return reply(null) }
  if (rpc === 'pay_find') { const p = payments.get(body.checkout); return reply(p ? [p] : []) }
  if (rpc === 'pay_waiting') return reply([...payments].find(([, p]) => p.user_id === body.uid && p.status === 'pending')?.[0] ?? null)
  if (rpc === 'pay_pro_until') return reply(pro.get(body.uid) ?? null)
  if (rpc === 'pay_finish') {
    const p = payments.get(body.checkout)
    p.status = body.ok ? 'paid' : 'failed'
    if (body.ok) pro.set(p.user_id, new Date(Date.now() + 30 * 86400_000).toISOString())
    return reply(null)
  }
  return reply({}, 404)
}

const env = { PAY_CHECK_GAP_MS: '0', MPESA_KEY: 'k', MPESA_SECRET: 's', MPESA_SHORTCODE: '174379', MPESA_PASSKEY: 'p', MPESA_TEST_EMAIL: 'owner@x.ke', PAY_DB_SECRET: 'dbs', PUBLIC_URL: 'https://api.test', ALLOWED_ORIGINS: 'http://app' }
const server = makeServer(env, fake as typeof fetch)
let base = ''
beforeAll(() => new Promise<void>(r => server.listen(0, () => { base = `http://localhost:${server.address().port}`; r() })))
afterAll(() => new Promise<void>(r => server.close(() => r())))
const post = async (path: string, who: string, body: unknown = {}, origin = 'http://app') => {
  const res = await fetch(base + path, { method: 'POST', headers: { origin, ...(who ? { authorization: `Bearer ${who}` } : {}) }, body: JSON.stringify(body) })
  return { status: res.status, data: await res.json() as any }
}

describe('M-Pesa', () => {
  it('reads Kenyan numbers', () => {
    expect(msisdn('0712 345 678')).toBe('254712345678')
    expect(msisdn('+254112345678')).toBe('254112345678')
    expect(msisdn('12345')).toBe('')
  })
  it('hides test payments from everyone but the owner', async () => {
    expect((await post('/pay/status', 'owner')).data.enabled).toBe(true)
    expect((await post('/pay/status', 'stranger')).data.enabled).toBe(false)
    expect((await post('/pay/start', 'stranger', { phone: '0712345678' })).status).toBe(503)
    expect((await post('/pay/start', '', { phone: '0712345678' })).status).toBe(401)
  })
  it('unlocks Pro only after Safaricom confirms', async () => {
    const { data } = await post('/pay/start', 'owner', { phone: '0712345678' })
    expect(sent.Amount).toBe(150)
    expect((await post('/pay/check', 'owner', data)).data.state).toBe('pending')
    expect((await post('/pay/check', 'stranger', data)).status).toBe(404)
    // A forged "success" callback changes nothing while Safaricom says otherwise.
    const hook = sent.CallBackURL.replace('https://api.test', '')
    const forged = { Body: { stkCallback: { CheckoutRequestID: data.checkout, ResultCode: 0 } } }
    await post(hook, '', forged, '')
    expect(pro.size).toBe(0)
    answer = '4999'
    expect((await post('/pay/check', 'owner', data)).data.state).toBe('pending')
    answer = '0'
    await post(hook, '', forged, '')
    expect(pro.has('owner')).toBe(true)
    expect((await post('/pay/check', 'owner', data)).data.state).toBe('paid')
    expect(logins).toBe(1)
  })
  it('says why a payment failed', async () => {
    answer = '1'
    const { data } = await post('/pay/start', 'owner', { phone: '0712345678' })
    const r = (await post('/pay/check', 'owner', data)).data
    expect(r.state).toBe('failed')
    expect(r.reason).toContain('balance')
  })
  it('finds a missed confirmation when the page is opened again', async () => {
    answer = undefined
    await post('/pay/start', 'owner', { phone: '0712345678' })
    pro.clear()
    expect((await post('/pay/status', 'owner')).data.paidUntil).toBe(0)
    answer = '0'
    expect((await post('/pay/status', 'owner')).data.paidUntil).toBeGreaterThan(Date.now())
  })
})
