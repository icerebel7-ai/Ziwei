import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { affiliatePilotAllowed } from '../_shared/affiliate-pilot.ts'
import { verifyDodoSignature } from '../_shared/dodo-webhook.ts'
import { createServiceClient } from '../_shared/client.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'
import { handleCORS } from '../_shared/cors.ts'
import { jsonOk, jsonError } from '../_shared/response.ts'

// Dedicated simulation ingress. Never mount it as the real provider webhook.
serve(async req => {
  const cors = handleCORS(req)
  if (cors) return cors
  if (req.method !== 'POST') return jsonError('Method not allowed', 405)
  const secret = Deno.env.get('AFFILIATE_PILOT_WEBHOOK_KEY')
  if (!secret) return jsonError('Simulation is not configured', 503)
  try {
    const client = createServiceClient()
    const auth = await getAuthenticatedUser(req, client)
    if (auth.errorResponse) return auth.errorResponse
    if (!affiliatePilotAllowed(Deno.env.get('SUPABASE_URL') || '', auth.user!.id, Deno.env.get('AFFILIATE_PILOT_USER_IDS'), 'pilot_event')) return jsonError('Access denied', 403)
    const raw = await req.text()
    if (raw.length > 16384) return jsonError('Request too large', 413)
    const webhookId = req.headers.get('webhook-id') || ''
    if (!/^pilot_sim_[A-Za-z0-9_-]{1,100}$/.test(webhookId) || !await verifyDodoSignature(raw, webhookId, req.headers.get('webhook-timestamp') || '', req.headers.get('webhook-signature') || '', secret)) return jsonError('Invalid simulation signature', 401)
    let body: Record<string, unknown>
    try { body = JSON.parse(raw) } catch { return jsonError('Invalid request', 400) }
    if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.action !== 'string') return jsonError('Invalid request', 400)
    const { action, ...payload } = body
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))).map(n => n.toString(16).padStart(2, '0')).join('')
    const { data, error } = await client.rpc('affiliate_pilot_simulate_v2', { p_actor_id: auth.user!.id, p_action: action, p_payload: { ...payload, webhook_id: webhookId, body_sha256: hash } })
    if (error?.code === '22023' && ['Simulation webhook conflict', 'Simulation resource conflict'].includes(error.message)) {
      return jsonError('Simulation request conflict.', 409, 'REQUEST_CONFLICT')
    }
    if (error) return jsonError('Simulation could not be applied', error.code === '42501' ? 403 : 400)
    return jsonOk(data)
  } catch { return jsonError('Simulation could not be applied', 500) }
})
