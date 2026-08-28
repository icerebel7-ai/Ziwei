import { invokeFunction } from './client'
import type { ApiResponse } from './types'

export interface CheckoutResponse {
  checkoutUrl: string
  checkoutSessionId: string
  paymentId: string
}

export interface PaymentStatusResponse {
  paymentId: string
  status: 'pending' | 'completed' | 'failed' | 'cancelled'
}

export async function createCheckout(packageId: string): Promise<ApiResponse<CheckoutResponse>> {
  return invokeFunction<CheckoutResponse>('payment-checkout', {
    action: 'createCheckout',
    packageId,
  })
}

export async function getPaymentStatus(paymentId: string): Promise<ApiResponse<PaymentStatusResponse>> {
  return invokeFunction<PaymentStatusResponse>('payment-checkout', {
    action: 'getStatus',
    paymentId,
  })
}
