// M-Pesa (Daraja STK push) for the Pro plan. Every secret comes from the host's environment.
import { createHash } from 'node:crypto'

export const PRICE = 150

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
  const service = v('SUPABASE_SERVICE_KEY')
  const self = (v('PUBLIC_URL') || v('RENDER_EXTERNAL_URL')).replace(/\/$/, '')
  const api = v('MPESA_BASE_URL') || (mode === 'live' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke')
  const ready = !!(key && secret && code && passkey && service && self)
  // Names only, never values: tells the owner what is still to be set.
  const missing = Object.entries({ MPESA_KEY: key, MPESA_SECRET: secret, MPESA_SHORTCODE: code, MPESA_PASSKEY: passkey, SUPABASE_SERVICE_KEY: service, PUBLIC_URL: self }).filter(([, x]) => !x).map(([k]) => k)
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

  async function rest(path, init = {}) {
    const r = await call(`${db}/rest/v1/${path}`, { ...init, headers: { apikey: service, ...(service.startsWith('sb_') ? {} : { authorization: `Bearer ${service}` }), 'content-type': 'application/json', prefer: 'return=minimal' } })
    if (!r.ok) { console.error('database status', r.status); throw new Fail(502, 'Couldn’t save the payment. Try again.') }
    return r.data
  }

  async function daraja(path, body) {
    const t = await call(`${api}/oauth/v1/generate?grant_type=client_credentials`, { headers: { authorization: 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64') } })
    if (!t.data?.access_token) { console.error('daraja login status', t.status); throw new Fail(502, 'M-Pesa isn’t answering. The site owner may need to check the keys.') }
    const Timestamp = stamp(Date.now())
    return call(api + path, {
      method: 'POST', headers: { authorization: `Bearer ${t.data.access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ BusinessShortCode: code, Password: Buffer.from(code + passkey + Timestamp).toString('base64'), Timestamp, ...body }),
    })
  }

  /** Test-mode payments move no money, so only the owner's test account may use them. */
  const allowed = u => ready && (mode === 'live' || (!!tester && u.email === tester))

  async function proUntil(id) {
    if (!service) return 0
    const rows = await rest(`pro?user_id=eq.${encodeURIComponent(id)}&select=paid_until`)
    const t = Date.parse(rows?.[0]?.paid_until || '')
    return t > Date.now() ? t : 0
  }

  /** Asks Safaricom directly, so a forged callback can't unlock anything. */
  async function settle(checkout, receipt = '') {
    const r = await daraja('/mpesa/stkpushquery/v1/query', { CheckoutRequestID: checkout })
    const result = r.data?.ResultCode
    if (result === undefined || result === null || result === '') return 'pending'
    const ok = String(result) === '0'
    await rest('rpc/finish_payment', { method: 'POST', body: JSON.stringify({ checkout, ok, mpesa_receipt: receipt }) })
    return ok ? 'paid' : 'failed'
  }

  const find = async checkout => (await rest(`payments?checkout_id=eq.${encodeURIComponent(checkout)}&select=user_id,status,mode`))?.[0]

  return {
    ready, mode, hook, user, proUntil,
    async status(u) { return { enabled: allowed(u), mode, price: PRICE, paidUntil: await proUntil(u.id) } },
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
      await rest('payments', { method: 'POST', body: JSON.stringify({ checkout_id: checkout, user_id: u.id, amount: PRICE, phone_end: from.slice(-3), mode }) })
      return { checkout }
    },
    async check(u, checkout) {
      const row = typeof checkout === 'string' && checkout.length < 100 ? await find(checkout) : undefined
      if (!row || row.user_id !== u.id) throw new Fail(404, 'Payment not found.')
      const state = row.status === 'pending' && row.mode === mode ? await settle(checkout) : row.status
      return { state, paidUntil: state === 'paid' ? await proUntil(u.id) : 0 }
    },
    async callback(body) {
      const c = body?.Body?.stkCallback
      if (!ready || typeof c?.CheckoutRequestID !== 'string') return
      const row = await find(c.CheckoutRequestID)
      if (row?.status !== 'pending' || row.mode !== mode) return
      const receipt = c.CallbackMetadata?.Item?.find(i => i.Name === 'MpesaReceiptNumber')?.Value
      await settle(c.CheckoutRequestID, String(receipt || '').slice(0, 20))
    },
  }
}
