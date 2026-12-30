// M-Pesa (Daraja STK push) for the Pro plan. Every secret comes from the host's environment.
import { createHash } from 'node:crypto'

export const PRICE = 150

// Safaricom's result codes, in words a customer can act on.
const WHY = {
  1: 'Your M-Pesa balance wasn’t enough.',
  1032: 'You cancelled the M-Pesa prompt.',
  1037: 'The M-Pesa prompt didn’t reach your phone or wasn’t answered in time.',
  2001: 'The M-Pesa PIN was wrong.',
  1001: 'Another M-Pesa request was still open on that number. Wait a minute.',
}

export class Fail extends Error { constructor(status, message) { super(message); this.status = status } }

/** 07.., 01.., 2547.. or +2547.. becomes 2547XXXXXXXX. */
export function msisdn(v) {
  const m = /^(?:\+?254|0)([17]\d{8})$/.exec(String(v ?? '').replace(/[\s-]/g, ''))
  return m ? '254' + m[1] : ''
}
const stamp = now => new Date(now + 3 * 3600_000).toISOString().replace(/\D/g, '').slice(0, 14) // Nairobi time

export function makePay(env, fetcher) {
  const v = k => (env[k] || '').trim()
  const key = v('MPESA_KEY'), secret = v('MPESA_SECRET'), code = v('MPESA_SHORTCODE'), passkey = v('MPESA_PASSKEY'), till = v('MPESA_TILL')
  const mode = v('MPESA_ENV') === 'live' ? 'live' : 'sandbox'
  const tester = v('MPESA_TEST_EMAIL').toLowerCase()
  const db = (v('SUPABASE_URL') || 'https://criafyiksodvarggbjbc.supabase.co').replace(/\/$/, '')
  const publicKey = v('SUPABASE_PUBLISHABLE_KEY') || 'sb_publishable_YevBiH3Fmt-qgsD7O2BbvQ_7xqu9OSD'
  const dbSecret = v('PAY_DB_SECRET')
  const self = (v('PUBLIC_URL') || v('RENDER_EXTERNAL_URL')).replace(/\/$/, '')
  const api = v('MPESA_BASE_URL') || (mode === 'live' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke')
  const ready = !!(key && secret && code && passkey && dbSecret && self)
  // Names only, never values: tells the owner what is still to be set.
  const missing = Object.entries({ MPESA_KEY: key, MPESA_SECRET: secret, MPESA_SHORTCODE: code, MPESA_PASSKEY: passkey, PAY_DB_SECRET: dbSecret, PUBLIC_URL: self }).filter(([, x]) => !x).map(([k]) => k)
  if (code && missing.length) console.log('M-Pesa is off. Missing:', missing.join(', '))
  const hook = createHash('sha256').update('callback:' + secret).digest('hex').slice(0, 32)

  async function call(url, init) {
    let res
    try { res = await fetcher(url, { ...init, signal: AbortSignal.timeout(30_000) }) }
    catch { throw new Fail(502, 'Couldn’t reach the payment service. Try again.') }
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) }
  }

  /** The signed-in person behind a request, checked with Supabase. */
  async function user(req) {
    const auth = req.headers.authorization || ''
    if (!auth.startsWith('Bearer ')) return
    const r = await call(`${db}/auth/v1/user`, { headers: { apikey: publicKey, authorization: auth } })
    return r.ok && r.data?.id ? { id: r.data.id, email: String(r.data.email || '').toLowerCase() } : undefined
  }

  /** Database functions that only work with this server's own password. */
  async function rpc(name, args) {
    const r = await call(`${db}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: publicKey, 'content-type': 'application/json' }, body: JSON.stringify({ secret: dbSecret, ...args }) })
    if (!r.ok) { console.error('database status', r.status); throw new Fail(502, 'Couldn’t reach the payment records. Try again.') }
    return r.data
  }

  // Safaricom hands out a token for an hour and blocks servers that ask too often, so keep it.
  let token = '', expires = 0, blockedUntil = 0
  async function login() {
    if (token && Date.now() < expires) return token
    // After a refusal, leave Safaricom alone for a minute so a block can clear.
    if (Date.now() < blockedUntil) throw new Fail(502, 'M-Pesa is busy. Wait a few minutes and try again.')
    const t = await call(`${api}/oauth/v1/generate?grant_type=client_credentials`, { headers: { authorization: 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64') } })
    if (!t.data?.access_token) { blockedUntil = Date.now() + gap * 6; console.error('daraja login status', t.status); throw new Fail(502, 'M-Pesa is busy. Wait a few minutes and try again.') }
    token = t.data.access_token
    expires = Date.now() + 50 * 60_000
    return token
  }

  async function daraja(path, body) {
    const access = await login()
    const Timestamp = stamp(Date.now())
    const r = await call(api + path, {
      method: 'POST', headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
      body: JSON.stringify({ BusinessShortCode: code, Password: Buffer.from(code + passkey + Timestamp).toString('base64'), Timestamp, ...body }),
    })
    if (r.status === 401) token = ''
    return r
  }

  /** Test-mode payments move no money, so only the owner's test account may use them. */
  const allowed = u => ready && (mode === 'live' || (!!tester && u.email === tester))

  async function proUntil(id) {
    if (!dbSecret) return 0
    const t = Date.parse(await rpc('pay_pro_until', { uid: id }) || '')
    return t > Date.now() ? t : 0
  }

  const gap = env.PAY_CHECK_GAP_MS === undefined ? 10_000 : Number(env.PAY_CHECK_GAP_MS)
  const asked = new Map(), reasons = new Map()

  /** Asks Safaricom directly, so a forged callback can't unlock anything. */
  async function settle(checkout, receipt = '', now = false) {
    // Repeated taps or reloads mustn't flood Safaricom.
    if (!now && Date.now() - (asked.get(checkout) || 0) < gap) return 'pending'
    if (asked.size > 500) asked.clear()
    asked.set(checkout, Date.now())
    const r = await daraja('/mpesa/stkpushquery/v1/query', { CheckoutRequestID: checkout })
    const result = r.data?.ResultCode
    // 4999 means Safaricom is still waiting for the person to answer the prompt.
    if (result === undefined || result === null || result === '' || String(result) === '4999') return 'pending'
    console.log('M-Pesa result', String(result), String(r.data?.ResultDesc || '').slice(0, 120))
    const ok = String(result) === '0'
    if (!ok) { if (reasons.size > 500) reasons.clear(); reasons.set(checkout, WHY[result] || '') }
    await rpc('pay_finish', { checkout, ok, receipt })
    return ok ? 'paid' : 'failed'
  }

  const find = async checkout => (await rpc('pay_find', { checkout }))?.[0]

  return {
    ready, mode, hook, user, proUntil,
    async status(u) {
      // A payment whose confirmation was missed is checked again whenever the page is opened.
      if (allowed(u)) {
        try {
          const waiting = await rpc('pay_waiting', { uid: u.id, mode })
          if (waiting) await settle(waiting)
        } catch { /* still waiting; the next visit tries again */ }
      }
      return { enabled: allowed(u), mode, price: PRICE, paidUntil: await proUntil(u.id) }
    },
    async start(u, phone) {
      if (!allowed(u)) throw new Fail(503, 'M-Pesa payments aren’t switched on yet.')
      const from = msisdn(phone)
      if (!from) throw new Fail(400, 'Enter a Safaricom number like 0712 345 678.')
      const r = await daraja('/mpesa/stkpush/v1/processrequest', {
        TransactionType: till ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline', Amount: PRICE,
        PartyA: from, PartyB: till || code, PhoneNumber: from, CallBackURL: `${self}/pay/callback/${hook}`,
        AccountReference: 'CreatorX', TransactionDesc: 'Pro 30 days',
      })
      const checkout = r.data?.CheckoutRequestID
      if (!r.ok || !checkout) { console.error('stk status', r.status, r.data?.errorCode); throw new Fail(502, 'M-Pesa didn’t accept the request. Check the number and try again.') }
      await rpc('pay_add', { checkout, uid: u.id, amount: PRICE, phone_end: from.slice(-3), mode })
      return { checkout }
    },
    async check(u, checkout) {
      const row = typeof checkout === 'string' && checkout.length < 100 ? await find(checkout) : undefined
      if (!row || row.user_id !== u.id) throw new Fail(404, 'Payment not found.')
      const state = row.status === 'pending' && row.mode === mode ? await settle(checkout) : row.status
      return { state, paidUntil: state === 'paid' ? await proUntil(u.id) : 0, ...(state === 'failed' && reasons.get(checkout) ? { reason: reasons.get(checkout) } : {}) }
    },
    async callback(body) {
      const c = body?.Body?.stkCallback
      if (!ready || typeof c?.CheckoutRequestID !== 'string') return
      const row = await find(c.CheckoutRequestID)
      if (row?.status !== 'pending' || row.mode !== mode) return
      const receipt = c.CallbackMetadata?.Item?.find(i => i.Name === 'MpesaReceiptNumber')?.Value
      await settle(c.CheckoutRequestID, String(receipt || '').slice(0, 20), true)
    },
  }
}
