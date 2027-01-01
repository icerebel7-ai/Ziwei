'use client'

import { affiliateText } from '@/i18n'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import * as api from '@/api/affiliate'
import type { AffiliateOverview, AffiliatePartner, BatchStatus, LookupResult, PartnerStatus } from '@/types/affiliate'
import { Field, FinanceLists, Panel, selectClass, SimulationNotice, statusLabel } from '@/components/partner/AffiliateViews'
import PaymentProcessingStatus from './PaymentProcessingStatus'
import AffiliateUserSearch from './AffiliateUserSearch'
import AffiliatePilotScenario from './AffiliatePilotScenario'
import { formatExactMinor } from '@/lib/affiliate-batch-csv'
import { affiliateOperationMessageKey, type AffiliateCommandResult } from '@/lib/affiliate-operations'
import { affiliateOperations } from '@/api/affiliate-operations'
import AffiliatePolicyPanel from './AffiliatePolicyPanel'
import AffiliateVerifyNetPanel from './AffiliateVerifyNetPanel'

const statuses: PartnerStatus[] = ['pending', 'active', 'suspended', 'terminated']
const transitions: Record<BatchStatus, BatchStatus[]> = {
  draft: ['approved', 'failed'], approved: ['submitted', 'failed'],
  submitted: ['unknown', 'paid_simulated', 'failed'], unknown: ['unknown', 'paid_simulated', 'failed'],
  paid_simulated: [], failed: [],
}

export default function AffiliatesTab() {
  const { user } = useAuth()
  return user ? <AffiliateWorkspace actor={user.id} key={user.id} /> : null
}

