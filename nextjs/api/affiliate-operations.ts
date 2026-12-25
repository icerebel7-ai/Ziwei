import { invokeFunction, supabase } from './client'
import { affiliateEnabled } from './affiliate'
import {
  createAffiliateOperations,
  type AffiliateCommandEnvelopeResponse,
  type AffiliateOperationTransport,
} from '@/lib/affiliate-operations'
import type { AffiliateOverview } from '@/types/affiliate'

let actorId: string | null = null
let token: string | null = null
let generation = 0

if (typeof window !== 'undefined') {
  supabase.auth.onAuthStateChange((_event, session) => {
    const nextActor = session?.user.id ?? null
    if (nextActor !== actorId) generation++
    actorId = nextActor
    token = session?.access_token ?? null
  })
}

const identity = () => actorId ? `${actorId}:${generation}` : null

const transport: AffiliateOperationTransport = async (body) => {
  if (!affiliateEnabled) {
    return { data: null, error: { message: 'Affiliate access is not enabled.', code: 'AFFILIATE_DISABLED', status: 403 } }
  }
  const scope = identity()
  if (!token || !scope) {
    return { data: null, error: { message: '', code: 'UNAUTHENTICATED', status: 401 } }
  }
  return invokeFunction<AffiliateCommandEnvelopeResponse<AffiliateOverview>>('affiliate', {
    action: body.action,
    requestId: body.requestId,
    payload: body.payload,
  }, { token, isCurrent: () => identity() === scope })
}

export const affiliateOperations = createAffiliateOperations({
  transport,
  identity,
  storageIdentity: () => actorId,
  storage: {
    getItem: key => window.sessionStorage.getItem(key),
    setItem: (key, value) => window.sessionStorage.setItem(key, value),
  },
  digestIntent: async intent => {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(intent))
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  },
})
