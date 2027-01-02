'use client'

import type { TranslationKey, Translator } from '@/i18n'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import AffiliateReceipts from './AffiliateReceipts'
import { useAuth } from '@/contexts/AuthContext'
import { affiliateOperations } from '@/api/affiliate-operations'
import { affiliateOperationMessageKey } from '@/lib/affiliate-operations'
import { useLanguage } from '@/contexts/LanguageContext'
import type { AffiliateBatch, AffiliateBatchDetail } from '@/types/affiliate'
import { batchCsvFilename, formatExactMinor } from '@/lib/affiliate-batch-csv'

function displayAmount(value: string, currency: string, t: Translator) {
  try { return formatExactMinor(value, currency) } catch { return t('affiliate.amountRequiresReview') }
}

function RuleSnapshot({ snapshot }: { snapshot: Record<string, unknown> }) {
  const { t } = useLanguage()
  const rawRate = String(snapshot.rate_bps ?? '')
  const rate = /^[0-9]{1,5}$/.test(rawRate) && BigInt(rawRate) <= BigInt(10000)
    ? (BigInt(rawRate) / BigInt(100)).toString() + '.' + (BigInt(rawRate) % BigInt(100)).toString().padStart(2, '0') + '%' : '—'
  const modes: Record<string, string> = { registration: t('affiliate.repeatPurchasesWithinRegistrationWindow'), first_only: t('affiliate.firstPurchaseOnly'), limited: t('affiliate.limitedRepeatPurchases'), lifetime: t('affiliate.noFixedEndDate') }
  const mode = modes[String(snapshot.mode)] || t('affiliate.unverified')
  const scalar = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : '—'
  const fields = [
    [t('affiliate.purchaseType'), snapshot.first_order === true ? t('affiliate.firstPurchase') : snapshot.first_order === false ? t('affiliate.repeatPurchase') : '—'],
    [t('affiliate.commissionRate'), rate],
    [t('affiliate.repeatPurchaseMode'), mode],
    [t('affiliate.termMonths'), snapshot.mode === 'limited' ? scalar(snapshot.months) : '—'],
    [t('affiliate.ruleReference'), scalar(snapshot.rule_id)],
    [t('affiliate.policyStatus'), snapshot.policy_status === 'unconfirmed' ? t('affiliate.testPolicyUnconfirmed') : t('affiliate.referToTheRecordedOrderPolicy')],
  ]
  return <dl className="space-y-2 rounded-lg bg-black/20 p-3 text-sm">{fields.map(([label, value]) => <div key={label} className="grid min-w-0 gap-1 sm:grid-cols-2"><dt className="text-gray-400">{label}</dt><dd className="min-w-0 break-all text-gray-300">{value}</dd></div>)}</dl>
}

