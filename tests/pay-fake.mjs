// The real server with a pretend Safaricom and database, for the browser test.
import { makeServer } from '../server/index.mjs'
const reply = (b, s = 200) => new Response(JSON.stringify(b), { status: s })
let paid = false, row, queries = 0
makeServer({ PAY_CHECK_GAP_MS: '0', MPESA_KEY: 'k', MPESA_SECRET: 's', MPESA_SHORTCODE: '174379', MPESA_PASSKEY: 'p', MPESA_TEST_EMAIL: 'd@x.ke', PAY_DB_SECRET: 'dbs', PUBLIC_URL: 'http://localhost:8787', ALLOWED_ORIGINS: 'http://localhost:4183' }, async (url, init = {}) => {
  const path = new URL(url).pathname
  if (path === '/auth/v1/user') return reply({ id: 'user1', email: 'd@x.ke' })
  if (path === '/oauth/v1/generate') return reply({ access_token: 't' })
  if (path.endsWith('/processrequest')) return reply({ CheckoutRequestID: 'ws_1' })
  if (path.endsWith('/query')) return ++queries < 2 ? reply({}, 500) : reply({ ResultCode: '0' })
  if (path.endsWith('/rpc/pay_add')) { row = { user_id: 'user1', mode: 'sandbox', status: 'pending' }; return reply(null) }
  if (path.endsWith('/rpc/pay_find')) return reply([row])
  if (path.endsWith('/rpc/pay_finish')) { paid = true; row.status = 'paid'; return reply(null) }
  if (path.endsWith('/rpc/pay_waiting')) return reply(null)
  if (path.endsWith('/rpc/pay_pro_until')) return reply(paid ? '2027-01-29T10:00:00Z' : null)
  return reply({}, 404)
}).listen(8787)
