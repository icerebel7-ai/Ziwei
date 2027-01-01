import { checkoutVersion } from '../../server/supabase/functions/_shared/checkoutTerms'
export { termsDate, refundDate } from '../../server/supabase/functions/_shared/checkoutTerms'

export function offerVersion(pkg: { id: string; price: number; credits: number }) {
  return checkoutVersion({ ...pkg, currency: 'USD' })
}
