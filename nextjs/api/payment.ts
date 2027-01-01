import type { Database } from '@/lib/supabase/types'
import { invokeFunction, queryTable, supabase } from './client'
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

export type Debit = Pick<Database['public']['Tables']['credit_ledger']['Row'], 'id' | 'created_at' | 'delta' | 'balance_after' | 'metadata'>

export function creditUsage(userId: string, offset: number, pageSize: number) {
  return queryTable<Debit[]>(() => supabase.from('credit_ledger')
    .select('id,created_at,delta,balance_after,metadata')
    .eq('user_id', userId).eq('kind', 'consume')
    .order('created_at', { ascending: false }).order('id')
    .range(offset, offset + pageSize))
}

export function requestOrderRefund(paymentId: string) {
  return supabase.rpc('request_order_refund', { p_payment_id: paymentId })
}

export function refundOrders() {
  return supabase.rpc('my_refund_orders')
}
