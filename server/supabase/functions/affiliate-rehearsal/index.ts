import { staging } from '../_shared/affiliate-target.ts'
import { affiliatePilotAllowed } from '../_shared/affiliate-pilot.ts'
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'
import { createServiceClient } from '../_shared/client.ts'
import { handleCORS } from '../_shared/cors.ts'
import { jsonError, jsonOk } from '../_shared/response.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

serve(async req => {
  const cors = handleCORS(req)
  if (cors) return cors
  if (req.method !== 'POST') return jsonError('Method not allowed', 405)
  const client = createServiceClient()
  const auth = await getAuthenticatedUser(req, client)
  if (auth.errorResponse) return auth.errorResponse
  const origin = Deno.env.get('SUPABASE_URL')
  if (origin === staging &&
      !affiliatePilotAllowed(origin, auth.user!.id, Deno.env.get('AFFILIATE_PILOT_USER_IDS'))) return jsonError('Access denied', 403)
  let request: Record<string, unknown>
  try { request = await req.json() } catch { return jsonError('Invalid request', 400, 'INVALID_COMMAND') }
  if (typeof request?.action !== 'string') return jsonError('Invalid request', 400, 'INVALID_COMMAND')
  const requestId = typeof request.requestId === 'string' ? request.requestId : undefined
  if (request.action !== 'list' && (!requestId || !UUID.test(requestId))) {
    return jsonError('Invalid request ID', 400, 'INVALID_COMMAND')
  }
  const { data, error } = await client.rpc('affiliate_rehearsal_command', {
    p_actor_id: auth.user!.id,
    p_action: request.action,
    p_request_id: requestId ?? null,
    p_payload: request.payload ?? {},
  })
  if (error?.code === '42501') {
    return jsonError('Rehearsal action denied', 403, error.details === 'INDEPENDENT_REVIEW_REQUIRED'
      ? 'INDEPENDENT_REVIEW_REQUIRED' : 'FORBIDDEN', requestId)
  }
  if (error?.code === '22023' || error?.code === '22P02' || error?.code === 'P0001') {
    return jsonError('Invalid rehearsal command or state', 409, 'INVALID_COMMAND', requestId)
  }
  if (error) {
    console.error('Rehearsal command failed', error.code)
    return jsonError('Rehearsal outcome unconfirmed', 500, 'OUTCOME_UNCONFIRMED', requestId)
  }
  if (data?.category === 'conflict') return jsonError('Request conflict', 409, 'REQUEST_CONFLICT', requestId)
  return jsonOk(data)
})
