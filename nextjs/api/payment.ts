import { invokeFunction } from './client'
import type { ApiResponse } from './types'

export interface CheckoutResponse {
  checkoutUrl: string
  checkoutSessionId: string
  paymentId: string
}

export interface PaymentStatusResponse {
  paymentId: string
  packageId: string
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'
  fulfillmentStatus: 'pending' | 'fulfilled' | 'failed' | 'reconciliation_required'
  creditsGranted: number
  creditedAt: string | null
  profileCredits: number
  updatedAt: string
}

export async function createCheckout(packageId: string, attemptId: string, version: string): Promise<ApiResponse<CheckoutResponse>> {
  return invokeFunction<CheckoutResponse>('payment-checkout', {
    action: 'createCheckout',
    packageId,
    attemptId,
    consent: { accepted: true, version },
  })
}

export async function getPaymentStatus(paymentId: string): Promise<ApiResponse<PaymentStatusResponse>> {
  return invokeFunction<PaymentStatusResponse>('payment-checkout', {
    action: 'getStatus',
    paymentId,
  })
}
