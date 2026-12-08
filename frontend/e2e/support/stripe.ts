import { createHmac, randomUUID } from 'node:crypto'
import type { APIRequestContext } from '@playwright/test'
import { env } from './env'

/**
 * Simulates Stripe confirming a Checkout payment: builds a checkout.session.completed event and signs it
 * exactly as Stripe does (HMAC-SHA256 over "timestamp.payload" with the endpoint's whsec secret).
 * The backend verifies the signature and the amount before it marks the order paid.
 */
export async function deliverCheckoutCompleted(
  request: APIRequestContext,
  order: { id: number; grandTotal: number; currency?: string },
) {
  const id = randomUUID().replaceAll('-', '')
  const payload = JSON.stringify({
    id: `evt_e2e_${id}`,
    object: 'event',
    api_version: '2026-11-18.endive', // matches the API version pinned by stripe-java 34.2.0
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 1,
    type: 'checkout.session.completed',
    data: {
      object: {
        id: `cs_test_e2e_${id}`,
        object: 'checkout.session',
        client_reference_id: String(order.id),
        payment_status: 'paid',
        status: 'complete',
        amount_total: Math.round(order.grandTotal * 100),
        currency: (order.currency ?? 'usd').toLowerCase(),
        payment_intent: `pi_test_e2e_${id}`,
        metadata: { order_id: String(order.id) },
      },
    },
  })
  const timestamp = Math.floor(Date.now() / 1000)
  const signature = createHmac('sha256', env.webhookSecret).update(`${timestamp}.${payload}`).digest('hex')
  return request.post('/api/v1/payments/webhook', {
    data: payload,
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': `t=${timestamp},v1=${signature}` },
  })
}