function AffiliateWorkspace({ actor }: { actor: string }) {
  const { language, t } = useLanguage()
  const zh = language === 'zh'
  const [data, setData] = useState<AffiliateOverview | null>(null)
  const [partners, setPartners] = useState<AffiliatePartner[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const sequence = useRef(0)
  const [userId, setUserId] = useState('')
  const [code, setCode] = useState('')
  const [status, setStatus] = useState<PartnerStatus>('pending')
  const [policy, setPolicy] = useState<Record<string, string>>({ withdrawal: 'unconfirmed', bank: 'unconfirmed', partner_transfer: 'unconfirmed' })
  const [batchPartner, setBatchPartner] = useState('')
  const currency = 'USD'
  const [cutoffUtc, setCutoffUtc] = useState('')
  const [arrivalEvidence, setArrivalEvidence] = useState('')
  const [minimum, setMinimum] = useState('')
  const [batchId, setBatchId] = useState('')
  const [instruction, setInstruction] = useState<string>()
  const [choice, setChoice] = useState<BatchStatus>()
  const [changeAccount, setChangeAccount] = useState(false)
  const reviewed = data?.batches.find(batch => batch.id === batchId)
  const unsent = reviewed?.status === 'draft' || reviewed?.status === 'approved'
  const actions = reviewed ? transitions[reviewed.status].filter(item => !unsent || reviewed.review_digest || item === 'failed') : []
  const checking = reviewed?.status === 'submitted' || reviewed?.status === 'unknown'
  const [result, setResult] = useState<LookupResult>('unknown')
  const labels = {
    unknown: affiliateText(zh, 'unknown'), processing: affiliateText(zh, 'processing'),
    mismatch: affiliateText(zh, 'evidenceMismatchKeepLocked'),
    success: affiliateText(zh, 'successfulMatchReceipt'),
    not_debited: affiliateText(zh, 'confirmedNoDebitClose'),
  }
  const batchStatus = checking ? (result === 'success' ? 'paid_simulated' : result === 'not_debited' ? 'failed' : 'unknown') : choice && actions.includes(choice) ? choice : actions[0]
  const selfReview = unsent && batchStatus !== 'submitted' && reviewed.review?.creator === actor
  const returning = unsent && batchStatus === 'failed'
  const [receipt, setReceipt] = useState('')
  const [eventId, setEventId] = useState('')
  const [refunded, setRefunded] = useState('')
  const [refundEvidence, setRefundEvidence] = useState('')
  const [holdPayment, setHoldPayment] = useState('')
  const [holdEvidence, setHoldEvidence] = useState('')

  const load = useCallback(async (throwOnFailure = false) => {
    setInstruction(undefined)
    const request = ++sequence.current
    setLoading(true)
    setError('')
    const [overview, listing] = await Promise.all([api.getAdminOverview(), api.listPartners()])
    if (request !== sequence.current) return
    setLoading(false)
    if (overview.error || listing.error || !overview.data || !listing.data) {
      setData(null)
      setPartners([])
      const message = overview.error?.message || listing.error?.message || affiliateText(language === 'zh', 'affiliateDataCouldNotBeLoaded')
      setError(message)
      if (throwOnFailure) throw new Error(message)
      return
    }
    affiliateOperations.restoreAccess()
    setData(overview.data)
    setPartners(listing.data.partners)
    const feePolicy = overview.data.settings.feePolicy
    setPolicy(Object.fromEntries(['withdrawal', 'bank', 'partner_transfer'].map(key => [key, ['company', 'partner'].includes(String(feePolicy[key])) ? String(feePolicy[key]) : 'unconfirmed'])))
  }, [language])

  useEffect(() => { void load(); return () => { sequence.current++ } }, [load])
  const clearAffiliateScope = (message = '') => {
    sequence.current++
    setLoading(false)
    setData(null)
    setPartners([])
    setNotice('')
    setError(message)
  }

  const submitCommand = async (event: FormEvent | null, action: () => Promise<AffiliateCommandResult>) => {
    event?.preventDefault()
    if (busy) return
    setInstruction(undefined)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await action()
      if (result.discarded) return
      if (result.category === 'applied' && !result.refreshFailed && result.data && typeof result.data === 'object'
        && 'paymentReference' in result.data && result.data.paymentReference === batchId) setInstruction(batchId)
      const message = t(affiliateOperationMessageKey(result))
      if (result.category === 'unauthenticated' || result.category === 'forbidden') clearAffiliateScope(message)
      else if (result.category === 'applied' || result.category === 'replayed') {
        if (result.refreshFailed) setError(t('affiliateOperations.refreshFailed'))
        else setNotice(message)
      } else setError(message)
    } finally {
      setBusy(false)
    }
  }
  const choosePartner = (partner: AffiliatePartner) => { setUserId(partner.user_id); setCode(partner.code); setStatus(partner.status) }
  const partnerOptions = partners.map(row => <option key={row.id} value={row.id}>{row.code}</option>)

  return <div className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold text-white">{affiliateText(zh, 'affiliatePartners')}</h2><p className="mt-1 text-sm text-gray-400">{affiliateText(zh, 'managePartnerAccessCommissionRulesAnd')}</p></div><Button variant="secondary" disabled={loading || busy} onClick={() => void load()}><RefreshCw aria-hidden="true" className="mr-2 h-4 w-4" />{affiliateText(zh, 'refresh')}</Button></header>
    <SimulationNotice />
    {data && process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY === 'true' && <AffiliatePilotScenario partners={partners} onChange={() => load(true)} onScopeLost={clearAffiliateScope} />}
    {error && <div role="alert" className="rounded-lg border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-100">{error}{!data && <Button className="ml-3" variant="secondary" disabled={loading} onClick={() => void load()}>{affiliateText(zh, 'retry')}</Button>}</div>}
    {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
    {loading && <p role="status" className="text-sm text-gray-400">{affiliateText(zh, 'loadingAffiliateData')}</p>}
    {data && <fieldset disabled={loading || busy} className="min-w-0 space-y-5 disabled:opacity-70">
      <Tabs defaultValue="partners">
        <TabsList className="h-auto flex-wrap justify-start"><TabsTrigger value="partners">{affiliateText(zh, 'partners')}</TabsTrigger><TabsTrigger value="rules">{affiliateText(zh, 'rules')}</TabsTrigger><TabsTrigger value="finance">{affiliateText(zh, 'ordersAndTestSettlements')}</TabsTrigger></TabsList>
        <TabsContent value="partners" className="space-y-5">
          <Panel title={affiliateText(zh, 'partnerDirectory')}>{!partners.length ? <p className="text-sm text-gray-400">{affiliateText(zh, 'noPartnersYetAddOneUsing')}</p> : <div className="grid gap-3 md:grid-cols-2">{partners.map(row => <div key={row.id} className="min-w-0 rounded-lg border border-white/10 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="break-all font-medium text-white">{row.code}</span><span className="text-xs text-purple-200">{statusLabel(row.status, language)}</span></div><p className="mt-2 break-all text-sm text-gray-400">{row.email || row.user_id}</p>
            <details className="mt-2 text-sm text-gray-300">
              <summary className="cursor-pointer py-3 text-purple-200">{affiliateText(zh, 'previewPartnerAccess')}</summary>
              <p className="break-all">{affiliateText(zh, 'partnerID')} · {row.id}</p>
              {row.status === 'active' && row.can_share === true && process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY !== 'true'
                ? <><p>{affiliateText(zh, 'sharingIsAvailableWhileActive')}</p><code className="break-all">{window.location.origin}/?partner={row.code}</code></>
                : <p>{affiliateText(zh, 'publicSharingIsUnavailableHistoryIs')}</p>}
            </details>
            <Button variant="ghost" className="mt-2 min-h-11" onClick={() => choosePartner(row)}>{affiliateText(zh, 'editAccess')}</Button></div>)}</div>}</Panel>
          <Panel title={affiliateText(zh, 'createOrUpdatePartnerAccess')}><AffiliateUserSearch language={language} onSelect={selected => setUserId(selected.id)} /><form onSubmit={event => submitCommand(event, () => affiliateOperations.savePartner({ userId, code, status }, { refresh: () => load(true) }))} className="grid gap-4 md:grid-cols-2"><Field label={affiliateText(zh, 'websiteUserID')}><Input required value={userId} onChange={event => setUserId(event.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" pattern="[0-9a-fA-F-]{36}" /></Field><Field label={affiliateText(zh, 'partnerCode')} hint={affiliateText(zh, 'value464LettersDigitsUnderscoresOr')}><Input required minLength={4} maxLength={64} pattern="[A-Za-z0-9_-]{4,64}" value={code} onChange={event => setCode(event.target.value)} /></Field><Field label={affiliateText(zh, 'partnerStatus')}><select className={selectClass} value={status} onChange={event => setStatus(event.target.value as PartnerStatus)}>{statuses.map(item => <option key={item} value={item}>{statusLabel(item, language)}</option>)}</select></Field><div className="flex items-end"><Button type="submit">{busy ? affiliateText(zh, 'saving') : affiliateText(zh, 'saveAccess')}</Button></div></form></Panel>
        </TabsContent>
        <TabsContent value="rules" className="space-y-5">
          <AffiliatePolicyPanel zh={zh} partners={partners} policies={data.policies ?? []}
            submit={(action, payload) => submitCommand(null, () =>
              affiliateOperations.changePolicy(action, payload, { refresh: () => load(true) }))} />
          <Panel title={affiliateText(zh, 'draftFeePolicy')}><p className="mb-4 text-sm text-gray-400">{affiliateText(zh, 'theseDraftSettingsDoNotEnable')}</p><form className="grid gap-4 md:grid-cols-2" onSubmit={event => submitCommand(event, () => affiliateOperations.saveFeeDraft(policy, { refresh: () => load(true) }))}>{([['withdrawal', affiliateText(zh, 'platformWithdrawalFee')], ['bank', affiliateText(zh, 'bankReceivingFee')], ['partner_transfer', affiliateText(zh, 'partnerTransferFee')]] as const).map(([key, label]) => <Field key={key} label={label}><select className={selectClass} value={policy[key]} onChange={event => setPolicy(current => ({ ...current, [key]: event.target.value }))}><option value="unconfirmed">{affiliateText(zh, 'unconfirmed')}</option><option value="company">{affiliateText(zh, 'companyPaysDraft')}</option><option value="partner">{affiliateText(zh, 'partnerPaysDraft')}</option></select></Field>)}<div className="flex items-end"><Button type="submit">{affiliateText(zh, 'saveDraftFeePolicy')}</Button></div></form></Panel>
        </TabsContent>
        <TabsContent value="finance" className="space-y-5">{process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY !== 'true' && <Panel title={affiliateText(zh, 'paymentReconciliation')}><p className="mb-4 text-sm text-gray-400">{affiliateText(zh, 'retryCommissionProcessingFromVerifiedPayment')}</p><Button variant="secondary" onClick={() => void submitCommand(null, () => affiliateOperations.syncPayments({ refresh: () => load(true), newIntent: true }))}>{affiliateText(zh, 'retryPaymentReconciliation')}</Button></Panel>}<PaymentProcessingStatus data={data} language={language} /><FinanceLists data={data} admin partnerLabels={Object.fromEntries(partners.map(row => [row.id, row.code]))} />
          {data.commissions.some(row => row.state === 'held' && row.rule_snapshot.partner_status_at_payment === 'suspended') && <Panel title={affiliateText(zh, 'reviewTestOrdersCapturedDuringSuspension')}><p className="mb-4 text-sm text-gray-400">{affiliateText(zh, 'restoreActiveAccessResolveProviderEvents')}</p><form className="grid gap-4 md:grid-cols-2" onSubmit={event => submitCommand(event, () => affiliateOperations.releaseHold({ paymentId: holdPayment, evidence: holdEvidence }, { refresh: () => load(true) }))}><Field label={affiliateText(zh, 'suspendedTestOrder')}><select required className={selectClass} value={holdPayment} onChange={event => setHoldPayment(event.target.value)}><option value="">{affiliateText(zh, 'selectAnOrder')}</option>{data.commissions.filter(row => row.state === 'held' && row.rule_snapshot.partner_status_at_payment === 'suspended').map(row => <option key={row.id} value={row.payment_id}>{row.payment_id}</option>)}</select></Field><Field label={affiliateText(zh, 'suspensionReviewEvidence')}><Input required minLength={3} maxLength={1000} value={holdEvidence} onChange={event => setHoldEvidence(event.target.value)} /></Field><Button type="submit">{affiliateText(zh, 'releaseTestOrderHold')}</Button></form></Panel>}

          <Panel title={affiliateText(zh, 'reviewATestRefundDisputeEvent')}><p className="mb-4 text-sm leading-relaxed text-gray-400">{affiliateText(zh, 'checkTheOriginalOrderAndPayment')}</p><form className="grid gap-4 md:grid-cols-2" onSubmit={event => submitCommand(event, () => affiliateOperations.reviewEvent({ eventId, refundedMinor: refunded, evidence: refundEvidence }, { refresh: () => load(true) }))}><Field label={affiliateText(zh, 'eventToReview')}><select required className={selectClass} value={eventId} onChange={event => setEventId(event.target.value)}><option value="">{affiliateText(zh, 'selectAnEvent')}</option>{data.events.filter(row => !row.resolved).map(row => <option key={row.id} value={row.id}>{row.event_type} · {row.provider_payment_id}</option>)}</select></Field><Field label={affiliateText(zh, 'cumulativeRefundedGrossMinorUnits')}><Input type="number" min="0" max={Number.MAX_SAFE_INTEGER} step="1" value={refunded} onChange={event => setRefunded(event.target.value)} /></Field><Field label={affiliateText(zh, 'reviewEvidenceNotes')}><Input required minLength={3} maxLength={1000} value={refundEvidence} onChange={event => setRefundEvidence(event.target.value)} /></Field><div className="flex items-end"><Button type="submit">{affiliateText(zh, 'reviewTestEvent')}</Button></div></form></Panel>
          <AffiliateVerifyNetPanel commissions={data.commissions} disabled={loading || busy} onBusyChange={setBusy} onScopeLost={clearAffiliateScope} refresh={load} />
          <Panel title={affiliateText(zh, 'createASimulatedSettlement')}><form className="grid gap-4 md:grid-cols-2" onSubmit={event => submitCommand(event, () => affiliateOperations.createBatch({ partnerId: batchPartner, currency, minimumMinor: minimum, cutoffUtc, arrivalEvidence }, { refresh: () => load(true) }))}><Field label={affiliateText(zh, 'partner')}><select required className={selectClass} value={batchPartner} onChange={event => setBatchPartner(event.target.value)}><option value="">{affiliateText(zh, 'selectAPartner')}</option>{partnerOptions}</select></Field><Field label={affiliateText(zh, 'settlementCurrencyUSDOnly')}><Input readOnly value={currency} /></Field>
            <Field label={affiliateText(zh, 'settlementCutoffUTCInclusive')}>
              <Input name="cutoff_at" required type="datetime-local" step="1" value={cutoffUtc} onChange={event => setCutoffUtc(event.target.value)} />
            </Field>
            <Field label={affiliateText(zh, 'companyDepositReference')}>
              <Input name="arrival_evidence" required minLength={3} maxLength={500} value={arrivalEvidence} onChange={event => setArrivalEvidence(event.target.value)} />
            </Field>
            <Field label={affiliateText(zh, 'minimumAmountForThisBatchMinor')} hint={affiliateText(zh, 'amountsBelowTheHigherOfThis')}><Input required type="number" min="0" step="1" max={Number.MAX_SAFE_INTEGER} value={minimum} onChange={event => setMinimum(event.target.value)} /></Field><div className="flex items-end"><Button type="submit">{affiliateText(zh, 'createSimulatedBatch')}</Button></div></form></Panel>
          <Panel title={affiliateText(zh, 'independentReviewAndSimulatedPayment')}>
            <form className="grid gap-4 md:grid-cols-2" onSubmit={event => submitCommand(event, () => {
              const proof = new FormData(event.currentTarget)
              return affiliateOperations.changeBatchStatus({
                batchId, status: batchStatus, receiptReference: receipt,
                lookup: checking ? {
                  reference: batchStatus === 'unknown' ? batchId : String(proof.get('proof_reference')).trim(),
                  version: reviewed.lookup_version ?? 0, result,
                  ...(batchStatus !== 'unknown' && {
                    amount_minor: Number(proof.get('proof_amount')),
                    currency: String(proof.get('proof_currency')),
                  }),
                } : undefined,
                changeAccount: returning && changeAccount,
                expectedDigest: reviewed?.review_digest, expectedStatus: reviewed?.status ?? '',
                expectedAmountMinor: reviewed?.amount_minor ?? -1,
              }, { refresh: () => load(true) })
            })}>
              <Field label={affiliateText(zh, 'testBatch')}>
                <select name="batch_id" required className={selectClass} value={batchId} onChange={event => {
                  setInstruction(undefined)
                  setResult('unknown')
                  setBatchId(event.target.value)
                  setChoice(undefined)
                  setReceipt('')
                  setChangeAccount(false)
                }}>
                  <option value="">{affiliateText(zh, 'selectABatch')}</option>
                  {data.batches.map(row => <option key={row.id} value={row.id}>{row.id} · {statusLabel(row.status, language)} · {formatExactMinor(String(row.amount_minor), row.currency)}</option>)}
                </select>
              </Field>
              {reviewed && <div className="min-w-0 space-y-2 break-all rounded-lg border border-white/10 p-4 text-sm text-gray-200 md:col-span-2">
                <p>{reviewed.partner_id} · {formatExactMinor(String(reviewed.amount_minor), reviewed.currency)}</p>
                {reviewed.review ? <>
                  <p>{affiliateText(zh, 'simulatedAccountVersion')} {reviewed.review.account_version}</p>
                  <p>{affiliateText(zh, 'preparedBy')} {reviewed.review.creator}</p>
                  <p>{affiliateText(zh, 'depositReference')} {reviewed.arrival_evidence} · {reviewed.cutoff_at}</p>
                  <p>{affiliateText(zh, 'ordersCommissionsDeductionsAndFeeEvidence')}</p>
                  {reviewed.review.items.map(item => <p key={item.ledger}>{item.payment} · {formatExactMinor(String(item.delta), reviewed.currency)} · {item.evidence}</p>)}
                  <p>{affiliateText(zh, 'reviewDigest')} {reviewed.review_digest}</p>
                  {reviewed.approved_by && <p>{affiliateText(zh, 'approvedBy')} {reviewed.approved_by}</p>}
                </> : unsent && <p>{affiliateText(zh, 'missingReviewDetailsReturnThisLegacy')}</p>}
                {reviewed.return_reason && <p>{reviewed.return_reason}</p>}
              </div>}
              {batchStatus && <>
                {checking ? <>
                  <div className="break-all text-sm text-amber-200 md:col-span-2">
                    <p>{affiliateText(zh, 'originalPaymentReference')}{batchId}</p>
                    {instruction === batchId && reviewed.status === 'submitted'
                      ? <strong>{affiliateText(zh, 'oneManualPayoutSimulationOnly')}</strong>
                      : <p>{affiliateText(zh, 'lookUpThisReferenceOnlyDo')}</p>}
                    {reviewed.lookup_result && <strong>{labels[reviewed.lookup_result]}</strong>}
                  </div>
                  <Field label={affiliateText(zh, 'lookupResult')}>
                    <select name="lookup_result" className={selectClass} value={result} onChange={event => {
                      setInstruction(undefined)
                      setResult(event.target.value as LookupResult)
                      setReceipt('')
                    }}>
                      {Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                  </Field>
                  {batchStatus !== 'unknown' && <div className="space-y-2" key={batchId + result}>
                    <Field label={affiliateText(zh, 'paymentReferenceOnEvidence')}><Input required name="proof_reference" /></Field>
                    <Field label={affiliateText(zh, 'evidenceAmountMinorUnits')}><Input required name="proof_amount" type="number" min="1" /></Field>
                    <Field label={affiliateText(zh, 'evidenceCurrency')}><Input required name="proof_currency" pattern="[A-Z]{3}" /></Field>
                  </div>}
                </> : <Field label={affiliateText(zh, 'action')}>
                  <select name="status" className={selectClass} value={batchStatus} onChange={event => {
                    setChoice(event.target.value as BatchStatus)
                    setChangeAccount(false)
                    setReceipt('')
                  }}>
                    {actions.map(item => <option key={item} value={item}>{item === 'submitted' ? affiliateText(zh, 'reservePaymentReferenceBeforeManualSimulation') : unsent && item === 'failed' ? affiliateText(zh, 'return') : statusLabel(item, language)}</option>)}
                  </select>
                </Field>}
                {(batchStatus === 'paid_simulated' || batchStatus === 'failed') && <Field label={returning ? affiliateText(zh, 'reasonForReturn') : affiliateText(zh, 'receiptOrConfirmedNonDebitEvidence')}>
                  <Input name="receipt_reference" type="text" required minLength={3} maxLength={500} value={receipt} onChange={event => setReceipt(event.target.value)} />
                </Field>}
                {returning && <label><input type="checkbox" name="change_account" checked={changeAccount} onChange={event => setChangeAccount(event.target.checked)} /> {affiliateText(zh, 'changeSimulatedPayoutAccountAndCancel')}</label>}
                {selfReview && <p>{affiliateText(zh, 'anotherAdministratorMustReviewThisBatch')}</p>}
                <div><Button disabled={selfReview} type="submit">{affiliateText(zh, 'confirmAction')}</Button></div>
              </>}
            </form>
          </Panel>
        </TabsContent>
      </Tabs>
    </fieldset>}
  </div>
}
