import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const PACKAGES: Record<string, { credits: number; bonus: number; price: number; paddlePriceId: string }> = {
  basic: { credits: 10, bonus: 0, price: 3.99, paddlePriceId: 'pri_01krtr4st3kw4tyqdj71rvkptt' },
  standard: { credits: 30, bonus: 0, price: 9.99, paddlePriceId: 'pri_01krtr78vyftt7d0e617qf6zpk' },
  premium: { credits: 50, bonus: 0, price: 15.99, paddlePriceId: 'pri_01krtr7sfz0c7gb38cmjthpvyd' },
  ultimate: { credits: 100, bonus: 0, price: 31.99, paddlePriceId: 'pri_01krtr8v89aar054sypbpdjw2p' },
}


serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const { action, packageId, userId, sandbox } = await req.json()

    // Determine environment based on frontend toggle (default: production)
    const isSandbox = sandbox === true
    const paddleApiKey = isSandbox
      ? Deno.env.get('PADDLE_API_KEY')!
      : Deno.env.get('PADDLE_API_KEY_PROD') || Deno.env.get('PADDLE_API_KEY')!
    const paddleApiBase = isSandbox
      ? 'https://sandbox-api.paddle.com'
      : 'https://api.paddle.com'

    switch (action) {
      case 'getToken': {
        const clientToken = isSandbox
          ? Deno.env.get('PADDLE_CLIENT_TOKEN')
          : Deno.env.get('PADDLE_CLIENT_TOKEN_PROD') || Deno.env.get('PADDLE_CLIENT_TOKEN')
        if (!clientToken) {
          return new Response(
            JSON.stringify({ error: 'Paddle client token not configured' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        return new Response(
          JSON.stringify({ clientToken }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'createCheckout': {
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

        // Create payment log first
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

        // Create Paddle transaction via API
        const paddleRes = await fetch(`${paddleApiBase}/transactions`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${paddleApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            items: [{ price_id: pkg.paddlePriceId, quantity: 1 }],
            custom_data: {
              user_id: userId,
              package_id: packageId,
              payment_id: payment.id,
              sandbox: isSandbox,
            },
          }),
        })

        if (!paddleRes.ok) {
          const errBody = await paddleRes.text()
          console.error('Paddle API error:', paddleRes.status, errBody)
          // Mark payment as failed
          await supabase
            .from('payment_logs')
            .update({ status: 'failed', updated_at: new Date().toISOString() })
            .eq('id', payment.id)
          throw new Error(`Paddle API error: ${paddleRes.status}`)
        }

        const paddleData = await paddleRes.json()
        const transactionId = paddleData.data.id

        // Update payment log with real Paddle transaction ID
        await supabase
          .from('payment_logs')
          .update({
            paddle_transaction_id: transactionId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', payment.id)

        return new Response(
          JSON.stringify({ transactionId, paymentId: payment.id }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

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
