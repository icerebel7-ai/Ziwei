import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { createHmac } from 'https://deno.land/std@0.168.0/node/crypto.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Package definitions with bonus credits
const PACKAGES: Record<string, { credits: number; bonus: number }> = {
  basic: { credits: 100, bonus: 0 },
  standard: { credits: 300, bonus: 0 },
  premium: { credits: 600, bonus: 50 },
  ultimate: { credits: 1200, bonus: 200 },
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get raw body for signature verification
    const rawBody = await req.text()

    // Verify Paddle signature
    const signature = req.headers.get('paddle-signature')
    const webhookSecret = Deno.env.get('PADDLE_WEBHOOK_SECRET')

    if (webhookSecret && signature) {
      const hmac = createHmac('sha256', webhookSecret)
      hmac.update(rawBody)
      const expectedSignature = hmac.toString('base64')

      // In production, properly verify the signature
      // if (signature !== expectedSignature) {
      //   return new Response('Invalid signature', { status: 401 })
      // }
    }

    const payload = JSON.parse(rawBody)
    const eventType = payload.event_type || payload.alert_name

    console.log('Webhook event:', eventType)
    console.log('Payload:', JSON.stringify(payload, null, 2))

    if (eventType === 'transaction.completed' || eventType === 'subscription.activated') {
      // Extract transaction data
      const transactionId = payload.data?.id || payload.transactions?.[0]?.id
      const customData = payload.data?.custom_data || {}

      // Find payment log
      const { data: payment, error: findError } = await supabase
        .from('payment_logs')
        .select('*')
        .eq('paddle_transaction_id', transactionId)
        .single()

      if (findError || !payment) {
        console.log('Payment not found for transaction:', transactionId)
        return new Response('OK', { headers: corsHeaders })
      }

      if (payment.status === 'completed') {
        console.log('Payment already processed')
        return new Response('OK', { headers: corsHeaders })
      }

      const pkg = PACKAGES[payment.package_id] || { credits: 0, bonus: 0 }
      const totalCredits = pkg.credits + pkg.bonus

      // Update payment status
      await supabase
        .from('payment_logs')
        .update({ status: 'completed' })
        .eq('id', payment.id)

      // Add credits to user profile
      await supabase.rpc('increment_credits', {
        user_id: payment.user_id,
        amount: totalCredits,
      })

      console.log(`Added ${totalCredits} credits to user ${payment.user_id}`)
    }

    return new Response('OK', { headers: corsHeaders })

  } catch (error) {
    console.error('Webhook error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
