import { affiliatePilotAllowed } from '../_shared/affiliate-pilot.ts'
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'
import { jsonOk, jsonError } from '../_shared/response.ts'

const pilotActions = new Set(['pilot_scenario', 'pilot_event', 'pilot_mature'])
const publicActions = new Set(['validate_candidate', 'prepare_signup'])
const identityActions = new Set(['pilot_access', 'me', 'admin_list', 'admin_upsert', 'bind_signup', ...publicActions])
const statementActions = new Set(['partner_statement', 'audit_statement'])
const reportActions = new Set(['admin_users', 'batch_detail', ...statementActions])
const financeActions = new Set([
  'admin_overview', 'partner_overview', 'save_rules', 'propose_policy', 'approve_policy', 'verify_net',
  'create_batch', 'batch_status', 'save_settings',
  'review_event', 'sync_payments', 'release_hold',
])
const settingsCommands = new Set(['admin_upsert', 'save_rules', 'propose_policy', 'approve_policy', 'save_settings'])
const reviewCommands = new Set(['review_event', 'release_hold'])
const batchCommands = new Set(['create_batch', 'batch_status'])
const remainingCommands = new Set(['sync_payments', ...pilotActions])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
    const { action, ...rest } = body
    const commandRequest = typeof action === 'string' && (action === 'verify_net'
      || (action === 'bind_signup' && ('requestId' in body || 'payload' in body))
      || settingsCommands.has(action) || reviewCommands.has(action) || batchCommands.has(action) || remainingCommands.has(action))
    let payload: Record<string, unknown> = rest
    let commandRequestId = ''
    if (commandRequest) {
      if (typeof body.requestId !== 'string' || !UUID.test(body.requestId)) {
        return jsonError('Invalid request ID', 400, 'INVALID_REQUEST_ID', typeof body.requestId === 'string' ? body.requestId : undefined)
      }
      if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
        return jsonError('Invalid command payload', 400, 'INVALID_COMMAND', body.requestId)
      }
      commandRequestId = body.requestId
      payload = body.payload as Record<string, unknown>
    }
    if (typeof action !== 'string' || (!identityActions.has(action) && !financeActions.has(action) && !reportActions.has(action) && !pilotActions.has(action))) {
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
      if (auth.errorResponse) {
        if (commandRequest && auth.errorResponse.status === 401) {
          return jsonError('Session expired', 401, 'UNAUTHENTICATED', commandRequestId)
        }
        return auth.errorResponse
      }
      actorId = auth.user!.id
      const allowed = affiliatePilotAllowed(Deno.env.get('SUPABASE_URL') || '', actorId, Deno.env.get('AFFILIATE_PILOT_USER_IDS'))
      if (action === 'pilot_access') {
        if (!allowed) return jsonOk({ enabled: false })
        const access = await supabase.rpc('affiliate_identity', { p_actor_id: actorId, p_action: 'me', p_payload: {} })
        return jsonOk({ enabled: !access.error })
      }
      if (!allowed) {
        return jsonError('Affiliate pilot access is not enabled for this account', 403,
          commandRequest ? 'FORBIDDEN' : undefined, commandRequestId)
      }
    }
    if (action === 'pilot_event') {
      if (!['succeeded','refund','dispute'].includes(String(payload.event_action))) return jsonError('Invalid simulation request', 400, 'INVALID_COMMAND', commandRequestId)
      const secret = Deno.env.get('AFFILIATE_PILOT_WEBHOOK_KEY')
      if (!secret) return jsonError('Simulation is not configured', 503)
      const event = {
        action: payload.event_action, payment_id: payload.payment_id,
        amount_minor: payload.amount_minor, currency: 'USD', occurred_at: payload.occurred_at,
        ...(payload.event_action !== 'succeeded' ? { event_type: payload.event_type, provider_event_id: payload.provider_event_id } : {}),
      }
      const rawEvent = JSON.stringify(event)
      const id = `pilot_sim_ui_${actorId}_${commandRequestId.toLowerCase()}`
      const timestamp = String(Math.floor(Date.now() / 1000))
      const key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(secret.replace(/^whsec_/, '')), ch => ch.charCodeAt(0)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      const signature = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${timestamp}.${rawEvent}`)))))
      const response = await fetch(Deno.env.get('SUPABASE_URL') + '/functions/v1/affiliate-pilot-events-v2', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: req.headers.get('Authorization')!, apikey: Deno.env.get('SUPABASE_ANON_KEY') || '', 'webhook-id': id, 'webhook-timestamp': timestamp, 'webhook-signature': 'v1,' + signature }, body: rawEvent })
      if (!response.ok) {
        if (response.status === 409) return jsonError('Simulation request conflict.', 409, 'REQUEST_CONFLICT', commandRequestId)
        if (response.status === 403) return jsonError('Access denied', 403, 'FORBIDDEN', commandRequestId)
        if (response.status === 401) return jsonError('Simulation authorization could not be confirmed', 503, 'COMMAND_OUTCOME_UNCONFIRMED', commandRequestId)
        return jsonError('Simulation could not be applied', response.status >= 500 ? 503 : 400,
          response.status >= 500 ? 'COMMAND_OUTCOME_UNCONFIRMED' : 'INVALID_COMMAND', commandRequestId)
      }
      const data = await response.json()
      return jsonOk({ requestId: commandRequestId, code: 'PILOT_EVENT_SIMULATED',
        category: data?.duplicate ? 'replayed' : 'applied', data })
    }
    if (commandRequest) {
      const args = { p_actor_id: actorId, p_request_id: commandRequestId, p_payload: payload }
      const command = action === 'verify_net'
        ? await supabase.rpc('affiliate_verify_net_command', args)
        : action === 'bind_signup'
          ? await supabase.rpc('affiliate_bind_signup_command', args)
          : await supabase.rpc(reviewCommands.has(action) ? 'affiliate_review_command'
          : batchCommands.has(action) ? 'affiliate_batch_command'
          : remainingCommands.has(action) ? 'affiliate_remaining_command' : 'affiliate_admin_settings_command', { ...args, p_action: action })
      if (command.error) {
        console.error('affiliate command failed', { action, code: command.error.code })
        if (command.error.code === '42501') return jsonError('Access denied', 403, 'FORBIDDEN', commandRequestId)
        if (command.error.code === '53000') return jsonError('Too many requests. Please try again later.', 429, 'RATE_LIMITED', commandRequestId)
        if (['22023', '22003', '22007', '22008', '22P02', '23514', '23505', '23503', 'P0001'].includes(command.error.code)) {
          return jsonError('Request could not be applied. Check the values and current status.', 400, 'INVALID_COMMAND', commandRequestId)
        }
        return jsonError('Could not confirm the command outcome. Retry the same request.', 500, 'COMMAND_OUTCOME_UNCONFIRMED', commandRequestId)
      }
      const commandResult = command.data as {
        requestId?: string
        category?: string
        code?: string
        fieldErrors?: Record<string, string>
        data?: unknown
      } | null
      if (commandResult?.requestId === commandRequestId && commandResult.category === 'invalid') {
        return jsonError('Request could not be applied. Check the fields and values.',
          400, commandResult.code || 'INVALID_INPUT', commandRequestId, { fieldErrors: commandResult.fieldErrors || {} })
      }
      if (commandResult?.requestId === commandRequestId && commandResult.category === 'conflict') {
        if (commandResult.code === 'VERSION_CHANGED' || commandResult.code === 'BATCH_TRANSITION_REJECTED') {
          return jsonError('Review the current state.', 409, commandResult.code, commandRequestId, { current: commandResult.data })
        }
        return jsonError('This request id was already used with different values.', 409, commandResult.code || 'REQUEST_CONFLICT', commandRequestId)
      }
      if (commandResult?.requestId === commandRequestId
        && typeof commandResult.code === 'string'
        && (commandResult.category === 'applied' || commandResult.category === 'replayed')) {
        return jsonOk(commandResult)
      }
      console.error('affiliate command returned an unexpected envelope', { action })
      return jsonError('Could not confirm the command outcome. Retry the same request.', 500, 'COMMAND_OUTCOME_UNCONFIRMED', commandRequestId)
    }
    const { data, error } = await supabase.rpc(
      statementActions.has(action) ? 'affiliate_statement' :
      identityActions.has(action) ? 'affiliate_identity' : reportActions.has(action) ? 'affiliate_reports' : 'affiliate_finance',
      { p_actor_id: actorId, p_action: action, p_payload: payload },
    )
    if (error) {
      // Never return query details, customer identifiers, or internal constraints.
      console.error('affiliate operation failed', { action, code: error.code })
      if (error.code === '42501') return jsonError('Access denied', 403)
      if (error.code === '53000') return jsonError('Too many requests. Please try again later.', 429)
      if (['22023', '22003', '22007', '22008', '22P02', '23514', '23505', '23503', 'P0001'].includes(error.code)) {
        return jsonError('Request could not be applied. Check the values and current status.', 400)
      }
      return jsonError('Could not complete the operation. Please retry.', 500)
    }
    return jsonOk(data)
  } catch {
    return jsonError('Could not complete the operation. Please retry.', 500)
  }
})
