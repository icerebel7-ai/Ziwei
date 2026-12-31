'use client'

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
  if (value === null) return language === 'zh' ? '待核实' : 'Pending verification'
  try {
    const formatter = new Intl.NumberFormat(language === 'zh' ? 'zh-CN' : 'en-US', { style: 'currency', currency })
    const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2
    return formatter.format(value / 10 ** digits)
  } catch {
    return `${currency} ${value} ${language === 'zh' ? '最小单位' : 'minor units'}`
  }
}

export function statusLabel(status: string, language: string): string {
  const labels: Record<string, string> = { pending: '待审核', active: '合作中', suspended: '已暂停', terminated: '已终止', pending_net: '净额待核', verified: '已核实', held: '已冻结', draft: '草稿', approved: '已审核', submitted: '已提交待核', unknown: '结果未知', failed: '明确失败', paid_simulated: '模拟已付' }
  return language === 'zh' ? labels[status] || status : status.replaceAll('_', ' ')
}

export function SimulationNotice() {
  const { language } = useLanguage()
  return <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm leading-relaxed text-amber-100">{language === 'zh' ? '当前仅支持测试结算，不会转账。提现、银行及达人收款手续费承担尚待确认；未核实的金额不会成为可结算收入。' : 'Test settlements only. No money is transferred. Withdrawal, bank and partner transfer fee policies await confirmation. Unverified amounts cannot become available earnings.'}</div>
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
      ? (zh ? '下载财务审计' : 'Download financial audit')
      : (zh ? '下载脱敏账单' : 'Download masked statement')}</Button>
    <p className="text-sm text-gray-400">{zh
      ? '只读 JSON · UTC · 按币种使用最小货币单位。期末余额 = 分录净额 − 模拟已付。可审核不代表到账。'
      : 'Read-only JSON · UTC · Minor units by currency. Closing balance = net ledger entries − simulated payments. Review eligibility does not guarantee payment.'}</p>
    {failed && <p role="alert">{zh ? '下载失败，请核对权限后重试。' : 'Download failed. Check access and retry.'}</p>}
  </div>
}

