import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { corsHeaders, handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { jsonError } from '../_shared/response.ts'
import { verifyDodoSignature } from '../_shared/dodo-webhook.ts'
import { parseProviderOccurredAt } from '../_shared/provider-event-time.ts'
import { normalizeDodoPaymentFact } from '../_shared/dodo-payment-fact.ts'

async function verifyEnvironment(rawBody: string, webhookId: string, timestamp: string, signature: string) {
  const candidates = [
    { environment: 'test_mode', secret: Deno.env.get('DODO_PAYMENTS_WEBHOOK_KEY') },
    { environment: 'live_mode', secret: Deno.env.get('DODO_PAYMENTS_WEBHOOK_KEY_PROD') },
  ] as const
  for (const candidate of candidates) {
    if (candidate.secret && await verifyDodoSignature(rawBody, webhookId, timestamp, signature, candidate.secret)) {
      return candidate.environment
    }
  }
  return null
}

function textOk(message = 'OK'): Response {
  return new Response(message, { status: 200, headers: corsHeaders })
}

serve(async (req) => {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse
  if (req.method !== 'POST') return jsonError('Method not allowed', 405)

  try {
    const rawBody = await req.text()
    const webhookId = req.headers.get('webhook-id') || ''
    const signature = req.headers.get('webhook-signature') || ''
    const timestamp = req.headers.get('webhook-timestamp') || ''
    if (!webhookId || !signature || !timestamp) return jsonError('Missing webhook signature', 401)
    const supabase = createServiceClient()
    const environment = await verifyEnvironment(rawBody, webhookId, timestamp, signature)
    if (!environment) return jsonError('Invalid webhook signature', 401)

    const payload = JSON.parse(rawBody)
    const eventType = payload.type as string
    const data = payload.data || {}
    const metadata = data.metadata || {}
    if (eventType === 'payment.succeeded') {
      if (Deno.env.get('AFFILIATE_ENABLED') === 'true') {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawBody))
        const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
        const { data: fact, error } = await supabase.rpc('record_affiliate_payment_fact', {
          p_environment: environment, p_webhook_id: webhookId, p_body_sha256: fingerprint,
          p_fact: normalizeDodoPaymentFact(payload),
        })
        if (error) {
          console.error('Payment fact processing failed', { code: error.code })
          return jsonError('Payment fact processing failed', 500)
        }
        if (['fulfilled', 'already_processed', 'awaiting_evidence'].includes(fact?.result)) {
          return textOk(fact.result === 'awaiting_evidence' ? 'Payment recorded; commission requires evidence' : 'Payment recorded')
        }
        if (['conflict', 'reconciliation_required'].includes(fact?.result)) {
          return jsonError('Payment reconciliation required', 409)
        }
        return jsonError('Payment processing requires retry', 500)
      }

      const paymentId = metadata.payment_id
      const userId = metadata.user_id
      const packageId = metadata.package_id
      const providerPaymentId = data.payment_id
      const currency = String(data.currency || '').toUpperCase()
      const totalAmount = Number(data.total_amount)
      const invalidFields = [
        !paymentId && 'metadata.payment_id',
        !userId && 'metadata.user_id',
        !packageId && 'metadata.package_id',
        !providerPaymentId && 'data.payment_id',
        !/^[A-Z]{3}$/.test(currency) && 'data.currency',
        !Number.isInteger(totalAmount) && 'data.total_amount',
      ].filter(Boolean)
      if (invalidFields.length > 0) {
        console.error('Dodo payment webhook has invalid reconciliation fields:', invalidFields.join(','))
        return jsonError(`Invalid payment payload fields: ${invalidFields.join(', ')}`, 400)
      }

      const { data: completed, error } = await supabase.rpc('complete_dodo_payment', {
        p_payment_id: paymentId, p_user_id: userId, p_package_id: packageId,
        p_provider_payment_id: providerPaymentId, p_provider_webhook_id: webhookId,
        p_amount: totalAmount / 100, p_currency: currency, p_environment: environment,
      })
      if (error) {
        console.error('Dodo payment fulfillment failed:', error.message)
        return jsonError('Payment fulfillment failed', 500)
      }
      if (completed?.result !== 'fulfilled') {
        const { data: payment } = await supabase.from('payment_logs').select('status').eq('id', paymentId).eq('provider', 'dodo').maybeSingle()
        return payment?.status === 'completed' ? textOk('Already processed') : jsonError('Payment reconciliation failed', 409)
      }
      return textOk()
    }

    if (['payment.failed', 'payment.cancelled'].includes(eventType)) {
      const paymentId = metadata.payment_id
      if (paymentId) {
        const { error } = await supabase.from('payment_logs')
          .update({ status: eventType === 'payment.failed' ? 'failed' : 'cancelled', provider_webhook_id: webhookId, updated_at: new Date().toISOString() })
          .eq('id', paymentId).eq('provider', 'dodo').eq('environment', environment)
          .in('status', ['pending', 'processing'])
        if (error) {
          console.error('Dodo payment status update failed:', error.message)
          return jsonError('Payment status update failed', 500)
        }
      }
      return textOk()
    }

    if (eventType === 'payment.processing') {
      const paymentId = metadata.payment_id
      if (paymentId) {
        const { error } = await supabase.from('payment_logs')
          .update({ status: 'processing', provider_webhook_id: webhookId, updated_at: new Date().toISOString() })
          .eq('id', paymentId).eq('provider', 'dodo').eq('environment', environment).eq('status', 'pending')
        if (error) return jsonError('Payment status update failed', 500)
      }
      return textOk()
    }

    if (Deno.env.get('AFFILIATE_ENABLED') === 'true' && [
      'refund.succeeded', 'refund.failed', 'dispute.opened', 'dispute.challenged',
      'dispute.accepted', 'dispute.cancelled', 'dispute.expired', 'dispute.won', 'dispute.lost',
    ].includes(eventType)) {
      if (typeof data.payment_id !== 'string' || !data.payment_id) return jsonError('Missing provider payment ID', 400)
      const amount = data.amount == null ? null : Number(data.amount)
      if (amount !== null && (!Number.isSafeInteger(amount) || amount < 0)) return jsonError('Invalid provider amount', 400)
      // The signed payload timestamp describes occurrence; the header timestamp
      // only authenticates this delivery. Missing/invalid occurrence stays unknown.
      const occurredAt = parseProviderOccurredAt(payload.timestamp)
      const providerEventId = eventType.startsWith('refund.') ? data.refund_id : data.dispute_id
      const { error } = await supabase.rpc('record_affiliate_provider_event_v2', {
        p_environment: environment, p_webhook_id: webhookId, p_event_type: eventType,
        p_provider_payment_id: data.payment_id,
        p_provider_event_id: typeof providerEventId === 'string' && providerEventId.trim() ? providerEventId : null,
        p_amount_minor: amount,
        p_currency: typeof data.currency === 'string' ? data.currency.toUpperCase() : null,
        p_occurred_at: occurredAt,
      })
      if (error) {
        console.error('Affiliate provider event persistence failed', { code: error.code, eventType })
        return jsonError('Provider event persistence failed', 500)
      }
      return textOk('Recorded for reconciliation')
    }

    if (eventType === 'refund.succeeded') {
      // Never silently mutate credits here: consumed credits and partial refunds
      // require a separately reconciled refund workflow.
      console.error('Refund requires credit reconciliation:', webhookId, data.payment_id || '')
      console.log('Dodo payment event acknowledged:', eventType, webhookId)
    }
    return textOk(eventType ? 'Ignored event' : 'OK')
  } catch (error) {
    console.error('Webhook error:', (error as Error).message)
    return jsonError('Webhook processing failed')
  }
})
