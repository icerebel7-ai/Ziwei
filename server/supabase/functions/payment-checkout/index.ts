import { checkoutVersion } from '../_shared/checkoutTerms.ts'
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'
import { jsonOk, jsonError } from '../_shared/response.ts'

type PackageId = 'basic' | 'standard' | 'premium' | 'ultimate'

const PACKAGES: Record<PackageId, { credits: number; price: number; currency: 'CNY' | 'USD'; productEnv: string }> = {
  basic: { credits: 10, price: 3.99, currency: 'USD', productEnv: 'DODO_PRODUCT_ID_BASIC' },
  standard: { credits: 30, price: 9.99, currency: 'USD', productEnv: 'DODO_PRODUCT_ID_STANDARD' },
  premium: { credits: 60, price: 18.99, currency: 'USD', productEnv: 'DODO_PRODUCT_ID_PREMIUM' },
  ultimate: { credits: 120, price: 31.99, currency: 'USD', productEnv: 'DODO_PRODUCT_ID_ULTIMATE' },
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

function getReturnUrl(paymentId: string, requestOrigin: string | null): string {
  const localOrigin = requestOrigin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestOrigin)
    ? requestOrigin
    : null
  const configured = localOrigin
    ? `${localOrigin}/recharge`
    : Deno.env.get('DODO_PAYMENTS_RETURN_URL') || 'https://whatsfate.net/recharge'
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
        .from('payment_logs')
        .select('id,package_id,status,fulfillment_status,credits,credited_at,updated_at,profiles!payment_logs_user_id_fkey(credits)')
        .eq('id', body.paymentId).eq('user_id', user.id).eq('provider', 'dodo').single()
      if (error || !data) return jsonError('Payment not found', 404)
      const profile = Array.isArray(data.profiles) ? data.profiles[0] : data.profiles
      return jsonOk({
        paymentId: data.id,
        packageId: data.package_id,
        status: data.status,
        fulfillmentStatus: data.fulfillment_status,
        creditsGranted: data.fulfillment_status === 'fulfilled' ? data.credits : 0,
        creditedAt: data.credited_at,
        profileCredits: profile?.credits,
        updatedAt: data.updated_at,
      })
    }

    if (body.action !== 'createCheckout' || !body.packageId || !body.attemptId) return jsonError('Invalid checkout request', 400)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.attemptId)) {
      return jsonError('Invalid checkout attempt ID', 400)
    }

    const packageId = body.packageId as PackageId
    const pkg = PACKAGES[packageId]
    if (typeof packageId !== 'string' || !Object.hasOwn(PACKAGES, packageId)) return jsonError('Invalid package', 400)
    if (!user.email) return jsonError('Your account needs an email address before checkout', 400)

    // Service terms / refund policy / exact offer. Match the published legal dates.
    const version = checkoutVersion({ ...pkg, id: packageId })
    const reconfirm = () => jsonError('Refresh and confirm the current package and terms.', 409, 'TERMS_CHANGED')
    if (body.consent?.accepted !== true || body.consent.version !== version) return reconfirm()

    const dodo = await getDodoConfig(supabase)
    const environment = dodo.production ? 'live_mode' : 'test_mode'
    const productId = getProductId(pkg.productEnv, dodo.production)
    const { data: existing } = await supabase
      .from('payment_logs')
      .select('id,package_id,checkout_terms_version,provider_checkout_session_id,checkout_url,status')
      .eq('user_id', user.id).eq('checkout_attempt_id', body.attemptId).maybeSingle()
    if (existing) {
      if (existing.package_id !== packageId || existing.checkout_terms_version !== version) return reconfirm()
      if (existing.checkout_url && existing.provider_checkout_session_id) {
        return jsonOk({ checkoutUrl: existing.checkout_url, checkoutSessionId: existing.provider_checkout_session_id, paymentId: existing.id })
      }
      return jsonError('This checkout is still being created. Please retry shortly.', 409)
    }
    const { data: payment, error: paymentError } = await supabase
      .from('payment_logs')
      .insert({
        user_id: user.id, package_id: packageId, amount: pkg.price, credits: pkg.credits,
        checkout_terms_version: version, checkout_terms_accepted_at: new Date().toISOString(),
        currency: pkg.currency, provider: 'dodo', provider_product_id: productId, status: 'pending',
        fulfillment_status: 'pending', checkout_attempt_id: body.attemptId, environment,
      })
      .select().single()

    if (paymentError?.code === '23505') {
      const { data: racedPayment } = await supabase
        .from('payment_logs')
        .select('id,package_id,checkout_terms_version,provider_checkout_session_id,checkout_url')
        .eq('user_id', user.id).eq('checkout_attempt_id', body.attemptId).single()
      if (racedPayment && (racedPayment.package_id !== packageId || racedPayment.checkout_terms_version !== version)) return reconfirm()
      if (racedPayment?.checkout_url && racedPayment.provider_checkout_session_id) {
        return jsonOk({
          checkoutUrl: racedPayment.checkout_url,
          checkoutSessionId: racedPayment.provider_checkout_session_id,
          paymentId: racedPayment.id,
        })
      }
      return jsonError('This checkout is still being created. Please retry shortly.', 409)
    }
    if (paymentError || !payment) throw paymentError || new Error('Could not create payment record')

    const returnUrl = getReturnUrl(payment.id, req.headers.get('origin'))
    const cancelUrl = new URL(returnUrl)
    cancelUrl.searchParams.set('payment', 'cancelled')

    const response = await fetch(`${dodo.apiBase}/checkouts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${dodo.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': payment.id,
      },
      body: JSON.stringify({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: { email: user.email, name: user.user_metadata?.full_name || user.user_metadata?.name || undefined },
        metadata: { payment_id: payment.id, user_id: user.id, package_id: packageId, product_id: productId },
        return_url: returnUrl,
        cancel_url: cancelUrl.toString(),
      }),
    })

    if (!response.ok) {
      const rawProviderError = await response.text()
      let providerMessage = ''
      try {
        const parsed = JSON.parse(rawProviderError)
        providerMessage = String(parsed.message || parsed.error || parsed.detail || '')
      } catch {
        providerMessage = rawProviderError
      }
      providerMessage = providerMessage.replace(/[\r\n]+/g, ' ').slice(0, 240)
      console.error('Dodo checkout request failed:', response.status, providerMessage)
      await supabase.from('payment_logs').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', payment.id)
      return jsonError(
        providerMessage
          ? `Unable to start checkout: Dodo ${response.status} ${providerMessage}`
          : `Unable to start checkout: Dodo ${response.status}`,
        502,
      )
    }

    const checkout = await response.json()
    if (!checkout.checkout_url || !checkout.session_id) {
      await supabase.from('payment_logs').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', payment.id)
      return jsonError('Payment provider returned an invalid checkout session', 502)
    }

    const { error: checkoutUpdateError } = await supabase.from('payment_logs')
      .update({
        provider_checkout_session_id: checkout.session_id,
        checkout_url: checkout.checkout_url,
        checkout_started_at: payment.checkout_started_at || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', payment.id)
    if (checkoutUpdateError) throw checkoutUpdateError

    return jsonOk({ checkoutUrl: checkout.checkout_url, checkoutSessionId: checkout.session_id, paymentId: payment.id })
  } catch (error) {
    console.error('Checkout error:', (error as Error).message)
    return jsonError('Unable to start checkout')
  }
})
