/** The Pro plan. The server does the M-Pesa work; the app never holds a payment key. */
import { accessToken } from './cloud'
declare const __AI_URL__: string

export interface PayStatus { enabled: boolean; mode: 'sandbox' | 'live'; price: number; paidUntil: number }

async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const token = await accessToken()
  if (!token) throw new Error('Sign in first.')
  let res: Response
  try { res = await fetch(__AI_URL__ + path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) }) }
  catch { throw new Error('Couldn’t reach the server. Wait a minute and try again.') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'The server had a problem. Try again.')
  return data as T
}
export const payStatus = () => post<PayStatus>('/pay/status')
export const startPayment = (phone: string) => post<{ checkout: string }>('/pay/start', { phone })
export const checkPayment = (checkout: string) => post<{ state: 'pending' | 'paid' | 'failed'; paidUntil: number; reason?: string }>('/pay/check', { checkout })
