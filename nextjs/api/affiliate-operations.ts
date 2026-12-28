import { invokeFunction, supabase } from './client'
import { buildAffiliateBatchCsv } from '@/lib/affiliate-batch-csv'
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

async function resourceTransport<T>(endpoint: 'affiliate' | 'affiliate-receipts', body: Record<string, unknown>) {
  if (!affiliateEnabled) {
    return { data: null, error: { message: 'Affiliate access is not enabled.', code: 'AFFILIATE_DISABLED', status: 403 } }
  }
  const scope = identity()
  if (!token || !scope) {
    return { data: null, error: { message: '', code: 'UNAUTHENTICATED', status: 401 } }
  }
  const route = endpoint === 'affiliate' ? 'affiliate-commands' : 'affiliate-receipts-v2'
  return invokeFunction<T>(route, body, { token, isCurrent: () => identity() === scope })
}

const transport: AffiliateOperationTransport = body =>
  resourceTransport<AffiliateCommandEnvelopeResponse<AffiliateOverview>>('affiliate', { ...body })

async function encodeReceipt(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const digest = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
  }
  return { digest, content: btoa(binary) }
}

export const affiliateOperations = createAffiliateOperations({
  transport,
  resourceTransport,
  encodeReceipt,
  buildCsv: buildAffiliateBatchCsv,
  removeStoredRequest: key => window.sessionStorage.removeItem(key),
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


export async function requestAffiliateRehearsal<T>(
  userId: string,
  body: Record<string, unknown>,
  isMounted: () => boolean,
) {
  const { data: { session } } = await supabase.auth.getSession()
  const isCurrent = () => isMounted() && actorId === userId
  if (!isCurrent() || session?.user.id !== userId) return null
  return invokeFunction<{ data: T }>('affiliate-rehearsal', body, { token: session.access_token, isCurrent })
}
