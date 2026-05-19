'use client'

export interface CheckoutOptions {
  priceId: string
  userId: string
  email?: string
  locale: string
  successUrl?: string
  sandbox: boolean
}

export interface PaymentResult {
  transactionId: string
  status: 'completed' | 'pending' | 'failed'
}

export type ProviderStatus = 'uninitialized' | 'loading' | 'ready' | 'error'

export type PaymentSuccessCallback = (result: PaymentResult) => void
export type PaymentCloseCallback = () => void

export interface PaymentProvider {
  readonly name: string
  readonly status: ProviderStatus
  initialize(sandbox: boolean): Promise<void>
  openCheckout(options: CheckoutOptions): Promise<void>
  onSuccess(callback: PaymentSuccessCallback): void
  onClose(callback: PaymentCloseCallback): void
  destroy(): void
}
