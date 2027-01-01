import { useLanguage } from '@/contexts/LanguageContext'
import { useEffect, useState } from 'react'
import { supportRefund } from '@/api/admin'
import type { Database } from '@/lib/supabase/types'

type Order = Exclude<Database['public']['Functions']['support_order_refund']['Returns'], string[]>

export default function SupportRefund() {
  const { t } = useLanguage()
  const [pending, setPending] = useState<string[]>([])
  const [id, setId] = useState('')
  const [email, setEmail] = useState('')
  const [proof, setProof] = useState('')
  const [order, setOrder] = useState<Order | null>(null)
  const [failed, setFailed] = useState(false)
  const [total, setTotal] = useState('')
  const [net, setNet] = useState('')
  const [policy, setPolicy] = useState('')
  const loss = order?.environment === 'test_mode' && order.events.some(e =>
    !e.resolved && ['refund.succeeded','dispute.lost','dispute.expired','dispute.accepted'].includes(e.type))
  const [busy, setBusy] = useState(false)

  async function run(action: string, key = id.trim()) {
    setBusy(true)
    setFailed(false)
    try {
      const { data, error } = await supportRefund(action, key, { total, net, policy, proof, email })
      if (error || !data) throw error
      if (Array.isArray(data)) setPending(data)
      else {
        setId(data.payment_id)
        setOrder(data)
        setEmail('')
        setProof('')
        setTotal('')
        setNet('')
        setPolicy('')
        setPending(ids => data.status === 'pending'
          ? Array.from(new Set([...ids, data.payment_id])) : ids.filter(i => i !== data.payment_id))
      }
    } catch {
      setFailed(true)
      if (action === 'lookup' || action === 'pending') setOrder(null)
      if (action === 'pending') setPending([])
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => { void run('pending') }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const statuses = {
    partial: t('affiliate.partialRefund'),
    chargeback: t('affiliate.chargeback'),
    pending: t('affiliate.pending'),
    rejected: t('affiliate.rejected'),
    refunded: t('affiliate.refundClosed'),
  }
  return <fieldset disabled={busy} className="mb-6 min-w-0 space-y-3 break-all rounded-lg border border-purple-500/30 p-4 text-sm text-gray-200 [&_button]:p-2 [&_button]:text-purple-200 [&_button]:underline [&_input]:block [&_input]:w-full [&_input]:bg-gray-900 [&_input]:p-2">
    <legend>{t('affiliate.refundSupport')}</legend>
    <button onClick={() => run('pending')}>{t('affiliate.refreshPending')} ({pending.length})</button>
    {pending.map(key => <button key={key} onClick={() => run('lookup', key)}>{key}</button>)}
    <label>{t('affiliate.orderID')}<input value={id} onChange={e => { setId(e.target.value); setOrder(null) }} /></label>
    <button disabled={!id.trim()} onClick={() => run('lookup')}>{t('affiliate.findOrder')}</button>
    {failed && <p role="alert">{t('affiliate.unconfirmedCheckAccessOrderSenderAnd')}</p>}
    {order && <>
      <p>{order.environment} · {order.provider_id} · {order.paid_at} · {order.amount} {order.currency}</p>
      <p>{order.credits} {t('affiliate.creditsCurrentBalance')} {order.balance}</p>
      {order.events.map((event, i) => <p key={i}>
        {event.occurred_at} · {event.type} · {event.amount_minor ?? '—'} {event.currency} {t('affiliate.minorUnits')} · {event.conflict
          ? t('affiliate.conflict') : event.resolved ? t('affiliate.reviewed') : t('affiliate.needsReview')}
      </p>)}
      {order.status && <>
        <strong>{statuses[order.status]}</strong>
        <p>{order.source === 'email' ? t('affiliate.email') : t('affiliate.inApp')} · {order.accepted_at} · {order.intake || order.payment_id}</p>
        {order.closed_at && <p>{order.closed_at} · {order.decision}</p>}
      </>}
      {!order.status && <label>{t('affiliate.senderEmail')}<input type="email" value={email} onChange={e => setEmail(e.target.value)} /></label>}
      {(loss || !order.status || order.status === 'pending') && <>
        <label>{t('affiliate.evidenceReference')}<input value={proof} onChange={e => setProof(e.target.value)} /></label>
        {loss && <>
          <p>{t('affiliate.simulationInCentsExcludeDocumentedOverlap')}</p>
          <label>{t('affiliate.cumulativeLoss')}<input type="number" value={total} onChange={e=>setTotal(e.target.value)} /></label>
          <label>{t('affiliate.remainingNet')}<input type="number" value={net} onChange={e=>setNet(e.target.value)} /></label>
          <select className="bg-gray-900" value={policy} onChange={e=>setPolicy(e.target.value)}>
            <option value="">{t('affiliate.selectFeeAssumption')}</option>
            <option value="proportional">{t('affiliate.proportionalFees')}</option>
            <option value="retained">{t('affiliate.feesRetained')}</option>
          </select>
          <button disabled={!proof.trim() || !total || !net || !policy} onClick={()=>run('loss')}>{t('affiliate.applyLoss')}</button>
        </>}
        {!order.status ? <button disabled={!proof.trim() || !email.trim()} onClick={() => run('email')}>{t('affiliate.acceptEmailRequest')}</button> : order.status === 'pending' && <>
          <p>{t('affiliate.recordsVerifiedOutcomesOnlyNoTransfer')}</p>
          <button disabled={!proof.trim()} onClick={() => run('rejected')}>{t('affiliate.rejectAndRelease')}</button>
          <button disabled={!proof.trim()} onClick={() => run('refunded')}>{t('affiliate.confirmFullRefundReceived')}</button>
        </>}
      </>}
    </>}
  </fieldset>
}
