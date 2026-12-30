// Update the payment-checkout function with each published revision.
export const termsDate = '2026-09-01'
export const refundDate = '2026-05-27'

export function offerVersion(pkg: { id: string; price: number; credits: number }) {
  return [termsDate, refundDate, pkg.id, 'USD', pkg.price, pkg.credits].join('/')
}
