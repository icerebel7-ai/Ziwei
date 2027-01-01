'use client'

import { affiliateText } from '@/i18n'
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

export function money(value: number | null, currency: string, language: string): string {
  if (value === null) return affiliateText(language === 'zh', 'pendingVerification')
  try {
    const formatter = new Intl.NumberFormat(language === 'zh' ? 'zh-CN' : 'en-US', { style: 'currency', currency })
    const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2
    return formatter.format(value / 10 ** digits)
  } catch {
    return `${currency} ${value} ${affiliateText(language === 'zh', 'minorUnitsLabel')}`
  }
}

export function statusLabel(status: string, language: string): string {
  const labels: Record<string, string> = {
    pending: affiliateText(language === 'zh', 'pendingApproval'),
    active: affiliateText(language === 'zh', 'active'),
    suspended: affiliateText(language === 'zh', 'suspended'),
    terminated: affiliateText(language === 'zh', 'terminated'),
    pending_net: affiliateText(language === 'zh', 'pendingNet'),
    verified: affiliateText(language === 'zh', 'verified'),
    held: affiliateText(language === 'zh', 'held'),
    draft: affiliateText(language === 'zh', 'draft'),
    approved: affiliateText(language === 'zh', 'approvedState'),
    submitted: affiliateText(language === 'zh', 'submitted'),
    unknown: affiliateText(language === 'zh', 'unknownStatus'),
    failed: affiliateText(language === 'zh', 'failed'),
    paid_simulated: affiliateText(language === 'zh', 'paidSimulated'),
  }
  return labels[status] || status.replaceAll('_', ' ')
}

export function SimulationNotice() {
  const { language } = useLanguage()
  return <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm leading-relaxed text-amber-100">{affiliateText(language === 'zh', 'testSettlementsOnlyNoMoneyIs')}</div>
}

function utc(value: string) {
  return new Date(value).toISOString().replace('T', ' ').replace(/(\.000)?Z$/, ' UTC')
}

function StatementDownload({ admin, zh }: { admin: boolean; zh: boolean }) {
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
      ? affiliateText(zh, 'downloadFinancialAudit')
      : affiliateText(zh, 'downloadMaskedStatement')}</Button>
    <p className="text-sm text-gray-400">{affiliateText(zh, 'readOnlyJSONUTCMinorUnits')}</p>
    {failed && <p role="alert">{affiliateText(zh, 'downloadFailedCheckAccessAndRetry')}</p>}
  </div>
}

