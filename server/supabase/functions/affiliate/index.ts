import { affiliatePilotAllowed } from '../_shared/affiliate-pilot.ts'
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'
import { jsonOk, jsonError } from '../_shared/response.ts'

const publicActions = new Set(['validate_candidate', 'prepare_signup'])
const identityActions = new Set(['me', 'admin_list', 'admin_upsert', 'bind_signup', ...publicActions])
const reportActions = new Set(['admin_users', 'batch_detail'])
const financeActions = new Set([
  'admin_overview', 'partner_overview', 'save_rules', 'verify_net',
  'create_batch', 'batch_status', 'save_settings',
  'review_event', 'sync_payments', 'release_hold',
])

serve(async (req) => {
  const cors = handleCORS(req)
  if (cors) return cors
  if (req.method !== 'POST') return jsonError('Method not allowed', 405)
  try {
    const raw = await req.text()
    if (raw.length > 16_384) return jsonError('Request too large', 413)
    let body: Record<string, unknown>
    try { body = JSON.parse(raw) } catch { return jsonError('Invalid JSON', 400) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonError('Invalid request', 400)
    const { action, ...payload } = body
    if (typeof action !== 'string' || (!identityActions.has(action) && !financeActions.has(action) && !reportActions.has(action))) {
      return jsonError('Invalid action', 400)
    }
    const supabase = createServiceClient()
    let actorId: string | null = null
    if (publicActions.has(action)) {
      if (!affiliatePilotAllowed(Deno.env.get('SUPABASE_URL') || '', null, Deno.env.get('AFFILIATE_PILOT_USER_IDS'))) return jsonError('Affiliate registration is not available during the pilot', 403)
      // Derive the throttle key here; client input cannot select another bucket.
      const address = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anonymous'
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(address))
      payload._request_key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
    } else {
      const auth = await getAuthenticatedUser(req, supabase)
      if (auth.errorResponse) return auth.errorResponse
      actorId = auth.user!.id
      if (!affiliatePilotAllowed(Deno.env.get('SUPABASE_URL') || '', actorId, Deno.env.get('AFFILIATE_PILOT_USER_IDS'))) return jsonError('Affiliate pilot access is not enabled for this account', 403)
    }
    const { data, error } = await supabase.rpc(
      identityActions.has(action) ? 'affiliate_identity' : reportActions.has(action) ? 'affiliate_reports' : 'affiliate_finance',
      { p_actor_id: actorId, p_action: action, p_payload: payload },
    )
    if (error) {
      // Never return query details, customer identifiers, or internal constraints.
      console.error('affiliate operation failed', { action, code: error.code })
      if (error.code === '42501') return jsonError('Access denied', 403)
      if (error.code === '53000') return jsonError('Too many requests. Please try again later.', 429)
      if (['22023', '22P02', '23514', '23505', '23503', 'P0001'].includes(error.code)) {
        return jsonError('Request could not be applied. Check the values and current status.', 400)
      }
      return jsonError('Could not complete the operation. Please retry.', 500)
    }
    return jsonOk(data)
  } catch {
    return jsonError('Could not complete the operation. Please retry.', 500)
  }
})
