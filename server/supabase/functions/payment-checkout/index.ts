import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { jsonOk, jsonError } from '../_shared/response.ts'

const PACKAGES: Record<string, { credits: number; bonus: number; price: number; paddlePriceId: string }> = {
  basic: { credits: 10, bonus: 0, price: 3.99, paddlePriceId: 'pri_01krtr4st3kw4tyqdj71rvkptt' },
  standard: { credits: 30, bonus: 0, price: 9.99, paddlePriceId: 'pri_01krtr78vyftt7d0e617qf6zpk' },
  premium: { credits: 50, bonus: 0, price: 15.99, paddlePriceId: 'pri_01krtr7sfz0c7gb38cmjthpvyd' },
  ultimate: { credits: 100, bonus: 0, price: 31.99, paddlePriceId: 'pri_01krtr8v89aar054sypbpdjw2p' },
}

serve(async (req) => {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse

  try {
    const supabase = createServiceClient()

    const { action, packageId, userId, sandbox } = await req.json()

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
          return jsonError('Paddle client token not configured', 500)
        }
        return jsonOk({ clientToken })
      }

      case 'createCheckout': {
        if (!packageId || !userId) {
          return jsonError('Missing parameters', 400)
        }

        const pkg = PACKAGES[packageId]
        if (!pkg) {
          return jsonError('Invalid package', 400)
        }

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
          await supabase
            .from('payment_logs')
            .update({ status: 'failed', updated_at: new Date().toISOString() })
            .eq('id', payment.id)
          throw new Error(`Paddle API error: ${paddleRes.status}`)
        }

        const paddleData = await paddleRes.json()
        const transactionId = paddleData.data.id

        await supabase
          .from('payment_logs')
          .update({
            paddle_transaction_id: transactionId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', payment.id)

        return jsonOk({ transactionId, paymentId: payment.id })
      }

      default:
        return jsonError('Unknown action', 400)
    }
  } catch (error) {
    console.error('Error:', error)
    return jsonError((error as Error).message)
  }
})
