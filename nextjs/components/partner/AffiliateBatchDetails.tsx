'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import AffiliateReceipts from './AffiliateReceipts'
import { useAuth } from '@/contexts/AuthContext'
import { affiliateOperations } from '@/api/affiliate-operations'
import { affiliateOperationMessageKey } from '@/lib/affiliate-operations'
import { useLanguage } from '@/contexts/LanguageContext'
import type { AffiliateBatch, AffiliateBatchDetail } from '@/types/affiliate'
import { batchCsvFilename, formatExactMinor } from '@/lib/affiliate-batch-csv'

function displayAmount(value: string, currency: string, zh: boolean) {
  try { return formatExactMinor(value, currency) } catch { return zh ? '金额待核' : 'Amount requires review' }
}

function RuleSnapshot({ snapshot, zh }: { snapshot: Record<string, unknown>; zh: boolean }) {
  const rawRate = String(snapshot.rate_bps ?? '')
  const rate = /^[0-9]{1,5}$/.test(rawRate) && BigInt(rawRate) <= BigInt(10000)
    ? (BigInt(rawRate) / BigInt(100)).toString() + '.' + (BigInt(rawRate) % BigInt(100)).toString().padStart(2, '0') + '%' : '—'
  const modes: Record<string, [string, string]> = { registration: ['注册窗口内复购', 'Repeat purchases within registration window'], first_only: ['仅首单', 'First purchase only'], limited: ['限期复购', 'Limited repeat purchases'], lifetime: ['无固定期限', 'No fixed end date'] }
  const mode = modes[String(snapshot.mode)]?.[zh ? 0 : 1] || (zh ? '待核实' : 'Unverified')
  const scalar = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : '—'
  const fields = [
    [zh ? '适用订单' : 'Purchase type', snapshot.first_order === true ? (zh ? '首单' : 'First purchase') : snapshot.first_order === false ? (zh ? '复购' : 'Repeat purchase') : '—'],
    [zh ? '计佣比例' : 'Commission rate', rate],
    [zh ? '复购模式' : 'Repeat purchase mode', mode],
    [zh ? '期限（月）' : 'Term (months)', snapshot.mode === 'limited' ? scalar(snapshot.months) : '—'],
    [zh ? '规则版本' : 'Rule reference', scalar(snapshot.rule_id)],
    [zh ? '条款状态' : 'Policy status', snapshot.policy_status === 'unconfirmed' ? (zh ? '测试条款，尚未确认' : 'Test policy, unconfirmed') : (zh ? '按订单记录核对' : 'Refer to the recorded order policy')],
  ]
  return <dl className="space-y-2 rounded-lg bg-black/20 p-3 text-sm">{fields.map(([label, value]) => <div key={label} className="grid min-w-0 gap-1 sm:grid-cols-2"><dt className="text-gray-400">{label}</dt><dd className="min-w-0 break-all text-gray-300">{value}</dd></div>)}</dl>
}

