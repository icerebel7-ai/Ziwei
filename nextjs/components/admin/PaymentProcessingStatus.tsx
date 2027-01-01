'use client'

import { affiliateText } from '@/i18n'
import type { AffiliateOverview } from '@/types/affiliate'
import { Panel } from '@/components/partner/AffiliateViews'

function stateLabel(state: string, zh: boolean) {
  const labels: Record<string, string> = {
    pending: affiliateText(zh, 'pendingProcessing'),
    fulfillment_pending: affiliateText(zh, 'creditFulfillmentPending'),
    retry: affiliateText(zh, 'retryNeeded'),
    failed: affiliateText(zh, 'processingFailed'),
    completed: affiliateText(zh, 'completed'),
    not_applicable: affiliateText(zh, 'noApplicableCommission'),
    awaiting_evidence: affiliateText(zh, 'evidenceRequired'),
    reconciliation_required: affiliateText(zh, 'reconciliationRequired'),
    conflict: affiliateText(zh, 'conflictingFactsHeld'),
    fulfilled: affiliateText(zh, 'creditsFulfilled'),
    already_processed: affiliateText(zh, 'alreadyProcessed'),
  }
  return labels[state] || affiliateText(zh, 'reviewRequired')
}

function reasonLabel(reason: string | null, zh: boolean) {
  if (!reason) return ''
  if (/chronology|ordering|earlier|first_order/.test(reason)) return affiliateText(zh, 'thePaymentSequenceNeedsReview')
  if (reason === 'registration_time_required') return affiliateText(zh, 'originalRegistrationTimeNeedsReviewCommission')
  if (/time|occurred/.test(reason)) return affiliateText(zh, 'missingPaymentTime')
  if (/conflict/.test(reason)) return affiliateText(zh, 'paymentFactsDisagreeTheOrderRemains')
  if (/session|checkout/.test(reason)) return affiliateText(zh, 'checkTheCheckoutSessionEvidenceThen')
  if (/product|cart/.test(reason)) return affiliateText(zh, 'thePurchasedProductAndWebsiteOrder')
  if (/currency/.test(reason)) return affiliateText(zh, 'automaticProcessingIsNotVerifiedFor')
  if (/capture|processing|retry/.test(reason)) return affiliateText(zh, 'processingIsIncompleteRetryingWillNot')
  return affiliateText(zh, 'paymentEvidenceNeedsManualReview')
}

export default function PaymentProcessingStatus({ data, language }: { data: AffiliateOverview; language: string }) {
  const zh = language === 'zh'
  if (!Array.isArray(data.payment_jobs) || !Array.isArray(data.payment_fact_issues)) {
    return <Panel title={affiliateText(zh, 'paymentProcessingStatus')}>
      <p role="status" className="text-sm text-gray-400">{affiliateText(zh, 'processingRecordsAreUnavailableRefreshTo')}</p>
    </Panel>
  }
  const jobs = data.payment_jobs
  const issues = data.payment_fact_issues
  return <Panel title={affiliateText(zh, 'paymentProcessingStatus')}>
    <p className="mb-4 text-sm leading-relaxed text-gray-400">{affiliateText(zh, 'theseArePaymentAndCommissionProcessing')}</p>
    <p role="status" aria-atomic="true" className="mb-4 text-sm text-gray-300">{affiliateText(zh, 'recentJobCounts', jobs.length, issues.length)}</p>
    <div className="grid min-w-0 gap-5 lg:grid-cols-2">
      <section className="min-w-0" aria-label={affiliateText(zh, 'commissionJobs')}>
        <h4 className="mb-3 text-sm font-medium text-white">{affiliateText(zh, 'commissionJobs')}</h4>
        {!jobs.length ? <p className="text-sm text-gray-400">{affiliateText(zh, 'noNewPaymentJobs')}</p> : <ul tabIndex={0} className="max-h-96 space-y-3 overflow-y-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400">
          {jobs.map(job => <li key={job.payment_id} className="min-w-0 rounded-lg border border-white/10 p-3">
            <p className="text-sm text-purple-200">{stateLabel(job.state, zh)}</p>
            <p className="mt-1 break-all font-mono text-xs text-gray-400">{job.payment_id}</p>
            {job.reason_code && <p className="mt-2 text-sm text-gray-300">{reasonLabel(job.reason_code, zh)}</p>}
            <p className="mt-2 text-xs text-gray-400">{affiliateText(zh, 'attempts')}: {job.attempts} · {new Date(job.updated_at).toLocaleString(zh ? 'zh-CN' : 'en-US')}</p>
          </li>)}
        </ul>}
      </section>
      <section className="min-w-0" aria-label={affiliateText(zh, 'paymentIssues')}>
        <h4 className="mb-3 text-sm font-medium text-white">{affiliateText(zh, 'paymentIssues')}</h4>
        {!issues.length ? <p className="text-sm text-gray-400">{affiliateText(zh, 'noPaymentIssuesRecorded')}</p> : <ul tabIndex={0} className="max-h-96 space-y-3 overflow-y-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400">
          {issues.map(issue => <li key={issue.id} className="min-w-0 rounded-lg border border-amber-300/20 p-3">
            <p className="text-sm text-amber-200">{stateLabel(issue.state, zh)}</p>
            <p className="mt-1 break-all font-mono text-xs text-gray-400">{issue.payment_id || affiliateText(zh, 'websiteOrderNotMatched')}</p>
            <p className="mt-1 break-all text-xs text-gray-400">{affiliateText(zh, 'eventReference')}: {issue.webhook_id}</p>
            <p className="mt-2 text-sm text-gray-300">{reasonLabel(issue.reason_code, zh)}</p>
            <p className="mt-2 text-xs text-gray-400">{new Date(issue.received_at).toLocaleString(zh ? 'zh-CN' : 'en-US')}</p>
          </li>)}
        </ul>}
      </section>
    </div>
  </Panel>
}
