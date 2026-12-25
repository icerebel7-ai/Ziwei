import { invokeFunction } from './client'
import { affiliateEnabled } from './affiliate'
import {
  createAffiliateOperations,
  type AffiliateCommandEnvelopeResponse,
  type AffiliateOperationTransport,
} from '@/lib/affiliate-operations'
import type { AffiliateOverview } from '@/types/affiliate'

const transport: AffiliateOperationTransport = async (body) => {
  if (!affiliateEnabled) {
    return { data: null, error: { message: 'Affiliate access is not enabled.', code: 'AFFILIATE_DISABLED', status: 403 } }
  }
  return invokeFunction<AffiliateCommandEnvelopeResponse<AffiliateOverview>>('affiliate', {
    action: body.action,
    requestId: body.requestId,
    payload: body.payload,
  })
}

export const affiliateOperations = createAffiliateOperations({ transport })