export default function AffiliateBatchDetails({ batch, language, admin }: { batch: AffiliateBatch; language: string; admin: boolean }) {
  const batchId = batch.id
  const [confirmed, setConfirmed] = useState<{ actor: string; channel: string }>()
  const { t } = useLanguage()
  const { user } = useAuth()
  const identity = user?.id || null
  const identityRef = useRef(identity)
  identityRef.current = identity
  const request = useRef(0)
  const [openedFor, setOpenedFor] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<{ userId: string; data: AffiliateBatchDetail } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const zh = language === 'zh'
  const opened = Boolean(identity && openedFor === identity)
  const detail = opened && loaded?.userId === identity ? loaded.data : null

  useEffect(() => {
    request.current++
    setOpenedFor(null); setLoaded(null); setBusy(false); setError(''); setNotice('')
    return () => { request.current++ }
  }, [identity, batchId])

  const fetchDetail = async (download = false) => {
    if (!identity || busy) return
    const currentUser = identity
    const sequence = ++request.current
    setOpenedFor(currentUser); setBusy(true); setError(''); setNotice('')
    if (!download) setLoaded(null)
    try {
      const response = download
        ? await affiliateOperations.exportBatch(batchId)
        : await affiliateOperations.batchDetail(batchId)
      if (request.current !== sequence || identityRef.current !== currentUser || response.discarded) return
      if (!response.data) {
        if (response.category === 'unauthenticated' || response.category === 'forbidden') setLoaded(null)
        throw new Error(response.code === 'INCOMPLETE_BATCH'
          ? (t('affiliateOperations.incompleteBatch'))
          : t(affiliateOperationMessageKey(response)))
      }
      const data = response.data
      setLoaded({ userId: currentUser, data: 'detail' in data ? data.detail : data })
      if ('csv' in data) {
        const { csv } = data
        const filename = batchCsvFilename(batchId)
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
        const link = document.createElement('a')
        link.href = url; link.download = filename
        document.body.appendChild(link); link.click(); link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        setNotice(zh ? 'CSV 下载已开始；批次状态未改变。' : 'CSV download started. The batch status is unchanged.')
      }
    } catch (failure) {
      if (request.current !== sequence || identityRef.current !== currentUser) return
      setError(failure instanceof Error ? failure.message : (zh ? '操作失败，请重试。' : 'Action failed. Retry.'))
    } finally {
      if (request.current === sequence && identityRef.current === currentUser) setBusy(false)
    }
  }

  const channel = batch.reconciliation?.channel_id || (confirmed?.actor === identity ? confirmed?.channel : null)
  const close = () => { request.current++; setOpenedFor(null); setLoaded(null); setBusy(false); setError(''); setNotice('') }
  return <div className="mt-3 min-w-0">
    {admin && batch.lookup_result === 'success' && <p className="mb-2 break-all text-sm text-purple-200">
      {channel ? (zh ? '已对账' : 'Reconciled') + ' · ' + channel : (zh ? '查款成功，待独立对账' : 'Lookup successful, awaiting independent reconciliation')}
      {batch.reconciliation && <> · {batch.reconciliation.verified_at} · {batch.reconciliation.verifier} · {batch.reconciliation.receipt_id}</>}
    </p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="secondary" disabled={busy || !identity} aria-expanded={opened} onClick={() => opened ? close() : void fetchDetail()}>{opened ? (zh ? '收起明细' : 'Hide details') : (zh ? '查看明细' : 'View details')}</Button>
      {detail && <Button type="button" variant="secondary" disabled={busy || !detail.composition_complete} onClick={() => void fetchDetail(true)}>{zh ? '下载批次 CSV' : 'Download batch CSV'}</Button>}
    </div>
    {opened && <div className="mt-3 space-y-3 rounded-lg border border-white/10 p-3">
      <p className="text-sm leading-relaxed text-gray-400">{zh ? '明细按生成批次时的组成核对；查看和下载不会确认付款，也不会释放占用。' : 'Details preserve the composition recorded when the batch was created. Viewing or downloading does not confirm payment or release reserved funds.'}</p>
      {busy && <p role="status" className="text-sm text-gray-300">{zh ? '正在读取并核验批次…' : 'Loading and checking the batch…'}</p>}
      {error && <div role="alert" className="text-sm text-rose-200">{error}<Button type="button" variant="ghost" disabled={busy} onClick={() => void fetchDetail()}>{zh ? '重新加载明细' : 'Reload details'}</Button></div>}
      {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
      {detail && <>
        <AffiliateReceipts batchId={batchId}
          onReconciled={admin && batch.can_reconcile && identity && !channel
            ? value => setConfirmed({ actor: identity, channel: value }) : undefined} admin={admin} zh={zh} onScopeLost={() => { setLoaded(null); setError(t('affiliateOperations.forbidden')) }} />
        <p className="break-words text-sm font-medium tabular-nums text-white">{zh ? '批次金额' : 'Batch amount'}: {displayAmount(detail.batch.amount_minor, detail.batch.currency, zh)}</p>
        {!detail.composition_complete && <p role="alert" className="text-sm text-amber-200">{zh ? '历史组成不完整或金额无法核对，暂不能导出完整结算单。保留现有记录，不自动重建。' : 'The historical composition is incomplete or does not reconcile. A complete settlement CSV cannot be exported. Existing records are retained without reconstruction.'}</p>}
        {!detail.items.length ? <p className="text-sm text-gray-400">{zh ? '暂无可核对的明细。' : 'No composition details are available.'}</p> : <ul className="space-y-3">
          {detail.items.map(item => <li key={item.ledger_id} className="min-w-0 rounded-lg border border-white/10 p-3">
            <div className="flex flex-wrap justify-between gap-2"><p className="text-sm text-gray-300">{item.kind === 'refund' ? (zh ? '退款冲回' : 'Refund reversal') : item.kind === 'commission' ? (zh ? '订单佣金' : 'Order commission') : (zh ? '账本记录' : 'Ledger entry')}</p><p className="break-all text-sm tabular-nums text-white">{displayAmount(item.delta_minor, item.currency, zh)}</p></div>
            <p className="mt-2 break-all font-mono text-xs text-gray-400">{zh ? '订单' : 'Order'}: {item.payment_id}</p>
            <p className="mt-1 break-all font-mono text-xs text-gray-400">{zh ? '账本记录' : 'Ledger entry'}: {item.ledger_id}</p>
            <details className="mt-3">
              <summary className="min-h-11 cursor-pointer py-3 text-sm text-purple-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400">{zh ? '查看该订单的历史规则快照' : 'View the order’s historical rule snapshot'}</summary>
              <RuleSnapshot snapshot={item.rule_snapshot} zh={zh} />
            </details>
          </li>)}
        </ul>}
      </>}
    </div>}
  </div>
}
