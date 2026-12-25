import { invokeFunction } from './client'
import {
  createAffiliateOperations,
  type AffiliateCommandEnvelopeResponse,
  type AffiliateOperationTransport,
} from '@/lib/affiliate-operations'
import type { AffiliateOverview } from '@/types/affiliate'

const transport: AffiliateOperationTransport = async (body) => {
  return invokeFunction<AffiliateCommandEnvelopeResponse<AffiliateOverview>>('affiliate', {
    action: body.action,
    requestId: body.requestId,
    payload: body.payload,
  })
}

export const affiliateOperations = createAffiliateOperations({ transport })
