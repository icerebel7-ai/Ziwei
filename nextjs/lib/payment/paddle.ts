'use client'

import { paymentApi } from '@/api'
import type {
  PaymentProvider,
  ProviderStatus,
  CheckoutOptions,
  PaymentResult,
  PaymentSuccessCallback,
  PaymentCloseCallback,
} from './types'

declare global {
  interface Window {
    Paddle?: {
      Environment: { set: (env: 'sandbox' | 'production') => void }
      Initialize: (config: {
        token: string
        eventCallback?: (event: PaddleEvent) => void
      }) => void
      Checkout: {
        open: (config: {
          transactionId: string
          settings: {
            displayMode: string
            theme: string
            locale: string
            successUrl?: string
          }
        }) => void
      }
    }
  }
}

interface PaddleEvent {
  name: string
  data?: { transaction_id?: string; status?: string }
}

const PADDLE_CDN_URL = 'https://cdn.paddle.com/paddle/v2/paddle.js'

export class PaddleProvider implements PaymentProvider {
  readonly name = 'Paddle'
  private _status: ProviderStatus = 'uninitialized'
  private _sandbox = false
  private successCallbacks: PaymentSuccessCallback[] = []
  private closeCallbacks: PaymentCloseCallback[] = []

  get status(): ProviderStatus {
    return this._status
  }

  async initialize(sandbox: boolean): Promise<void> {
    if (this._status === 'ready') return

    this._sandbox = sandbox
    this._status = 'loading'

    try {
      const { data, error } = await paymentApi.getPaddleToken(sandbox)
      if (error || !data?.clientToken) {
        this._status = 'error'
        throw new Error(error?.message || 'Failed to get Paddle token')
      }

      if (window.Paddle) {
        this.initializePaddle(data.clientToken)
        return
      }

      await this.loadScript()
      this.initializePaddle(data.clientToken)
    } catch (err) {
      this._status = 'error'
      throw err
    }
  }

  async openCheckout(options: CheckoutOptions): Promise<void> {
    if (this._status !== 'ready' || !window.Paddle) {
      throw new Error('Paddle is not initialized')
    }

    const { data, error } = await paymentApi.createCheckout(
      options.priceId,
      options.userId,
      options.sandbox,
    )

    if (error || !data?.transactionId) {
      throw new Error(error?.message || 'Failed to create checkout')
    }

    window.Paddle.Checkout.open({
      transactionId: data.transactionId,
      settings: {
        displayMode: 'overlay',
        theme: 'dark',
        locale: options.locale,
        ...(options.successUrl ? { successUrl: options.successUrl } : {}),
      },
    })
  }

  onSuccess(callback: PaymentSuccessCallback): void {
    this.successCallbacks.push(callback)
  }

  onClose(callback: PaymentCloseCallback): void {
    this.closeCallbacks.push(callback)
  }

  destroy(): void {
    this.successCallbacks = []
    this.closeCallbacks = []
  }

  private loadScript(): Promise<void> {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src*="paddle.com"]')
      if (existing) existing.remove()

      const script = document.createElement('script')
      script.src = PADDLE_CDN_URL
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Failed to load Paddle.js script'))
      document.body.appendChild(script)
    })
  }

  private initializePaddle(clientToken: string): void {
    if (!window.Paddle) {
      this._status = 'error'
      throw new Error('Paddle not available after script load')
    }

    if (this._sandbox) {
      window.Paddle.Environment.set('sandbox')
    }

    window.Paddle.Initialize({
      token: clientToken,
      eventCallback: (event: PaddleEvent) => {
        if (event.name === 'checkout.completed') {
          const result: PaymentResult = {
            transactionId: event.data?.transaction_id || '',
            status: 'completed',
          }
          this.successCallbacks.forEach((cb) => cb(result))
        } else if (event.name === 'checkout.closed') {
          this.closeCallbacks.forEach((cb) => cb())
        }
      },
    })

    this._status = 'ready'
  }
}
