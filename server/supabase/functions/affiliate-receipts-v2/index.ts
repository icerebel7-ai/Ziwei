import { affiliatePilotAllowed } from '../_shared/affiliate-pilot.ts'
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS, corsHeaders } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'
import { jsonError } from '../_shared/response.ts'

const bucket = 'affiliate-simulation-receipts'
const maxBytes = 5 * 1024 * 1024
const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
const signatureMatches = (bytes: Uint8Array, mime: string) => {
  const starts = (signature: number[]) => signature.every((n, i) => bytes[i] === n)
  if (mime === 'application/pdf') return starts([37, 80, 68, 70, 45])
  if (mime === 'image/png') return starts([137, 80, 78, 71, 13, 10, 26, 10])
  if (mime === 'image/jpeg') return starts([255, 216, 255])
  return false
}
const sha256 = async (bytes: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer))).map(n => n.toString(16).padStart(2, '0')).join('')

serve(async req => {
  const cors = handleCORS(req)
  if (cors) return cors
  if (req.method !== 'POST') return jsonError('Method not allowed', 405)
  const client = createServiceClient()
  let requestId: string | undefined
  try {
    const auth = await getAuthenticatedUser(req, client)
    if (auth.errorResponse) return auth.errorResponse
    if (!affiliatePilotAllowed(Deno.env.get('SUPABASE_URL') || '', auth.user!.id, Deno.env.get('AFFILIATE_PILOT_USER_IDS'))) return jsonError('Affiliate pilot access is not enabled for this account', 403)
    // Bound the stream even if Content-Length is omitted or forged.
    const reader = req.body?.getReader()
    if (!reader) return jsonError('Invalid request', 400)
    const chunks: Uint8Array[] = []; let total = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > Math.ceil(maxBytes * 4 / 3) + 4096) { await reader.cancel(); return jsonError('Request too large', 413) }
      chunks.push(value)
    }
    const input = new Uint8Array(total); let offset = 0
    for (const chunk of chunks) { input.set(chunk, offset); offset += chunk.length }
    let body: Record<string, unknown>
    try { body = JSON.parse(new TextDecoder().decode(input)) } catch { return jsonError('Invalid request', 400) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonError('Invalid request', 400)
    const rpc = async (action: string, payload: Record<string, unknown>) => {
      const { data, error } = await client.rpc('affiliate_receipts', { p_actor_id: auth.user!.id, p_action: action, p_payload: payload })
      if (error) throw error
      return data
    }
    if (body.action === 'list') return json(await rpc('list', { batch_id: body.batch_id }))
    if (body.action === 'download' || body.action === 'reconcile') {
      const meta = await rpc('access', { receipt_id: body.receipt_id })
      const { data, error } = await client.storage.from(bucket).download(meta.object_key)
      if (error || !data) return jsonError('Could not retrieve receipt', 500)
      const bytes = new Uint8Array(await data.arrayBuffer())
      if (bytes.length !== meta.size || await sha256(bytes) !== meta.sha256 || !signatureMatches(bytes, meta.mime)) return jsonError('Receipt integrity check failed', 500)
      if (body.action === 'reconcile') {
        if (!affiliatePilotAllowed(Deno.env.get('SUPABASE_URL') || '', auth.user!.id, Deno.env.get('AFFILIATE_PILOT_USER_IDS'), 'reconcile')) return jsonError('Access denied', 403)
        return json(await rpc('reconcile', {
          batch_id: body.batch_id, receipt_id: meta.receipt_id, sha256: meta.sha256,
          channel_id: body.channel_id, amount_minor: body.amount_minor,
          currency: body.currency, receipt_reference: body.receipt_reference,
        }))
      }
      return new Response(bytes, { headers: { ...corsHeaders, 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="simulation-receipt-${meta.receipt_id}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
    }
    if (body.action === 'upload') {
      if (!affiliatePilotAllowed(Deno.env.get('SUPABASE_URL') || '', auth.user!.id, Deno.env.get('AFFILIATE_PILOT_USER_IDS'), 'upload')) return jsonError('Access denied', 403)
      const envelope = 'requestId' in body || 'payload' in body
      if (envelope) {
        requestId = typeof body.requestId === 'string' ? body.requestId : undefined
        if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
          return jsonError('Invalid request', 400, 'INVALID_COMMAND', requestId)
        }
        body = { ...body.payload, request_id: requestId }
      }
      if (typeof body.request_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.request_id) || typeof body.content !== 'string' || typeof body.mime !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(body.content)) return jsonError('Invalid file', 400, 'INVALID_RECEIPT_FILE', requestId)
      let bytes: Uint8Array
      try { bytes = Uint8Array.from(atob(body.content), ch => ch.charCodeAt(0)) } catch { return jsonError('Invalid file', 400, 'INVALID_RECEIPT_FILE', requestId) }
      if (!bytes.length || bytes.length > maxBytes || !signatureMatches(bytes, body.mime)) return jsonError('Invalid file type or size', 400, 'INVALID_RECEIPT_FILE', requestId)
      const hash = await sha256(bytes)
      const meta = await rpc('reserve', { batch_id: body.batch_id, request_id: body.request_id, mime: body.mime, size: bytes.length, sha256: hash })
      // Reuse a server-generated immutable object key. A timeout may mean that
      // Storage accepted the upload, so never abandon or overwrite on error.
      if (meta.status !== 'ready') {
        const upload = await client.storage.from(bucket).upload(meta.object_key, bytes, { contentType: body.mime, upsert: false, cacheControl: '0' })
        if (upload.error && String((upload.error as {statusCode?: string}).statusCode) !== '409') {
          return jsonError('Upload outcome is not yet confirmed. Retry the same file.', 503, 'COMMAND_OUTCOME_UNCONFIRMED', requestId)
        }
      }
      const stored = await client.storage.from(bucket).download(meta.object_key)
      if (stored.error || !stored.data) return jsonError('Upload outcome is not yet confirmed. Retry the same file.', 503, 'COMMAND_OUTCOME_UNCONFIRMED', requestId)
      const actual = new Uint8Array(await stored.data.arrayBuffer())
      if (actual.length !== bytes.length || await sha256(actual) !== hash || !signatureMatches(actual, body.mime)) {
        return jsonError('Stored receipt does not match. Manual review is required.', 409, 'REQUEST_CONFLICT', requestId)
      }
      const data = await rpc('complete', { receipt_id: meta.receipt_id })
      return json(envelope ? { requestId, category: meta.status === 'ready' ? 'replayed' : 'applied', code: 'RECEIPT_SAVED', data } : data)
    }
    return jsonError('Invalid action', 400)
  } catch (error) {
    const { code, message } = (error ?? {}) as { code?: string; message?: string }
    if (code === '22023' && message === 'Request ID does not match this receipt') {
      return jsonError('Receipt request does not match the original file.', 409, 'REQUEST_CONFLICT', requestId)
    }
    if (code === '42501') return jsonError('Access denied', 403, 'FORBIDDEN', requestId)
    if (['22023', '22P02', 'P0001'].includes(code || '')) return jsonError('Request could not be applied', 400, 'INVALID_COMMAND', requestId)
    console.error('affiliate receipt operation failed')
    return jsonError('Could not complete the operation', 500, 'COMMAND_OUTCOME_UNCONFIRMED', requestId)
  }
})
