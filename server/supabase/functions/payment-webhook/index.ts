import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const PACKAGES: Record<string, { credits: number; bonus: number }> = {
  basic: { credits: 10, bonus: 0 },
  standard: { credits: 30, bonus: 0 },
  premium: { credits: 50, bonus: 0 },
  ultimate: { credits: 100, bonus: 0 },
}

async function verifyPaddleSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string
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
    ['sign']
  )
  const signatureBytes = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(signedPayload)
  )
  const computed = btoa(String.fromCharCode(...new Uint8Array(signatureBytes)))

  return computed === h1
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const webhookSecret = Deno.env.get('PADDLE_WEBHOOK_SECRET') || ''

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const rawBody = await req.text()
    console.log('Webhook received, body length:', rawBody.length)

    const payload = JSON.parse(rawBody)
    const eventType = payload.event_type || payload.alert_name
    const isSandbox = payload.data?.custom_data?.sandbox === true

    // Signature verification: enforce in production, log-only in sandbox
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
      // v2: payload.data.id, v1: payload.data.id (same for Billing API)
      const transactionId = payload.data?.id

      if (!transactionId) {
        console.error('No transaction ID in payload')
        return new Response('OK', { headers: corsHeaders })
      }

      console.log('Processing transaction:', transactionId)

      // Find payment log by transaction ID
      const { data: payment, error: findError } = await supabase
        .from('payment_logs')
        .select('*')
        .eq('paddle_transaction_id', transactionId)
        .single()

      if (findError || !payment) {
        console.error('Payment not found for transaction:', transactionId)
        return new Response('OK', { headers: corsHeaders })
      }

      // Idempotency: skip if already processed
      if (payment.status === 'completed') {
        console.log('Payment already processed:', payment.id)
        return new Response('OK', { headers: corsHeaders })
      }

      const pkg = PACKAGES[payment.package_id] || { credits: 0, bonus: 0 }
      const totalCredits = pkg.credits + pkg.bonus

      // Update payment status
      await supabase
        .from('payment_logs')
        .update({ status: 'completed', updated_at: new Date().toISOString() })
        .eq('id', payment.id)

      // Add credits to user profile
      await supabase.rpc('increment_credits', {
        p_user_id: payment.user_id,
        p_amount: totalCredits,
      })

      console.log(`Added ${totalCredits} credits to user ${payment.user_id}`)
    }

    return new Response('OK', { headers: corsHeaders })

  } catch (error) {
    console.error('Webhook error:', error)
    return new Response(
      JSON.stringify({ error: (error as Error).message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
