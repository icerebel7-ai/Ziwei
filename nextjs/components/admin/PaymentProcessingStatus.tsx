'use client'

import { formatTranslation, type Translator } from '@/i18n'
import { useLanguage } from '@/contexts/LanguageContext'
import type { AffiliateOverview } from '@/types/affiliate'
import { Panel } from '@/components/partner/AffiliateViews'

function stateLabel(state: string, t: Translator) {
  const labels: Record<string, string> = {
    pending: t('affiliate.pendingProcessing'),
    fulfillment_pending: t('affiliate.creditFulfillmentPending'),
    retry: t('affiliate.retryNeeded'),
    failed: t('affiliate.processingFailed'),
    completed: t('affiliate.completed'),
    not_applicable: t('affiliate.noApplicableCommission'),
    awaiting_evidence: t('affiliate.evidenceRequired'),
    reconciliation_required: t('affiliate.reconciliationRequired'),
    conflict: t('affiliate.conflictingFactsHeld'),
    fulfilled: t('affiliate.creditsFulfilled'),
    already_processed: t('affiliate.alreadyProcessed'),
  }
  return labels[state] || t('affiliate.reviewRequired')
}

function reasonLabel(reason: string | null, t: Translator) {
  if (!reason) return ''
  if (/chronology|ordering|earlier|first_order/.test(reason)) return t('affiliate.thePaymentSequenceNeedsReview')
  if (reason === 'registration_time_required') return t('affiliate.originalRegistrationTimeNeedsReviewCommission')
  if (/time|occurred/.test(reason)) return t('affiliate.missingPaymentTime')
  if (/conflict/.test(reason)) return t('affiliate.paymentFactsDisagreeTheOrderRemains')
  if (/session|checkout/.test(reason)) return t('affiliate.checkTheCheckoutSessionEvidenceThen')
  if (/product|cart/.test(reason)) return t('affiliate.thePurchasedProductAndWebsiteOrder')
  if (/currency/.test(reason)) return t('affiliate.automaticProcessingIsNotVerifiedFor')
  if (/capture|processing|retry/.test(reason)) return t('affiliate.processingIsIncompleteRetryingWillNot')
  return t('affiliate.paymentEvidenceNeedsManualReview')
}

export default function PaymentProcessingStatus({ data }: { data: AffiliateOverview }) {
  const { language, t } = useLanguage()
  if (!Array.isArray(data.payment_jobs) || !Array.isArray(data.payment_fact_issues)) {
    return <Panel title={t('affiliate.paymentProcessingStatus')}>
      <p role="status" className="text-sm text-gray-400">{t('affiliate.processingRecordsAreUnavailableRefreshTo')}</p>
    </Panel>
  }
  const jobs = data.payment_jobs
  const issues = data.payment_fact_issues
  return <Panel title={t('affiliate.paymentProcessingStatus')}>
    <p className="mb-4 text-sm leading-relaxed text-gray-400">{t('affiliate.theseArePaymentAndCommissionProcessing')}</p>
    <p role="status" aria-atomic="true" className="mb-4 text-sm text-gray-300">{formatTranslation(t('affiliate.recentJobCounts'), jobs.length, issues.length)}</p>
    <div className="grid min-w-0 gap-5 lg:grid-cols-2">
      <section className="min-w-0" aria-label={t('affiliate.commissionJobs')}>
        <h4 className="mb-3 text-sm font-medium text-white">{t('affiliate.commissionJobs')}</h4>
        {!jobs.length ? <p className="text-sm text-gray-400">{t('affiliate.noNewPaymentJobs')}</p> : <ul tabIndex={0} className="max-h-96 space-y-3 overflow-y-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400">
          {jobs.map(job => <li key={job.payment_id} className="min-w-0 rounded-lg border border-white/10 p-3">
            <p className="text-sm text-purple-200">{stateLabel(job.state, t)}</p>
            <p className="mt-1 break-all font-mono text-xs text-gray-400">{job.payment_id}</p>
            {job.reason_code && <p className="mt-2 text-sm text-gray-300">{reasonLabel(job.reason_code, t)}</p>}
            <p className="mt-2 text-xs text-gray-400">{t('affiliate.attempts')}: {job.attempts} · {new Date(job.updated_at).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US')}</p>
          </li>)}
        </ul>}
      </section>
      <section className="min-w-0" aria-label={t('affiliate.paymentIssues')}>
        <h4 className="mb-3 text-sm font-medium text-white">{t('affiliate.paymentIssues')}</h4>
        {!issues.length ? <p className="text-sm text-gray-400">{t('affiliate.noPaymentIssuesRecorded')}</p> : <ul tabIndex={0} className="max-h-96 space-y-3 overflow-y-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400">
          {issues.map(issue => <li key={issue.id} className="min-w-0 rounded-lg border border-amber-300/20 p-3">
            <p className="text-sm text-amber-200">{stateLabel(issue.state, t)}</p>
            <p className="mt-1 break-all font-mono text-xs text-gray-400">{issue.payment_id || t('affiliate.websiteOrderNotMatched')}</p>
            <p className="mt-1 break-all text-xs text-gray-400">{t('affiliate.eventReference')}: {issue.webhook_id}</p>
            <p className="mt-2 text-sm text-gray-300">{reasonLabel(issue.reason_code, t)}</p>
            <p className="mt-2 text-xs text-gray-400">{new Date(issue.received_at).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US')}</p>
          </li>)}
        </ul>}
      </section>
    </div>
  </Panel>
}