export function FinanceLists({ data, admin = false, partnerLabels = {} }: { data: AffiliateOverview; admin?: boolean; partnerLabels?: Record<string, string> }) {
  const { language } = useLanguage()
  const zh = language === 'zh'
  const amount = (value: number | null, currency: string) =>
    admin || value == null ? money(value, currency, language) : formatExactMinor(String(value), currency)
  const { traffic, conversions } = data
  const performance = affiliateText(zh, 'referralPerformance')
  const empty = affiliateText(zh, 'noRecordsYet')
  return <div className="space-y-5">
    <StatementDownload key={String(admin)} admin={admin} zh={zh} />
    {traffic && conversions && <div role="region" aria-label={performance}>
      <Panel title={performance}>
        <p className="text-purple-200">{affiliateText(zh, 'trafficSummary', traffic.clicks, traffic.visitors, traffic.registrations)}</p>
        <p className="my-3 text-sm text-gray-400">{affiliateText(zh, 'trafficCountingRules')}</p>
        {!conversions.length && <p className="text-sm text-gray-400">{empty}</p>}
        {conversions.map(row => <dl key={row.currency} className="grid grid-cols-2 gap-3 border-t border-white/10 py-3 text-sm md:grid-cols-4">
          {[[affiliateText(zh, 'buyers'), row.buyers], [affiliateText(zh, 'validOrders'), row.orders],
            [affiliateText(zh, 'netRevenue'), amount(row.net_minor, row.currency)],
            [affiliateText(zh, 'commission'), amount(row.commission_minor, row.currency)]
          ].map(([label, value]) => <div key={label}><dt className="text-gray-400">{row.currency} · {label}</dt><dd className="tabular-nums">{value}</dd></div>)}
        </dl>)}
      </Panel>
    </div>}
    <Panel title={affiliateText(zh, 'balancesByCurrency')}>
      {!data.summary.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="grid gap-3 md:grid-cols-2">{data.summary.map(row => <div key={row.currency} className="rounded-lg border border-white/10 p-4"><p className="mb-3 font-medium text-purple-200">{row.currency}</p><dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">{[[affiliateText(zh, 'verifiedCommission'), amount(row.verified_minor, row.currency)], [affiliateText(zh, 'matureNetBalance'), amount(row.eligible_minor, row.currency)], [affiliateText(zh, 'simulatedPaid'), amount(row.paid_minor, row.currency)], [affiliateText(zh, 'totalReversals'), amount(admin ? row.clawback_minor : -row.clawback_minor, row.currency)], [affiliateText(zh, 'pendingOrders'), String(row.pending_count)]].map(([label, value]) => <div key={label}><dt className="text-gray-400">{label}</dt><dd className="mt-1 break-words font-medium tabular-nums text-white">{value}</dd></div>)}</dl></div>)}</div>}
    </Panel>
    {admin && <Panel title={affiliateText(zh, 'companyRetentionReconciliation')}><p className="mb-4 text-sm leading-relaxed text-gray-400">{affiliateText(zh, 'theseAmountsExcludeAggregateWithdrawalBank')}</p>{!data.summary.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="grid gap-3 md:grid-cols-2">{data.summary.map(row => <dl key={row.currency} className="space-y-3 rounded-lg border border-white/10 p-4 text-sm"><div className="flex justify-between gap-3"><dt className="text-gray-400">{affiliateText(zh, 'verifiedNet')}</dt><dd className="tabular-nums text-white">{amount(row.net_minor, row.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-400">{affiliateText(zh, 'unpaidCommissionBalance')}</dt><dd className="tabular-nums text-white">{amount(row.commission_due_minor, row.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-400">{affiliateText(zh, 'retainedBeforeAggregateFees')}</dt><dd className="tabular-nums text-purple-200">{amount(row.company_before_aggregate_minor, row.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-400">{affiliateText(zh, 'finalCashRetained')}</dt><dd className="text-amber-200">{amount(row.final_company_minor, row.currency)}</dd></div></dl>)}</div>}</Panel>}
    <Panel title={affiliateText(zh, 'ordersAndCommissions')}>
      <p className="mb-4 text-sm text-gray-400">{affiliateText(zh, 'amountsRetainTheirOriginalCurrencyRefund')}</p>
      {!traffic && !admin && data.registration_count != null && data.verified_buyers != null && (
        <p className="mb-3 text-sm text-purple-200">{affiliateText(zh, 'registrationSummary', data.registration_count, data.verified_buyers)}</p>
      )}
      {!data.commissions.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={affiliateText(zh, 'ordersAndCommissions')}><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-gray-400"><tr>{[affiliateText(zh, 'order'), affiliateText(zh, 'status'), affiliateText(zh, 'net'), affiliateText(zh, 'originalCommission'), affiliateText(zh, 'reversed'), affiliateText(zh, 'earliestReviewTime')].map(text => <th className="border-b border-white/10 px-3 py-3 font-medium" key={text}>{text}</th>)}</tr></thead><tbody>{data.commissions.map(row => <tr key={row.id} className="border-b border-white/5 text-gray-300"><td className="max-w-52 break-all px-3 py-3 font-mono text-xs"><div className="mb-1 font-sans text-purple-200">
        {typeof row.rule_snapshot?.mode === 'string' && (
          <span className="block">{row.rule_snapshot.mode === 'registration'
            ? affiliateText(zh, 'registrationWindow')
            : affiliateText(zh, 'legacyTerms')}</span>
        )}
        {typeof row.rule_snapshot?.first_order === 'boolean' && (row.rule_snapshot.first_order
          ? affiliateText(zh, 'firstOrder') : affiliateText(zh, 'repeatPurchase'))}
        {typeof row.rule_snapshot?.rate_bps === 'number' && ` · ${row.rule_snapshot.rate_bps / 100}%`}
      </div>
      {row.paid_at && <time className="mb-1 block font-sans" dateTime={row.paid_at}>
        {affiliateText(zh, 'paid')} {utc(row.paid_at)}
      </time>}
      {row.payment_id}<span className="mt-1 block text-gray-500">{row.environment}</span></td><td className="px-3 py-3">{statusLabel(row.state, language)}</td><td className="px-3 py-3 tabular-nums">{amount(row.net_minor, row.currency)}<div className="mt-2 space-y-1 text-xs text-gray-400"><div>{affiliateText(zh, 'tax')}: {amount(row.tax_minor, row.currency)}</div><div>{affiliateText(zh, 'paymentFee')}: {amount(row.payment_fee_minor, row.currency)}</div><div>{affiliateText(zh, 'fxFee')}: {amount(row.fx_fee_minor, row.currency)}</div></div></td><td className="px-3 py-3 tabular-nums">{amount(row.commission_minor, row.currency)}</td><td className="px-3 py-3 tabular-nums">{amount(admin ? row.reversed_minor : -row.reversed_minor, row.currency)}</td><td className="px-3 py-3">{row.mature_at ? <time dateTime={row.mature_at}>{utc(row.mature_at)}</time> : '—'}</td></tr>)}</tbody></table></div>}
    </Panel>
    <Panel title={affiliateText(zh, 'testSettlementHistory')}>
      {!data.batches.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="space-y-3">{data.batches.map(row => <div key={row.id} data-testid={"affiliate-batch-" + row.id} className="min-w-0 rounded-lg border border-white/10 p-4"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="break-all font-mono text-xs text-gray-400">{row.id}</p>{admin && <p className="mt-1 break-all text-sm text-purple-200">{affiliateText(zh, 'partner')}: {partnerLabels[row.partner_id] || row.partner_id}</p>}<p className="mt-1 text-sm text-gray-300">{statusLabel(row.status, language)} · {utc(row.created_at)}</p>
        {admin && (row.status === 'unknown' || row.status === 'submitted') && <p className="break-all text-sm text-amber-200">
          {affiliateText(zh, 'originalPaymentReferenceDoNotResend')} · {row.id}
        </p>}
        {admin && row.cutoff_at && row.minimum_minor != null && <div className="mt-1 break-all text-xs text-gray-300">
          {affiliateText(zh, 'cutoff')} {new Date(row.cutoff_at).toISOString()} · {affiliateText(zh, 'minimum')} {formatExactMinor(String(row.minimum_minor), row.currency)}
          <p>{affiliateText(zh, 'depositEvidence')} <span>{row.arrival_evidence}</span></p>
        </div>}
        {row.receipt_reference && <p className="mt-1 break-all text-xs text-gray-400">{affiliateText(zh, 'testReference')}: {row.receipt_reference}</p>}</div><p className="font-medium tabular-nums text-white">{formatExactMinor(String(row.amount_minor), row.currency)}</p></div><AffiliateBatchDetails batch={row} language={language} admin={admin} /></div>)}</div>}
    </Panel>
  </div>
}
