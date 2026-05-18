import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { corsHeaders, handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { jsonError } from '../_shared/response.ts'

const PACKAGES: Record<string, { credits: number; bonus: number }> = {
  basic: { credits: 10, bonus: 0 },
  standard: { credits: 30, bonus: 0 },
  premium: { credits: 50, bonus: 0 },
  ultimate: { credits: 100, bonus: 0 },
}

export async function verifyPaddleSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
): Promise<boolean> {
  const parts: Record<string, string> = {}
  for (const segment of signatureHeader.split(';')) {
    const [key, ...rest] = segment.split('=')
    parts[key] = rest.join('=')
  }

  const ts = parts['ts']
  const h1 = parts['h1']
  if (!ts || !h1) return false

  const signedPayload = `${ts}:${rawBody}`

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signatureBytes = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signedPayload),
  )
  const computed = btoa(String.fromCharCode(...new Uint8Array(signatureBytes)))
  return computed === h1
}

export interface FulfillmentParams {
  supabase: ReturnType<typeof createServiceClient>
  paymentId: string
  userId: string
  packageId: string
  quantity?: number
}

export async function fulfillCredits(params: FulfillmentParams): Promise<{ totalCredits: number }> {
  const { supabase, paymentId, userId, packageId, quantity = 1 } = params
  const pkg = PACKAGES[packageId] || { credits: 0, bonus: 0 }
  const totalCredits = (pkg.credits + pkg.bonus) * quantity

  await supabase
    .from('payment_logs')
    .update({ status: 'completed', updated_at: new Date().toISOString() })
    .eq('id', paymentId)

  await supabase.rpc('increment_credits', {
    p_user_id: userId,
    p_amount: totalCredits,
  })

  return { totalCredits }
}

type PaymentChannel = 'paddle' | string

function detectPaymentChannel(req: Request, payload: any): PaymentChannel {
  const headerChannel = req.headers.get('x-payment-channel')
  if (headerChannel) return headerChannel

  if (payload?.payment_channel) return payload.payment_channel

  return 'paddle'
}

async function handlePaddleWebhook(
  req: Request,
  rawBody: string,
  payload: any,
  supabase: ReturnType<typeof createServiceClient>,
): Promise<Response> {
  const webhookSecret = Deno.env.get('PADDLE_WEBHOOK_SECRET') || ''
  const eventType = payload.event_type || payload.alert_name
  const isSandbox = payload.data?.custom_data?.sandbox === true

  const signatureHeader = req.headers.get('paddle-signature')
  if (signatureHeader && webhookSecret) {
    const isValid = await verifyPaddleSignature(rawBody, signatureHeader, webhookSecret)
    if (!isValid) {
      if (isSandbox) {
        console.warn('Signature verification failed, proceeding anyway (sandbox)')
      } else {
        console.error('Signature verification failed, rejecting request')
        return new Response('Invalid signature', { status: 401, headers: corsHeaders })
      }
    }
  } else if (!isSandbox && !signatureHeader) {
    console.error('Missing paddle-signature header in production')
    return new Response('Missing signature', { status: 401, headers: corsHeaders })
  }

  console.log('Webhook event:', eventType, isSandbox ? '(sandbox)' : '(production)')

  if (eventType === 'transaction.completed') {
    const transactionId = payload.data?.id

    if (!transactionId) {
      console.error('No transaction ID in payload')
      return new Response('OK', { headers: corsHeaders })
    }

    console.log('Processing transaction:', transactionId)

    const { data: payment, error: findError } = await supabase
      .from('payment_logs')
      .select('*')
      .eq('paddle_transaction_id', transactionId)
      .single()

    if (findError || !payment) {
      console.error('Payment not found for transaction:', transactionId)
      return new Response('OK', { headers: corsHeaders })
    }

    if (payment.status === 'completed') {
      console.log('Payment already processed:', payment.id)
      return new Response('OK', { headers: corsHeaders })
    }

    const quantity = payload.data?.items?.[0]?.quantity ?? 1

    const { totalCredits } = await fulfillCredits({
      supabase,
      paymentId: payment.id,
      userId: payment.user_id,
      packageId: payment.package_id,
      quantity,
    })

    console.log(`Added ${totalCredits} credits to user ${payment.user_id}`)
  }

  return new Response('OK', { headers: corsHeaders })
}

serve(async (req) => {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse

  try {
    const supabase = createServiceClient()
    const rawBody = await req.text()
    console.log('Webhook received, body length:', rawBody.length)

    const payload = JSON.parse(rawBody)
    const channel = detectPaymentChannel(req, payload)
    console.log('Payment channel:', channel)

    switch (channel) {
      case 'paddle':
        return await handlePaddleWebhook(req, rawBody, payload, supabase)
      default:
        console.warn('Unknown payment channel:', channel)
        return new Response('Unknown channel', { status: 400, headers: corsHeaders })
    }
  } catch (error) {
    console.error('Webhook error:', error)
    return jsonError((error as Error).message)
  }
})
