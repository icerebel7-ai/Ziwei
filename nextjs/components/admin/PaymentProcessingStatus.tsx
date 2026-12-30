'use client'

import type { AffiliateOverview } from '@/types/affiliate'
import { Panel } from '@/components/partner/AffiliateViews'

function stateLabel(state: string, zh: boolean) {
  const labels: Record<string, [string, string]> = {
    pending: ['等待处理', 'Pending'],
    fulfillment_pending: ['积分履约待重试', 'Credit fulfillment pending'],
    retry: ['可重试', 'Retry needed'],
    failed: ['处理失败', 'Processing failed'],
    completed: ['处理完成', 'Completed'],
    not_applicable: ['无适用佣金', 'No applicable commission'],
    awaiting_evidence: ['待补充依据', 'Evidence required'],
    reconciliation_required: ['待核对付款', 'Reconciliation required'],
    conflict: ['事实冲突，已冻结', 'Conflicting facts — held'],
    fulfilled: ['积分已履约', 'Credits fulfilled'],
    already_processed: ['已处理', 'Already processed'],
  }
  return labels[state]?.[zh ? 0 : 1] || (zh ? '待核实' : 'Review required')
}

function reasonLabel(reason: string | null, zh: boolean) {
  if (!reason) return ''
  if (/chronology|ordering|earlier|first_order/.test(reason)) return zh ? '付款先后顺序需要人工核对。' : 'The payment sequence needs review.'
  if (reason === 'registration_time_required') return zh ? '原注册时间待核，暂不计佣。' : 'Original registration time needs review. Commission is pending.'
  if (/time|occurred/.test(reason)) return zh ? '实际付款时间缺失或尚未核实。' : 'Actual payment time is missing or unverified.'
  if (/conflict/.test(reason)) return zh ? '付款依据不一致，保持冻结。' : 'Payment facts disagree; the order remains held.'
  if (/session|checkout/.test(reason)) return zh ? '结账会话依据需要核对；补齐后可重试。' : 'Check the Checkout session evidence, then retry.'
  if (/product|cart/.test(reason)) return zh ? '支付商品与网站订单需要核对。' : 'The purchased product and website order need reconciliation.'
  if (/currency/.test(reason)) return zh ? '此币种尚未通过自动处理验收。' : 'Automatic processing is not verified for this currency.'
  if (/capture|processing|retry/.test(reason)) return zh ? '处理未完成，可重试；不会再次扣款。' : 'Processing is incomplete. Retrying will not charge again.'
  return zh ? '需要人工核对付款依据。' : 'Payment evidence needs manual review.'
}

export default function PaymentProcessingStatus({ data, language }: { data: AffiliateOverview; language: string }) {
  const zh = language === 'zh'
  if (!Array.isArray(data.payment_jobs) || !Array.isArray(data.payment_fact_issues)) {
    return <Panel title={zh ? '付款处理跟踪' : 'Payment processing status'}>
      <p role="status" className="text-sm text-gray-400">{zh ? '处理记录尚未加载，请刷新后重试。' : 'Processing records are unavailable. Refresh to retry.'}</p>
    </Panel>
  }
  const jobs = data.payment_jobs
  const issues = data.payment_fact_issues
  return <Panel title={zh ? '付款处理跟踪' : 'Payment processing status'}>
    <p className="mb-4 text-sm leading-relaxed text-gray-400">{zh
      ? '这里只表示付款与佣金任务的处理情况，不代表净额已核实或已向达人转账。待补证和冲突记录保持待核；重试不会再次向客户扣款。'
      : 'These are payment and commission processing states, not verified net amounts or partner transfers. Missing or conflicting evidence remains under review. Retrying never charges a customer again.'}</p>
    <p role="status" aria-atomic="true" className="mb-4 text-sm text-gray-300">{zh
      ? `最近记录：佣金任务 ${jobs.length} 条，付款待核 ${issues.length} 条；各最多显示最近 100 条。`
      : `Recent records: ${jobs.length} commission jobs and ${issues.length} payment issues; up to 100 of each.`}</p>
    <div className="grid min-w-0 gap-5 lg:grid-cols-2">
      <section className="min-w-0" aria-label={zh ? '佣金任务' : 'Commission jobs'}>
        <h4 className="mb-3 text-sm font-medium text-white">{zh ? '佣金任务' : 'Commission jobs'}</h4>
        {!jobs.length ? <p className="text-sm text-gray-400">{zh ? '暂无新付款任务。' : 'No new payment jobs.'}</p> : <ul tabIndex={0} className="max-h-96 space-y-3 overflow-y-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400">
          {jobs.map(job => <li key={job.payment_id} className="min-w-0 rounded-lg border border-white/10 p-3">
            <p className="text-sm text-purple-200">{stateLabel(job.state, zh)}</p>
            <p className="mt-1 break-all font-mono text-xs text-gray-400">{job.payment_id}</p>
            {job.reason_code && <p className="mt-2 text-sm text-gray-300">{reasonLabel(job.reason_code, zh)}</p>}
            <p className="mt-2 text-xs text-gray-400">{zh ? '处理尝试' : 'Attempts'}: {job.attempts} · {new Date(job.updated_at).toLocaleString(zh ? 'zh-CN' : 'en-US')}</p>
          </li>)}
        </ul>}
      </section>
      <section className="min-w-0" aria-label={zh ? '付款待核记录' : 'Payment issues'}>
        <h4 className="mb-3 text-sm font-medium text-white">{zh ? '付款待核记录' : 'Payment issues'}</h4>
        {!issues.length ? <p className="text-sm text-gray-400">{zh ? '暂无待核付款事实。' : 'No payment issues recorded.'}</p> : <ul tabIndex={0} className="max-h-96 space-y-3 overflow-y-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400">
          {issues.map(issue => <li key={issue.id} className="min-w-0 rounded-lg border border-amber-300/20 p-3">
            <p className="text-sm text-amber-200">{stateLabel(issue.state, zh)}</p>
            <p className="mt-1 break-all font-mono text-xs text-gray-400">{issue.payment_id || (zh ? '尚未匹配网站订单' : 'Website order not matched')}</p>
            <p className="mt-1 break-all text-xs text-gray-400">{zh ? '事件编号' : 'Event reference'}: {issue.webhook_id}</p>
            <p className="mt-2 text-sm text-gray-300">{reasonLabel(issue.reason_code, zh)}</p>
            <p className="mt-2 text-xs text-gray-400">{new Date(issue.received_at).toLocaleString(zh ? 'zh-CN' : 'en-US')}</p>
          </li>)}
        </ul>}
      </section>
    </div>
  </Panel>
}
