import { formatTranslation } from '@/i18n'
import { useLanguage } from '@/contexts/LanguageContext'
import { useState } from 'react'
import { requestOrderRefund, refundOrders } from '@/api/payment'
import type { Database } from '@/lib/supabase/types'

type Orders = Database['public']['Functions']['my_refund_orders']['Returns']

export default function RefundOrders({ refreshProfile }: { refreshProfile: () => Promise<void> }) {
  const { language, t } = useLanguage()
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
      <summary className="cursor-pointer py-2">{t('affiliate.ordersAndRefunds')}</summary>
      <p>{t('affiliate.refundEligibility')}</p>
      <button className="py-3 underline" disabled={busy} onClick={() => refresh()}>
        {busy ? '…' : t('affiliate.refreshOrders')}
      </button>
      {failed && <p role="alert">{t('affiliate.couldNotConfirmRefundStatusRefresh')}</p>}
      {!orders.length && !busy && !failed && <p>{t('affiliate.noOrdersYet')}</p>}
      {!orders.length && !busy && <a className="underline" href="mailto:whatsfate@yeah.net">
        {t('affiliate.missingOrderAppealByEmail')}
      </a>}
      {orders.map(order => (
        <div key={order.payment_id} className="border-t border-white/10 py-3">
          <p>{new Date(order.ordered_at).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US')} · {order.credits} {t('affiliate.credits')}</p>
          <p className="break-all text-gray-400">{order.payment_id}</p>
          {order.refund_status === 'partial' && <p>{t('affiliate.partialRefundCreditsAdjusted')}</p>}
          {order.refund_status === 'chargeback' && <p>{t('affiliate.chargebackCreditsAdjusted')}</p>}
          {order.refund_status === 'pending' && <p>{formatTranslation(t('affiliate.frozenCredits'), order.credits)}</p>}
          {order.refund_status === 'rejected' && <p>{t('affiliate.rejectedCreditsReleased')}</p>}
          {order.refund_status === 'refunded' && <p>{t('affiliate.fullyRefunded')}</p>}
          {order.eligible && <button className="mr-5 py-3 text-purple-200 underline" disabled={busy}
            onClick={() => refresh(order.payment_id)}>{t('affiliate.requestFullRefund')}</button>}
          <a className="inline-block py-3 underline" href={`mailto:whatsfate@yeah.net?subject=WhatsFate%20${order.payment_id}`}>
            {t('affiliate.appealByEmail')}
          </a>
        </div>
      ))}
    </details>
  )
}
