import { invokeFunction } from './client'
import type { ApiResponse } from './types'

export interface PaddleTokenResponse {
  clientToken: string
}

export interface CheckoutResponse {
  transactionId: string
  paymentId?: string
}

export async function getPaddleToken(
  sandbox: boolean,
): Promise<ApiResponse<PaddleTokenResponse>> {
  return invokeFunction<PaddleTokenResponse>('payment-checkout', {
    action: 'getToken',
    sandbox,
  })
}

export async function createCheckout(
  packageId: string,
  userId: string,
  sandbox: boolean,
): Promise<ApiResponse<CheckoutResponse>> {
  return invokeFunction<CheckoutResponse>('payment-checkout', {
    action: 'createCheckout',
    packageId,
    userId,
    sandbox,
  })
}
