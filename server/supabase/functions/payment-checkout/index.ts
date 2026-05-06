import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Package definitions
const PACKAGES: Record<string, { credits: number; price: number; paddleProductId: string }> = {
  basic: { credits: 100, price: 9.99, paddleProductId: 'pri_basic' },
  standard: { credits: 300, price: 24.99, paddleProductId: 'pri_standard' },
  premium: { credits: 600, price: 49.99, paddleProductId: 'pri_premium' },
  ultimate: { credits: 1200, price: 89.99, paddleProductId: 'pri_ultimate' },
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const { action, packageId, userId } = await req.json()

    switch (action) {
      case 'getToken':
        // Return Paddle client token (in production, this would be fetched securely)
        // For demo, return a placeholder
        return new Response(
          JSON.stringify({
            clientToken: Deno.env.get('PADDLE_CLIENT_TOKEN') || 'test_token_placeholder',
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

      case 'createCheckout':
        if (!packageId || !userId) {
          return new Response(
            JSON.stringify({ error: 'Missing parameters' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const pkg = PACKAGES[packageId]
        if (!pkg) {
          return new Response(
            JSON.stringify({ error: 'Invalid package' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        // Create payment log
        const { data: payment, error: paymentError } = await supabase
          .from('payment_logs')
          .insert({
            user_id: userId,
            package_id: packageId,
            amount: pkg.price,
            credits: pkg.credits,
            status: 'pending',
          })
          .select()
          .single()

        if (paymentError) {
          throw paymentError
        }

        // In production, create actual Paddle transaction
        // For demo, return a mock transaction ID
        const transactionId = `txn_${Date.now()}_${payment.id}`

        // Update payment with transaction ID
        await supabase
          .from('payment_logs')
          .update({ paddle_transaction_id: transactionId })
          .eq('id', payment.id)

        return new Response(
          JSON.stringify({
            transactionId,
            paymentId: payment.id,
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

      default:
        return new Response(
          JSON.stringify({ error: 'Unknown action' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }

  } catch (error) {
    console.error('Error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
