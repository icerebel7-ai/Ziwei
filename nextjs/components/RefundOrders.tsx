import { affiliateText } from '@/i18n'
import { useState } from 'react'
import { requestOrderRefund, refundOrders } from '@/api/payment'
import type { Database } from '@/lib/supabase/types'

type Orders = Database['public']['Functions']['my_refund_orders']['Returns']

export default function RefundOrders({ zh, refreshProfile }: { zh: boolean; refreshProfile: () => Promise<void> }) {
  const [orders, setOrders] = useState<Orders>([])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function refresh(paymentId?: string) {
    setBusy(true)
    setFailed(false)
    try {
      if (paymentId) {
        const { error } = await requestOrderRefund(paymentId)
        if (error) setFailed(true)
      }
      await refreshProfile()
      const { data, error } = await refundOrders()
      if (error) throw error
      setOrders(data)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <details className="mb-4 text-sm text-gray-200" onToggle={event => {
      if (!busy && event.currentTarget.open) void refresh()
    }}>
      <summary className="cursor-pointer py-2">{affiliateText(zh, 'ordersAndRefunds')}</summary>
      <p>{affiliateText(zh, 'refundEligibility')}</p>
      <button className="py-3 underline" disabled={busy} onClick={() => refresh()}>
        {busy ? '…' : affiliateText(zh, 'refreshOrders')}
      </button>
      {failed && <p role="alert">{affiliateText(zh, 'couldNotConfirmRefundStatusRefresh')}</p>}
      {!orders.length && !busy && !failed && <p>{affiliateText(zh, 'noOrdersYet')}</p>}
      {!orders.length && !busy && <a className="underline" href="mailto:whatsfate@yeah.net">
        {affiliateText(zh, 'missingOrderAppealByEmail')}
      </a>}
      {orders.map(order => (
        <div key={order.payment_id} className="border-t border-white/10 py-3">
          <p>{new Date(order.ordered_at).toLocaleString(zh ? 'zh-CN' : 'en-US')} · {order.credits} {affiliateText(zh, 'credits')}</p>
          <p className="break-all text-gray-400">{order.payment_id}</p>
          {order.refund_status === 'partial' && <p>{affiliateText(zh, 'partialRefundCreditsAdjusted')}</p>}
          {order.refund_status === 'chargeback' && <p>{affiliateText(zh, 'chargebackCreditsAdjusted')}</p>}
          {order.refund_status === 'pending' && <p>{affiliateText(zh, 'frozenCredits', order.credits)}</p>}
          {order.refund_status === 'rejected' && <p>{affiliateText(zh, 'rejectedCreditsReleased')}</p>}
          {order.refund_status === 'refunded' && <p>{affiliateText(zh, 'fullyRefunded')}</p>}
          {order.eligible && <button className="mr-5 py-3 text-purple-200 underline" disabled={busy}
            onClick={() => refresh(order.payment_id)}>{affiliateText(zh, 'requestFullRefund')}</button>}
          <a className="inline-block py-3 underline" href={`mailto:whatsfate@yeah.net?subject=WhatsFate%20${order.payment_id}`}>
            {affiliateText(zh, 'appealByEmail')}
          </a>
        </div>
      ))}
    </details>
  )
}
