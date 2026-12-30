import { useState } from 'react'
import { supabase } from '@/api/client'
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
        const { error } = await supabase.rpc('request_order_refund', { p_payment_id: paymentId })
        if (error) setFailed(true)
      }
      await refreshProfile()
      const { data, error } = await supabase.rpc('my_refund_orders')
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
      <summary className="cursor-pointer py-2">{zh ? '订单与退款' : 'Orders and refunds'}</summary>
      <p>{zh ? '付款后不足 336 小时且整批未用可申请。受理后立即冻结该批积分。已用、过期、未到账或重复扣款可邮件申诉。'
        : 'Request within 336 hours of payment for an entirely unused purchase. Acceptance immediately freezes those credits. Appeal by email for used, expired, missing or duplicate purchases.'}</p>
      <button className="py-3 underline" disabled={busy} onClick={() => refresh()}>
        {busy ? '…' : zh ? '刷新订单' : 'Refresh orders'}
      </button>
      {failed && <p role="alert">{zh ? '无法确认退款状态，请刷新订单或申诉。' : 'Could not confirm refund status. Refresh orders or appeal.'}</p>}
      {!orders.length && !busy && !failed && <p>{zh ? '暂无订单' : 'No orders yet'}</p>}
      {!orders.length && !busy && <a className="underline" href="mailto:whatsfate@yeah.net">
        {zh ? '找不到订单？邮件申诉' : 'Missing order? Appeal by email'}
      </a>}
      {orders.map(order => (
        <div key={order.payment_id} className="border-t border-white/10 py-3">
          <p>{new Date(order.ordered_at).toLocaleString(zh ? 'zh-CN' : 'en-US')} · {order.credits} {zh ? '积分' : 'credits'}</p>
          <p className="break-all text-gray-400">{order.payment_id}</p>
          {order.refund_status === 'partial' && <p>{zh ? '部分退款，积分已调整' : 'Partial refund · credits adjusted'}</p>}
          {order.refund_status === 'chargeback' && <p>{zh ? '拒付，积分已调整' : 'Chargeback · credits adjusted'}</p>}
          {order.refund_status === 'pending' && <p>{zh ? `处理中，冻结 ${order.credits} 积分` : `Pending · ${order.credits} credits frozen`}</p>}
          {order.refund_status === 'rejected' && <p>{zh ? '已驳回，积分已解冻' : 'Rejected · credits released'}</p>}
          {order.refund_status === 'refunded' && <p>{zh ? '已全额退款' : 'Fully refunded'}</p>}
          {order.eligible && <button className="mr-5 py-3 text-purple-200 underline" disabled={busy}
            onClick={() => refresh(order.payment_id)}>{zh ? '申请整单退款' : 'Request full refund'}</button>}
          <a className="inline-block py-3 underline" href={`mailto:whatsfate@yeah.net?subject=WhatsFate%20${order.payment_id}`}>
            {zh ? '邮件申诉' : 'Appeal by email'}
          </a>
        </div>
      ))}
    </details>
  )
}
