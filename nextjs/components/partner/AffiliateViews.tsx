'use client'

import { formatTranslation, type Translator } from '@/i18n'
import { affiliateOperations } from '@/api/affiliate-operations'
import { Button } from '@/components/ui/button'
import { useEffect, useRef, useState, cloneElement, isValidElement, type ReactNode } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import type { AffiliateOverview } from '@/types/affiliate'
import AffiliateBatchDetails from './AffiliateBatchDetails'
import { formatExactMinor } from '@/lib/affiliate-batch-csv'

export const selectClass = 'h-11 w-full rounded-lg border border-white/20 bg-gray-950 px-3 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 disabled:opacity-50'

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  const control = isValidElement<{ 'aria-label'?: string }>(children)
    ? cloneElement(children, { 'aria-label': children.props['aria-label'] || label }) : children
  return <label className="block space-y-2 text-sm text-gray-300"><span>{label}</span>{control}{hint && <span className="block text-xs leading-relaxed text-gray-400">{hint}</span>}</label>
}

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 [overflow-wrap:anywhere] rounded-xl border border-purple-500/20 bg-gray-900/80 p-4 sm:p-6"><h2 className="mb-4 text-lg font-semibold text-white">{title}</h2>{children}</section>
}

export function money(value: number | null, currency: string, language: string, t: Translator): string {
  if (value === null) return t('affiliate.pendingVerification')
  try {
    const formatter = new Intl.NumberFormat(language === 'zh' ? 'zh-CN' : 'en-US', { style: 'currency', currency })
    const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2
    return formatter.format(value / 10 ** digits)
  } catch {
    return `${currency} ${value} ${t('affiliate.minorUnitsLabel')}`
  }
}

export function statusLabel(status: string, t: Translator): string {
  const labels: Record<string, string> = {
    pending: t('affiliate.pendingApproval'),
    active: t('affiliate.active'),
    suspended: t('affiliate.suspended'),
    terminated: t('affiliate.terminated'),
    pending_net: t('affiliate.pendingNet'),
    verified: t('affiliate.verified'),
    held: t('affiliate.held'),
    draft: t('affiliate.draft'),
    approved: t('affiliate.approvedState'),
    submitted: t('affiliate.submitted'),
    unknown: t('affiliate.unknownStatus'),
    failed: t('affiliate.failed'),
    paid_simulated: t('affiliate.paidSimulated'),
  }
  return labels[status] || status.replaceAll('_', ' ')
}

export function SimulationNotice() {
  const { t } = useLanguage()
  return <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm leading-relaxed text-amber-100">{t('affiliate.testSettlementsOnlyNoMoneyIs')}</div>
}

function utc(value: string) {
  return new Date(value).toISOString().replace('T', ' ').replace(/(\.000)?Z$/, ' UTC')
}

