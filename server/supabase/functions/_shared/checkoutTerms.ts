export const termsDate = '2026-09-01'
export const refundDate = '2026-05-27'

export function checkoutVersion(pkg: { id: string; price: number; credits: number; currency: string }) {
  return [termsDate, refundDate, pkg.id, pkg.currency, pkg.price, pkg.credits].join('/')
}
