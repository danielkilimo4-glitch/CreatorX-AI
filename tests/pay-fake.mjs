// The real server with a pretend Safaricom and database, for the browser test.
import { makeServer } from '../server/index.mjs'
const reply = (b, s = 200) => new Response(JSON.stringify(b), { status: s })
let paid = false, row, queries = 0
makeServer({ MPESA_KEY: 'k', MPESA_SECRET: 's', MPESA_SHORTCODE: '174379', MPESA_PASSKEY: 'p', MPESA_TEST_EMAIL: 'd@x.ke', SUPABASE_SERVICE_KEY: 'sb_secret_x', PUBLIC_URL: 'http://localhost:8787', ALLOWED_ORIGINS: 'http://localhost:4183' }, async (url, init = {}) => {
  const path = new URL(url).pathname
  if (path === '/auth/v1/user') return reply({ id: 'user1', email: 'd@x.ke' })
  if (path === '/oauth/v1/generate') return reply({ access_token: 't' })
  if (path.endsWith('/processrequest')) return reply({ CheckoutRequestID: 'ws_1' })
  if (path.endsWith('/query')) return ++queries < 2 ? reply({}, 500) : reply({ ResultCode: '0' })
  if (path === '/rest/v1/payments' && init.method === 'POST') { row = { ...JSON.parse(init.body), status: 'pending' }; return reply(null, 201) }
  if (path === '/rest/v1/payments') return reply([row])
  if (path === '/rest/v1/rpc/finish_payment') { paid = true; row.status = 'paid'; return reply(null) }
  if (path === '/rest/v1/pro') return reply(paid ? [{ paid_until: '2027-01-29T10:00:00Z' }] : [])
  return reply({}, 404)
}).listen(8787)