export function FinanceLists({ data, admin = false, partnerLabels = {} }: { data: AffiliateOverview; admin?: boolean; partnerLabels?: Record<string, string> }) {
  const { language } = useLanguage()
  const zh = language === 'zh'
  const amount = (value: number | null, currency: string) =>
    admin || value == null ? money(value, currency, language) : formatExactMinor(String(value), currency)
  const { traffic, conversions } = data
  const performance = zh ? '推广转化' : 'Referral performance'
  const empty = zh ? '暂无记录' : 'No records yet'
  return <div className="space-y-5">
    <StatementDownload key={String(admin)} admin={admin} zh={zh} />
    {traffic && conversions && <div role="region" aria-label={performance}>
      <Panel title={performance}>
        <p className="text-purple-200">{zh
          ? `点击 ${traffic.clicks} · 访客 ${traffic.visitors} · 注册 ${traffic.registrations}`
          : `Clicks ${traffic.clicks} · Visitors ${traffic.visitors} · Registrations ${traffic.registrations}`}</p>
        <p className="my-3 text-sm text-gray-400">{zh
          ? '累计有效链接点击。访客仅按可识别浏览器去重。已核测试订单按币种统计，付费人数按账户去重，全退订单剔除。'
          : 'All valid link clicks. Visitors count identifiable browsers only. Verified test orders exclude full refunds. Buyers count once per account in each currency.'}</p>
        {!conversions.length && <p className="text-sm text-gray-400">{empty}</p>}
        {conversions.map(row => <dl key={row.currency} className="grid grid-cols-2 gap-3 border-t border-white/10 py-3 text-sm md:grid-cols-4">
          {[[zh ? '付费人数' : 'Buyers', row.buyers], [zh ? '有效订单' : 'Valid orders', row.orders],
            [zh ? '净额' : 'Net revenue', amount(row.net_minor, row.currency)],
            [zh ? '佣金' : 'Commission', amount(row.commission_minor, row.currency)]
          ].map(([label, value]) => <div key={label}><dt className="text-gray-400">{row.currency} · {label}</dt><dd className="tabular-nums">{value}</dd></div>)}
        </dl>)}
      </Panel>
    </div>}
    <Panel title={zh ? '按币种核对' : 'Balances by currency'}>
      {!data.summary.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="grid gap-3 md:grid-cols-2">{data.summary.map(row => <div key={row.currency} className="rounded-lg border border-white/10 p-4"><p className="mb-3 font-medium text-purple-200">{row.currency}</p><dl className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm">{[[zh ? '已核实佣金' : 'Verified commission', amount(row.verified_minor, row.currency)], [zh ? '成熟净余额' : 'Mature net balance', amount(row.eligible_minor, row.currency)], [zh ? '模拟已付' : 'Simulated paid', amount(row.paid_minor, row.currency)], [zh ? '累计冲回' : 'Total reversals', amount(admin ? row.clawback_minor : -row.clawback_minor, row.currency)], [zh ? '待核订单' : 'Pending orders', String(row.pending_count)]].map(([label, value]) => <div key={label}><dt className="text-gray-400">{label}</dt><dd className="mt-1 break-words font-medium tabular-nums text-white">{value}</dd></div>)}</dl></div>)}</div>}
    </Panel>
    {admin && <Panel title={zh ? '公司留存核对' : 'Company retention reconciliation'}><p className="mb-4 text-sm leading-relaxed text-gray-400">{zh ? '下列金额尚未扣除公司承担的平台汇总提现、银行和达人转账费用；最终到手金额及比例仍待核实，不能将其视为利润。' : 'These amounts exclude aggregate withdrawal, bank and partner transfer costs borne by the company. Final cash retained and its percentage await verification; these amounts are not profit.'}</p>{!data.summary.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="grid gap-3 md:grid-cols-2">{data.summary.map(row => <dl key={row.currency} className="space-y-3 rounded-lg border border-white/10 p-4 text-sm"><div className="flex justify-between gap-3"><dt className="text-gray-400">{zh ? '已核实净额' : 'Verified net'}</dt><dd className="tabular-nums text-white">{amount(row.net_minor, row.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-400">{zh ? '未付佣金余额' : 'Unpaid commission balance'}</dt><dd className="tabular-nums text-white">{amount(row.commission_due_minor, row.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-400">{zh ? '汇总费用前留存' : 'Retained before aggregate fees'}</dt><dd className="tabular-nums text-purple-200">{amount(row.company_before_aggregate_minor, row.currency)}</dd></div><div className="flex justify-between gap-3"><dt className="text-gray-400">{zh ? '最终到手' : 'Final cash retained'}</dt><dd className="text-amber-200">{amount(row.final_company_minor, row.currency)}</dd></div></dl>)}</div>}</Panel>}
    <Panel title={zh ? '订单与佣金' : 'Orders and commissions'}>
      <p className="mb-4 text-sm text-gray-400">{zh ? '金额按订单币种分别显示；退款冲回保留记录。客户身份及占卜内容不在此处展示。' : 'Amounts retain their original currency. Refund reversals remain traceable. Customer identity and reading content are private.'}</p>
      {!traffic && !admin && data.registration_count != null && data.verified_buyers != null && (
        <p className="mb-3 text-sm text-purple-200">{zh
          ? `注册人数 ${data.registration_count} · 测试订单已核付费人数 ${data.verified_buyers}`
          : `Registrations ${data.registration_count} · Verified test buyers ${data.verified_buyers}`}</p>
      )}
      {!data.commissions.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={zh ? '订单与佣金' : 'Orders and commissions'}><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-gray-400"><tr>{[zh ? '订单' : 'Order', zh ? '状态' : 'Status', zh ? '净额' : 'Net', zh ? '原佣金' : 'Commission', zh ? '累计冲回' : 'Reversed', zh ? '最早可审核时间' : 'Earliest review time'].map(text => <th className="border-b border-white/10 px-3 py-3 font-medium" key={text}>{text}</th>)}</tr></thead><tbody>{data.commissions.map(row => <tr key={row.id} className="border-b border-white/5 text-gray-300"><td className="max-w-52 break-all px-3 py-3 font-mono text-xs"><div className="mb-1 font-sans text-purple-200">
        {typeof row.rule_snapshot?.mode === 'string' && (
          <span className="block">{row.rule_snapshot.mode === 'registration'
            ? (zh ? '注册窗口' : 'Registration window')
            : (zh ? '历史规则' : 'Legacy terms')}</span>
        )}
        {typeof row.rule_snapshot?.first_order === 'boolean' && (row.rule_snapshot.first_order
          ? (zh ? '首购' : 'First purchase') : (zh ? '复购' : 'Repeat purchase'))}
        {typeof row.rule_snapshot?.rate_bps === 'number' && ` · ${row.rule_snapshot.rate_bps / 100}%`}
      </div>
      {row.paid_at && <time className="mb-1 block font-sans" dateTime={row.paid_at}>
        {zh ? '付款时间' : 'Paid'} {utc(row.paid_at)}
      </time>}
      {row.payment_id}<span className="mt-1 block text-gray-500">{row.environment}</span></td><td className="px-3 py-3">{statusLabel(row.state, language)}</td><td className="px-3 py-3 tabular-nums">{amount(row.net_minor, row.currency)}<div className="mt-2 space-y-1 text-xs text-gray-400"><div>{zh ? '税费' : 'Tax'}: {amount(row.tax_minor, row.currency)}</div><div>{zh ? '支付费' : 'Payment fee'}: {amount(row.payment_fee_minor, row.currency)}</div><div>{zh ? '换汇费' : 'FX fee'}: {amount(row.fx_fee_minor, row.currency)}</div></div></td><td className="px-3 py-3 tabular-nums">{amount(row.commission_minor, row.currency)}</td><td className="px-3 py-3 tabular-nums">{amount(admin ? row.reversed_minor : -row.reversed_minor, row.currency)}</td><td className="px-3 py-3">{row.mature_at ? <time dateTime={row.mature_at}>{utc(row.mature_at)}</time> : '—'}</td></tr>)}</tbody></table></div>}
    </Panel>
    <Panel title={zh ? '测试结算记录' : 'Test settlement history'}>
      {!data.batches.length ? <p className="text-sm text-gray-400">{empty}</p> : <div className="space-y-3">{data.batches.map(row => <div key={row.id} data-testid={"affiliate-batch-" + row.id} className="min-w-0 rounded-lg border border-white/10 p-4"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="break-all font-mono text-xs text-gray-400">{row.id}</p>{admin && <p className="mt-1 break-all text-sm text-purple-200">{zh ? "达人" : "Partner"}: {partnerLabels[row.partner_id] || row.partner_id}</p>}<p className="mt-1 text-sm text-gray-300">{statusLabel(row.status, language)} · {utc(row.created_at)}</p>
        {admin && (row.status === 'unknown' || row.status === 'submitted') && <p className="break-all text-sm text-amber-200">
          {zh ? '原付款参考号，禁止重付' : 'Original payment reference. Do not resend'} · {row.id}
        </p>}
        {admin && row.cutoff_at && row.minimum_minor != null && <div className="mt-1 break-all text-xs text-gray-300">
          {zh ? '截止' : 'Cutoff'} {new Date(row.cutoff_at).toISOString()} · {zh ? '门槛' : 'Minimum'} {formatExactMinor(String(row.minimum_minor), row.currency)}
          <p>{zh ? '公司到账凭证' : 'Company deposit reference'} <span>{row.arrival_evidence}</span></p>
        </div>}
        {row.receipt_reference && <p className="mt-1 break-all text-xs text-gray-400">{zh ? '模拟回执' : 'Test reference'}: {row.receipt_reference}</p>}</div><p className="font-medium tabular-nums text-white">{formatExactMinor(String(row.amount_minor), row.currency)}</p></div><AffiliateBatchDetails batch={row} language={language} admin={admin} /></div>)}</div>}
    </Panel>
  </div>
}
