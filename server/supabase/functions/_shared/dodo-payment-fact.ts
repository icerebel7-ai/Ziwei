import { parseProviderOccurredAt } from './provider-event-time.ts'

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}
function text(value: unknown, maximum = 256): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= maximum ? value : null
}
function integer(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null
}

// Select only reconciliation facts. Customer, billing, card and arbitrary metadata
// must never reach the persistent affiliate inbox.
export function normalizeDodoPaymentFact(payload: unknown) {
  const root = object(payload)
  const data = object(root.data)
  const metadata = object(data.metadata)
  const cart = Array.isArray(data.product_cart) && data.product_cart.length <= 10
    ? data.product_cart.map(item => {
      const row = object(item)
      return { product_id: text(row.product_id), quantity: integer(row.quantity) }
    }) : null
  return {
    payload_type: text(data.payload_type),
    status: text(data.status),
    payment_id: text(metadata.payment_id),
    user_id: text(metadata.user_id),
    package_id: text(metadata.package_id),
    provider_payment_id: text(data.payment_id),
    checkout_session_id: text(data.checkout_session_id),
    product_cart: cart,
    amount_minor: integer(data.total_amount),
    currency: text(data.currency, 3)?.toUpperCase() ?? null,
    occurred_at: parseProviderOccurredAt(root.timestamp),
  }
}