export default function AffiliateBatchDetails({ batch, admin }: { batch: AffiliateBatch; admin: boolean }) {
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
  const [error, setError] = useState<TranslationKey>()
  const [notice, setNotice] = useState(false)
  const opened = Boolean(identity && openedFor === identity)
  const detail = opened && loaded?.userId === identity ? loaded.data : null

  useEffect(() => {
    request.current++
    setOpenedFor(null); setLoaded(null); setBusy(false); setError(undefined); setNotice(false)
    return () => { request.current++ }
  }, [identity, batchId])

  const fetchDetail = async (download = false) => {
    if (!identity || busy) return
    const currentUser = identity
    const sequence = ++request.current
    setOpenedFor(currentUser); setBusy(true); setError(undefined); setNotice(false)
    if (!download) setLoaded(null)
    try {
      const response = download
        ? await affiliateOperations.exportBatch(batchId)
        : await affiliateOperations.batchDetail(batchId)
      if (request.current !== sequence || identityRef.current !== currentUser || response.discarded) return
      if (!response.data) {
        if (response.category === 'unauthenticated' || response.category === 'forbidden') setLoaded(null)
        setError(response.code === 'INCOMPLETE_BATCH'
          ? 'affiliateOperations.incompleteBatch'
          : affiliateOperationMessageKey(response))
        return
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
        setNotice(true)
      }
    } catch {
      if (request.current !== sequence || identityRef.current !== currentUser) return
      setError('affiliate.actionFailedRetry')
    } finally {
      if (request.current === sequence && identityRef.current === currentUser) setBusy(false)
    }
  }

  const channel = batch.reconciliation?.channel_id || (confirmed?.actor === identity ? confirmed?.channel : null)
  const close = () => { request.current++; setOpenedFor(null); setLoaded(null); setBusy(false); setError(undefined); setNotice(false) }
  return <div className="mt-3 min-w-0">
    {admin && batch.lookup_result === 'success' && <p className="mb-2 break-all text-sm text-purple-200">
      {channel ? t('affiliate.reconciled') + ' · ' + channel : t('affiliate.lookupSuccessfulAwaitingIndependentReconciliation')}
      {batch.reconciliation && <> · {batch.reconciliation.verified_at} · {batch.reconciliation.verifier} · {batch.reconciliation.receipt_id}</>}
    </p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="secondary" disabled={busy || !identity} aria-expanded={opened} onClick={() => opened ? close() : void fetchDetail()}>{opened ? t('affiliate.hideDetails') : t('affiliate.viewDetails')}</Button>
      {detail && <Button type="button" variant="secondary" disabled={busy || !detail.composition_complete} onClick={() => void fetchDetail(true)}>{t('affiliate.downloadBatchCSV')}</Button>}
    </div>
    {opened && <div className="mt-3 space-y-3 rounded-lg border border-white/10 p-3">
      <p className="text-sm leading-relaxed text-gray-400">{t('affiliate.detailsPreserveTheCompositionRecordedWhen')}</p>
      {busy && <p role="status" className="text-sm text-gray-300">{t('affiliate.loadingAndCheckingTheBatch')}</p>}
      {error && <div role="alert" className="text-sm text-rose-200">{t(error)}<Button type="button" variant="ghost" disabled={busy} onClick={() => void fetchDetail()}>{t('affiliate.reloadDetails')}</Button></div>}
      {notice && <p role="status" className="text-sm text-emerald-300">{t('affiliate.csvDownloadStartedTheBatchStatus')}</p>}
      {detail && <>
        <AffiliateReceipts batchId={batchId}
          onReconciled={admin && batch.can_reconcile && identity && !channel
            ? value => setConfirmed({ actor: identity, channel: value }) : undefined} admin={admin} onScopeLost={() => { setLoaded(null); setError('affiliateOperations.forbidden') }} />
        <p className="break-words text-sm font-medium tabular-nums text-white">{t('affiliate.batchAmount')}: {displayAmount(detail.batch.amount_minor, detail.batch.currency, t)}</p>
        {!detail.composition_complete && <p role="alert" className="text-sm text-amber-200">{t('affiliate.theHistoricalCompositionIsIncompleteOr')}</p>}
        {!detail.items.length ? <p className="text-sm text-gray-400">{t('affiliate.noCompositionDetailsAreAvailable')}</p> : <ul className="space-y-3">
          {detail.items.map(item => <li key={item.ledger_id} className="min-w-0 rounded-lg border border-white/10 p-3">
            <div className="flex flex-wrap justify-between gap-2"><p className="text-sm text-gray-300">{item.kind === 'refund' ? t('affiliate.refundReversal') : item.kind === 'commission' ? t('affiliate.orderCommission') : t('affiliate.ledgerEntry')}</p><p className="break-all text-sm tabular-nums text-white">{displayAmount(item.delta_minor, item.currency, t)}</p></div>
            <p className="mt-2 break-all font-mono text-xs text-gray-400">{t('affiliate.order')}: {item.payment_id}</p>
            <p className="mt-1 break-all font-mono text-xs text-gray-400">{t('affiliate.ledgerEntry')}: {item.ledger_id}</p>
            <details className="mt-3">
              <summary className="min-h-11 cursor-pointer py-3 text-sm text-purple-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400">{t('affiliate.viewTheOrderSHistoricalRule')}</summary>
              <RuleSnapshot snapshot={item.rule_snapshot} />
            </details>
          </li>)}
        </ul>}
      </>}
    </div>}
  </div>
}
