import { useEffect, useState } from 'react'
import { supabase } from '@/api/client'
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
      const { data, error } = action === 'loss'
        ? await supabase.rpc('reconcile_order_loss', {
          p_id: key, p_total: Number(total), p_net: Number(net), p_policy: policy, p_proof: proof.trim(),
        })
        : await supabase.rpc('support_order_refund', {
        p_payment_id: action === 'pending' ? null : key, p_action: action,
        p_evidence: proof.trim(), p_email: email.trim(),
      })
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

  const statuses = zh ? { partial: '部分退款', chargeback: '拒付', pending: '处理中', rejected: '已驳回', refunded: '已全退' }
    : { partial: 'Partial refund', chargeback: 'Chargeback', pending: 'Pending', rejected: 'Rejected', refunded: 'Fully refunded' }
  return <fieldset disabled={busy} className="mb-6 min-w-0 space-y-3 break-all rounded-lg border border-purple-500/30 p-4 text-sm text-gray-200 [&_button]:p-2 [&_button]:text-purple-200 [&_button]:underline [&_input]:block [&_input]:w-full [&_input]:bg-gray-900 [&_input]:p-2">
    <legend>{zh ? '退款客服' : 'Refund support'}</legend>
    <button onClick={() => run('pending')}>{zh ? '刷新待处理' : 'Refresh pending'} ({pending.length})</button>
    {pending.map(key => <button key={key} onClick={() => run('lookup', key)}>{key}</button>)}
    <label>{zh ? '订单号' : 'Order ID'}<input value={id} onChange={e => { setId(e.target.value); setOrder(null) }} /></label>
    <button disabled={!id.trim()} onClick={() => run('lookup')}>{zh ? '查询原单' : 'Find order'}</button>
    {failed && <p role="alert">{zh ? '操作未确认。请核对权限、订单、邮箱与渠道事实后重新查询。' : 'Unconfirmed. Check access, order, sender and provider records, then look up the order again.'}</p>}
    {order && <>
      <p>{order.environment} · {order.provider_id} · {order.paid_at} · {order.amount} {order.currency}</p>
      <p>{order.credits} {zh ? '积分，当前余额' : 'credits, current balance'} {order.balance}</p>
      {order.events.map((event, i) => <p key={i}>
        {event.occurred_at} · {event.type} · {event.amount_minor ?? '—'} {event.currency} {zh ? '最小货币单位' : 'minor units'} · {event.conflict
          ? (zh ? '冲突' : 'Conflict') : event.resolved ? (zh ? '已复核' : 'Reviewed') : (zh ? '待复核' : 'Needs review')}
      </p>)}
      {order.status && <>
        <strong>{statuses[order.status]}</strong>
        <p>{order.source === 'email' ? (zh ? '邮件' : 'Email') : (zh ? '站内' : 'In app')} · {order.accepted_at} · {order.intake || order.payment_id}</p>
        {order.closed_at && <p>{order.closed_at} · {order.decision}</p>}
      </>}
      {!order.status && <label>{zh ? '发件邮箱' : 'Sender email'}<input type="email" value={email} onChange={e => setEmail(e.target.value)} /></label>}
      {(loss || !order.status || order.status === 'pending') && <>
        <label>{zh ? '凭证编号' : 'Evidence reference'}<input value={proof} onChange={e => setProof(e.target.value)} /></label>
        {loss && <>
          <p>{zh ? '仅演练，单位为美分。按凭证扣除重叠金额，无佣金填净额 0。' : 'Simulation in cents. Exclude documented overlap. Enter zero net for orders without commission.'}</p>
          <label>{zh ? '累计损失' : 'Cumulative loss'}<input type="number" value={total} onChange={e=>setTotal(e.target.value)} /></label>
          <label>{zh ? '剩余净额' : 'Remaining net'}<input type="number" value={net} onChange={e=>setNet(e.target.value)} /></label>
          <select className="bg-gray-900" value={policy} onChange={e=>setPolicy(e.target.value)}>
            <option value="">{zh ? '选择费用假设' : 'Select fee assumption'}</option>
            <option value="proportional">{zh ? '按比例退费' : 'Proportional fees'}</option>
            <option value="retained">{zh ? '原费用不退' : 'Fees retained'}</option>
          </select>
          <button disabled={!proof.trim() || !total || !net || !policy} onClick={()=>run('loss')}>{zh ? '复算损失' : 'Apply loss'}</button>
        </>}
        {!order.status ? <button disabled={!proof.trim() || !email.trim()} onClick={() => run('email')}>{zh ? '受理邮件申请' : 'Accept email request'}</button> : order.status === 'pending' && <>
          <p>{zh ? '仅记录核实结果，不发起转账。部分退、拒付及冲突交财务复核。' : 'Records verified outcomes only. No transfer. Refer partial refunds, disputes and conflicts to finance.'}</p>
          <button disabled={!proof.trim()} onClick={() => run('rejected')}>{zh ? '驳回并解冻' : 'Reject and release'}</button>
          <button disabled={!proof.trim()} onClick={() => run('refunded')}>{zh ? '确认已全退' : 'Confirm full refund received'}</button>
        </>}
      </>}
    </>}
  </fieldset>
}
