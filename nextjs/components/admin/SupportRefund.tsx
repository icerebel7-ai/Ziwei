import { affiliateText } from '@/i18n'
import { useEffect, useState } from 'react'
import { supportRefund } from '@/api/admin'
import type { Database } from '@/lib/supabase/types'

type Order = Exclude<Database['public']['Functions']['support_order_refund']['Returns'], string[]>

export default function SupportRefund({ zh }: { zh: boolean }) {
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
    partial: affiliateText(zh, 'partialRefund'),
    chargeback: affiliateText(zh, 'chargeback'),
    pending: affiliateText(zh, 'pending'),
    rejected: affiliateText(zh, 'rejected'),
    refunded: affiliateText(zh, 'refundClosed'),
  }
  return <fieldset disabled={busy} className="mb-6 min-w-0 space-y-3 break-all rounded-lg border border-purple-500/30 p-4 text-sm text-gray-200 [&_button]:p-2 [&_button]:text-purple-200 [&_button]:underline [&_input]:block [&_input]:w-full [&_input]:bg-gray-900 [&_input]:p-2">
    <legend>{affiliateText(zh, 'refundSupport')}</legend>
    <button onClick={() => run('pending')}>{affiliateText(zh, 'refreshPending')} ({pending.length})</button>
    {pending.map(key => <button key={key} onClick={() => run('lookup', key)}>{key}</button>)}
    <label>{affiliateText(zh, 'orderID')}<input value={id} onChange={e => { setId(e.target.value); setOrder(null) }} /></label>
    <button disabled={!id.trim()} onClick={() => run('lookup')}>{affiliateText(zh, 'findOrder')}</button>
    {failed && <p role="alert">{affiliateText(zh, 'unconfirmedCheckAccessOrderSenderAnd')}</p>}
    {order && <>
      <p>{order.environment} · {order.provider_id} · {order.paid_at} · {order.amount} {order.currency}</p>
      <p>{order.credits} {affiliateText(zh, 'creditsCurrentBalance')} {order.balance}</p>
      {order.events.map((event, i) => <p key={i}>
        {event.occurred_at} · {event.type} · {event.amount_minor ?? '—'} {event.currency} {affiliateText(zh, 'minorUnits')} · {event.conflict
          ? affiliateText(zh, 'conflict') : event.resolved ? affiliateText(zh, 'reviewed') : affiliateText(zh, 'needsReview')}
      </p>)}
      {order.status && <>
        <strong>{statuses[order.status]}</strong>
        <p>{order.source === 'email' ? affiliateText(zh, 'email') : affiliateText(zh, 'inApp')} · {order.accepted_at} · {order.intake || order.payment_id}</p>
        {order.closed_at && <p>{order.closed_at} · {order.decision}</p>}
      </>}
      {!order.status && <label>{affiliateText(zh, 'senderEmail')}<input type="email" value={email} onChange={e => setEmail(e.target.value)} /></label>}
      {(loss || !order.status || order.status === 'pending') && <>
        <label>{affiliateText(zh, 'evidenceReference')}<input value={proof} onChange={e => setProof(e.target.value)} /></label>
        {loss && <>
          <p>{affiliateText(zh, 'simulationInCentsExcludeDocumentedOverlap')}</p>
          <label>{affiliateText(zh, 'cumulativeLoss')}<input type="number" value={total} onChange={e=>setTotal(e.target.value)} /></label>
          <label>{affiliateText(zh, 'remainingNet')}<input type="number" value={net} onChange={e=>setNet(e.target.value)} /></label>
          <select className="bg-gray-900" value={policy} onChange={e=>setPolicy(e.target.value)}>
            <option value="">{affiliateText(zh, 'selectFeeAssumption')}</option>
            <option value="proportional">{affiliateText(zh, 'proportionalFees')}</option>
            <option value="retained">{affiliateText(zh, 'feesRetained')}</option>
          </select>
          <button disabled={!proof.trim() || !total || !net || !policy} onClick={()=>run('loss')}>{affiliateText(zh, 'applyLoss')}</button>
        </>}
        {!order.status ? <button disabled={!proof.trim() || !email.trim()} onClick={() => run('email')}>{affiliateText(zh, 'acceptEmailRequest')}</button> : order.status === 'pending' && <>
          <p>{affiliateText(zh, 'recordsVerifiedOutcomesOnlyNoTransfer')}</p>
          <button disabled={!proof.trim()} onClick={() => run('rejected')}>{affiliateText(zh, 'rejectAndRelease')}</button>
          <button disabled={!proof.trim()} onClick={() => run('refunded')}>{affiliateText(zh, 'confirmFullRefundReceived')}</button>
        </>}
      </>}
    </>}
  </fieldset>
}
