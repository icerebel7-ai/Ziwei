import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'
import { jsonOk, jsonError } from '../_shared/response.ts'

type PackageId = 'basic' | 'standard' | 'premium' | 'ultimate'

const PACKAGES: Record<PackageId, { credits: number; price: number; productEnv: string }> = {
  basic: { credits: 10, price: 3.99, productEnv: 'DODO_PRODUCT_ID_BASIC' },
  standard: { credits: 30, price: 9.99, productEnv: 'DODO_PRODUCT_ID_STANDARD' },
  premium: { credits: 50, price: 15.99, productEnv: 'DODO_PRODUCT_ID_PREMIUM' },
  ultimate: { credits: 100, price: 31.99, productEnv: 'DODO_PRODUCT_ID_ULTIMATE' },
}

async function getDodoConfig(supabase: ReturnType<typeof createServiceClient>) {
  const { data: config } = await supabase
    .from('ai_configs')
    .select('value')
    .eq('key', 'payment_environment')
    .maybeSingle()
  const environment = config?.value || Deno.env.get('DODO_PAYMENTS_ENVIRONMENT') || 'test_mode'
  if (environment !== 'test_mode' && environment !== 'live_mode') throw new Error('Invalid Dodo Payments environment')

  const production = environment === 'live_mode'
  const apiKey = Deno.env.get(production ? 'DODO_PAYMENTS_API_KEY_PROD' : 'DODO_PAYMENTS_API_KEY')
  if (!apiKey) throw new Error('Dodo Payments API key is not configured')

  return {
    apiKey,
    production,
    apiBase: production ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com',
  }
}

function getProductId(productEnv: string, production: boolean): string {
  const key = production ? `${productEnv}_PROD` : productEnv
  const productId = Deno.env.get(key)
  if (!productId) throw new Error(`Dodo Payments product is not configured: ${key}`)
  return productId
}

function getReturnUrl(paymentId: string): string {
  const configured = Deno.env.get('DODO_PAYMENTS_RETURN_URL') || 'https://whatsfate.net/recharge'
  const url = new URL(configured)
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') throw new Error('Dodo Payments return URL must use HTTPS')
  url.searchParams.set('payment', 'processing')
  url.searchParams.set('payment_id', paymentId)
  return url.toString()
}

serve(async (req) => {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse
  if (req.method !== 'POST') return jsonError('Method not allowed', 405)

  try {
    const supabase = createServiceClient()
    const { user, errorResponse } = await getAuthenticatedUser(req, supabase)
    if (errorResponse || !user) return errorResponse!

    const body = await req.json()
    if (body.action === 'getStatus') {
      if (!body.paymentId) return jsonError('Missing payment ID', 400)
      const { data, error } = await supabase
        .from('payment_logs').select('id,status')
        .eq('id', body.paymentId).eq('user_id', user.id).eq('provider', 'dodo').single()
      if (error || !data) return jsonError('Payment not found', 404)
      return jsonOk({ paymentId: data.id, status: data.status })
    }

    if (body.action !== 'createCheckout' || !body.packageId) return jsonError('Invalid checkout request', 400)

    const packageId = body.packageId as PackageId
    const pkg = PACKAGES[packageId]
    if (!pkg) return jsonError('Invalid package', 400)
    if (!user.email) return jsonError('Your account needs an email address before checkout', 400)

    const dodo = await getDodoConfig(supabase)
    const productId = getProductId(pkg.productEnv, dodo.production)
    const { data: payment, error: paymentError } = await supabase
      .from('payment_logs')
      .insert({
        user_id: user.id, package_id: packageId, amount: pkg.price, credits: pkg.credits,
        currency: 'USD', provider: 'dodo', provider_product_id: productId, status: 'pending',
      })
      .select().single()

    if (paymentError || !payment) throw paymentError || new Error('Could not create payment record')

    const returnUrl = getReturnUrl(payment.id)
    const cancelUrl = new URL(returnUrl)
    cancelUrl.searchParams.set('payment', 'cancelled')

    const response = await fetch(`${dodo.apiBase}/checkouts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${dodo.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: { email: user.email, name: user.user_metadata?.full_name || user.user_metadata?.name || undefined },
        metadata: { payment_id: payment.id, user_id: user.id, package_id: packageId },
        return_url: returnUrl,
        cancel_url: cancelUrl.toString(),
      }),
    })

    if (!response.ok) {
      console.error('Dodo checkout request failed:', response.status)
      await supabase.from('payment_logs').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', payment.id)
      return jsonError('Unable to start checkout', 502)
    }

    const checkout = await response.json()
    if (!checkout.checkout_url || !checkout.session_id) {
      await supabase.from('payment_logs').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', payment.id)
      return jsonError('Payment provider returned an invalid checkout session', 502)
    }

    await supabase.from('payment_logs')
      .update({ provider_checkout_session_id: checkout.session_id, updated_at: new Date().toISOString() })
      .eq('id', payment.id)

    return jsonOk({ checkoutUrl: checkout.checkout_url, checkoutSessionId: checkout.session_id, paymentId: payment.id })
  } catch (error) {
    console.error('Checkout error:', (error as Error).message)
    return jsonError('Unable to start checkout')
  }
})