function StatementDownload({ admin }: { admin: boolean }) {
  const { t } = useLanguage()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const generation = useRef(0)
  useEffect(() => () => { generation.current++ }, [admin])
  const download = async () => {
    const version = generation.current
    setBusy(true)
    setFailed(false)
    try {
      const result = await affiliateOperations.statement(admin)
      if (version !== generation.current || result.discarded) return
      if (!result.data) return setFailed(true)
      const url = URL.createObjectURL(new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = admin ? 'simulation-audit.json' : 'simulation-statement.json'
      try { link.click() } finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
    } catch {
      if (version === generation.current) setFailed(true)
    } finally {
      if (version === generation.current) setBusy(false)
    }
  }
  return <div className="space-y-2">
    <Button type="button" disabled={busy} onClick={download}>{admin
      ? t('affiliate.downloadFinancialAudit')
      : t('affiliate.downloadMaskedStatement')}</Button>
    <p className="text-sm text-gray-400">{t('affiliate.readOnlyJSONUTCMinorUnits')}</p>
    {failed && <p role="alert">{t('affiliate.downloadFailedCheckAccessAndRetry')}</p>}
  </div>
}

export function FinanceLists({ data, admin = false, partnerLabels = {} }: { data: AffiliateOverview; admin?: boolean; partnerLabels?: Record<string, string> }) {
  const { language, t } = useLanguage()
  const amount = (value: number | null, currency: string) =>
    admin || value == null ? money(value, currency, language, t) : formatExactMinor(String(value), currency)
  const { traffic, conversions } = data
  const performance = t('affiliate.referralPerformance')
  const empty = t('affiliate.noRecordsYet')
  return <div className="space-y-5">
    <StatementDownload key={String(admin)} admin={admin} />
    {traffic && conversions && <div role="region" aria-label={performance}>
      <Panel title={performance}>
        <p className="text-purple-200">{formatTranslation(t('affiliate.trafficSummary'), traffic.clicks, traffic.visitors, traffic.registrations)}</p>
        <p className="my-3 text-sm text-gray-400">{t('affiliate.trafficCountingRules')}</p>
        {!conversions.length && <p className="text-sm text-gray-400">{empty}</p>}
        {conversions.map(row => <dl key={row.currency} className="grid grid-cols-2 gap-3 border-t border-white/10 py-3 text-sm md:grid-cols-4">
          {[[t('affiliate.buyers'), row.buyers], [t('affiliate.validOrders'), row.orders],
            [t('affiliate.netRevenue'), amount(row.net_minor, row.currency)],
            [t('affiliate.commission'), amount(row.commission_minor, row.currency)]
          ].map(([label, value]) => <div key={label}><dt className="text-gray-400">{row.currency} · {label}</dt><dd className="tabular-nums">{value}</dd></div>)}
        </dl>)}
      </Panel>
    </div>}
    <Panel title={t('affiliate.balancesByCurrency')}>
      {!data.summary.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="grid gap-3 md:grid-cols-2">{data.summary.map(row => <div key={row.currency} className="rounded-lg border border-white/10 p-4"><p className="mb-3 font-medium text-purple-200">{row.currency}</p><dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">{[[t('affiliate.verifiedCommission'), amount(row.verified_minor, row.currency)], [t('affiliate.matureNetBalance'), amount(row.eligible_minor, row.currency)], [t('affiliate.simulatedPaid'), amount(row.paid_minor, row.currency)], [t('affiliate.totalReversals'), amount(admin ? row.clawback_minor : -row.clawback_minor, row.currency)], [t('affiliate.pendingOrders'), String(row.pending_count)]].map(([label, value]) => <div key={label}><dt className="text-gray-400">{label}</dt><dd className="mt-1 break-words font-medium tabular-nums text-white">{value}</dd></div>)}</dl></div>)}</div>}
    </Panel>
    {admin && <Panel title={t('affiliate.companyRetentionReconciliation')}><p className="mb-4 text-sm leading-relaxed text-gray-400">{t('affiliate.theseAmountsExcludeAggregateWithdrawalBank')}</p>{!data.summary.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="grid gap-3 md:grid-cols-2">{data.summary.map(row => <dl key={row.currency} className="space-y-3 rounded-lg border border-white/10 p-4 text-sm"><div className="flex justify-between gap-3"><dt className="text-gray-400">{t('affiliate.verifiedNet')}</dt><dd className="tabular-nums text-white">{amount(row.net_minor, row.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-400">{t('affiliate.unpaidCommissionBalance')}</dt><dd className="tabular-nums text-white">{amount(row.commission_due_minor, row.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-400">{t('affiliate.retainedBeforeAggregateFees')}</dt><dd className="tabular-nums text-purple-200">{amount(row.company_before_aggregate_minor, row.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-400">{t('affiliate.finalCashRetained')}</dt><dd className="text-amber-200">{amount(row.final_company_minor, row.currency)}</dd></div></dl>)}</div>}</Panel>}
    <Panel title={t('affiliate.ordersAndCommissions')}>
      <p className="mb-4 text-sm text-gray-400">{t('affiliate.amountsRetainTheirOriginalCurrencyRefund')}</p>
      {!traffic && !admin && data.registration_count != null && data.verified_buyers != null && (
        <p className="mb-3 text-sm text-purple-200">{formatTranslation(t('affiliate.registrationSummary'), data.registration_count, data.verified_buyers)}</p>
      )}
      {!data.commissions.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t('affiliate.ordersAndCommissions')}><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-gray-400"><tr>{[t('affiliate.order'), t('affiliate.status'), t('affiliate.net'), t('affiliate.originalCommission'), t('affiliate.reversed'), t('affiliate.earliestReviewTime')].map(text => <th className="border-b border-white/10 px-3 py-3 font-medium" key={text}>{text}</th>)}</tr></thead><tbody>{data.commissions.map(row => <tr key={row.id} className="border-b border-white/5 text-gray-300"><td className="max-w-52 break-all px-3 py-3 font-mono text-xs"><div className="mb-1 font-sans text-purple-200">
        {typeof row.rule_snapshot?.mode === 'string' && (
          <span className="block">{row.rule_snapshot.mode === 'registration'
            ? t('affiliate.registrationWindow')
            : t('affiliate.legacyTerms')}</span>
        )}
        {typeof row.rule_snapshot?.first_order === 'boolean' && (row.rule_snapshot.first_order
          ? t('affiliate.firstOrder') : t('affiliate.repeatPurchase'))}
        {typeof row.rule_snapshot?.rate_bps === 'number' && ` · ${row.rule_snapshot.rate_bps / 100}%`}
      </div>
      {row.paid_at && <time className="mb-1 block font-sans" dateTime={row.paid_at}>
        {t('affiliate.paid')} {utc(row.paid_at)}
      </time>}
      {row.payment_id}<span className="mt-1 block text-gray-500">{row.environment}</span></td><td className="px-3 py-3">{statusLabel(row.state, t)}</td><td className="px-3 py-3 tabular-nums">{amount(row.net_minor, row.currency)}<div className="mt-2 space-y-1 text-xs text-gray-400"><div>{t('affiliate.tax')}: {amount(row.tax_minor, row.currency)}</div><div>{t('affiliate.paymentFee')}: {amount(row.payment_fee_minor, row.currency)}</div><div>{t('affiliate.fxFee')}: {amount(row.fx_fee_minor, row.currency)}</div></div></td><td className="px-3 py-3 tabular-nums">{amount(row.commission_minor, row.currency)}</td><td className="px-3 py-3 tabular-nums">{amount(admin ? row.reversed_minor : -row.reversed_minor, row.currency)}</td><td className="px-3 py-3">{row.mature_at ? <time dateTime={row.mature_at}>{utc(row.mature_at)}</time> : '—'}</td></tr>)}</tbody></table></div>}
    </Panel>
    <Panel title={t('affiliate.testSettlementHistory')}>
      {!data.batches.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="space-y-3">{data.batches.map(row => <div key={row.id} data-testid={"affiliate-batch-" + row.id} className="min-w-0 rounded-lg border border-white/10 p-4"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="break-all font-mono text-xs text-gray-400">{row.id}</p>{admin && <p className="mt-1 break-all text-sm text-purple-200">{t('affiliate.partner')}: {partnerLabels[row.partner_id] || row.partner_id}</p>}<p className="mt-1 text-sm text-gray-300">{statusLabel(row.status, t)} · {utc(row.created_at)}</p>
        {admin && (row.status === 'unknown' || row.status === 'submitted') && <p className="break-all text-sm text-amber-200">
          {t('affiliate.originalPaymentReferenceDoNotResend')} · {row.id}
        </p>}
        {admin && row.cutoff_at && row.minimum_minor != null && <div className="mt-1 break-all text-xs text-gray-300">
          {t('affiliate.cutoff')} {new Date(row.cutoff_at).toISOString()} · {t('affiliate.minimum')} {formatExactMinor(String(row.minimum_minor), row.currency)}
          <p>{t('affiliate.depositEvidence')} <span>{row.arrival_evidence}</span></p>
        </div>}
        {row.receipt_reference && <p className="mt-1 break-all text-xs text-gray-400">{t('affiliate.testReference')}: {row.receipt_reference}</p>}</div><p className="font-medium tabular-nums text-white">{formatExactMinor(String(row.amount_minor), row.currency)}</p></div><AffiliateBatchDetails batch={row} admin={admin} /></div>)}</div>}
    </Panel>
  </div>
}
