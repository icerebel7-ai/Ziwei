'use client'

export type {
  PaymentProvider,
  CheckoutOptions,
  PaymentResult,
  ProviderStatus,
  PaymentSuccessCallback,
  PaymentCloseCallback,
} from './types'
export { PaddleProvider } from './paddle'

import type { PaymentProvider } from './types'
import { PaddleProvider } from './paddle'

let _instance: PaymentProvider | null = null

export function getPaymentProvider(): PaymentProvider {
  if (!_instance) {
    _instance = new PaddleProvider()
  }
  return _instance
}
