'use client'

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
    unknown: zh ? '结果未知' : 'Unknown', processing: zh ? '处理中' : 'Processing',
    mismatch: zh ? '凭证不符，保持锁定' : 'Evidence mismatch, keep locked',
    success: zh ? '查到成功，核对回单' : 'Successful, match receipt',
    not_debited: zh ? '已确认未扣款，关闭' : 'Confirmed no debit, close',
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
      const message = overview.error?.message || listing.error?.message || (language === 'zh' ? '分销数据暂时无法加载。' : 'Affiliate data could not be loaded.')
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
    <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold text-white">{zh ? '达人分销' : 'Affiliate partners'}</h2><p className="mt-1 text-sm text-gray-400">{zh ? '管理合作资格、规则与可核对的佣金记录。' : 'Manage partner access, commission rules and traceable earnings.'}</p></div><Button variant="secondary" disabled={loading || busy} onClick={() => void load()}><RefreshCw aria-hidden="true" className="mr-2 h-4 w-4" />{zh ? '刷新' : 'Refresh'}</Button></header>
    <SimulationNotice />
    {data && process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY === 'true' && <AffiliatePilotScenario partners={partners} onChange={() => load(true)} onScopeLost={clearAffiliateScope} />}
    {error && <div role="alert" className="rounded-lg border border-rose-400/30 bg-rose-400/10 p-4 text-sm text-rose-100">{error}{!data && <Button className="ml-3" variant="secondary" disabled={loading} onClick={() => void load()}>{zh ? '重试' : 'Retry'}</Button>}</div>}
    {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
    {loading && <p role="status" className="text-sm text-gray-400">{zh ? '正在加载分销数据…' : 'Loading affiliate data…'}</p>}
    {data && <fieldset disabled={loading || busy} className="min-w-0 space-y-5 disabled:opacity-70">
      <Tabs defaultValue="partners">
        <TabsList className="h-auto flex-wrap justify-start"><TabsTrigger value="partners">{zh ? '达人资格' : 'Partners'}</TabsTrigger><TabsTrigger value="rules">{zh ? '佣金规则' : 'Rules'}</TabsTrigger><TabsTrigger value="finance">{zh ? '订单与测试结算' : 'Orders and test settlements'}</TabsTrigger></TabsList>
        <TabsContent value="partners" className="space-y-5">
          <Panel title={zh ? '合作达人' : 'Partner directory'}>{!partners.length ? <p className="text-sm text-gray-400">{zh ? '尚未开通达人。请使用已有网站账号的用户 ID 添加。' : 'No partners yet. Add one using an existing website user ID.'}</p> : <div className="grid gap-3 md:grid-cols-2">{partners.map(row => <div key={row.id} className="min-w-0 rounded-lg border border-white/10 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><span className="break-all font-medium text-white">{row.code}</span><span className="text-xs text-purple-200">{statusLabel(row.status, language)}</span></div><p className="mt-2 break-all text-sm text-gray-400">{row.email || row.user_id}</p>
            <details className="mt-2 text-sm text-gray-300">
              <summary className="cursor-pointer py-3 text-purple-200">{zh ? '预览达人资格' : 'Preview partner access'}</summary>
              <p className="break-all">{zh ? '财务身份' : 'Partner ID'} · {row.id}</p>
              {row.status === 'active' && row.can_share === true && process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY !== 'true'
                ? <><p>{zh ? '合作有效期间可持续分享' : 'Sharing is available while active'}</p><code className="break-all">{window.location.origin}/?partner={row.code}</code></>
                : <p>{zh ? '不可正式分享，历史记录保留。' : 'Public sharing is unavailable. History is retained.'}</p>}
            </details>
            <Button variant="ghost" className="mt-2 min-h-11" onClick={() => choosePartner(row)}>{zh ? '编辑资格' : 'Edit access'}</Button></div>)}</div>}</Panel>
          <Panel title={zh ? '开通或更新达人资格' : 'Create or update partner access'}><AffiliateUserSearch language={language} onSelect={selected => setUserId(selected.id)} /><form onSubmit={event => submitCommand(event, () => affiliateOperations.savePartner({ userId, code, status }, { refresh: () => load(true) }))} className="grid gap-4 md:grid-cols-2"><Field label={zh ? '网站用户 ID' : 'Website user ID'}><Input required value={userId} onChange={event => setUserId(event.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" pattern="[0-9a-fA-F-]{36}" /></Field><Field label={zh ? '专属推广码' : 'Partner code'} hint={zh ? '4–64 位字母、数字、下划线或短横线。' : '4–64 letters, digits, underscores or hyphens.'}><Input required minLength={4} maxLength={64} pattern="[A-Za-z0-9_-]{4,64}" value={code} onChange={event => setCode(event.target.value)} /></Field><Field label={zh ? '合作状态' : 'Partner status'}><select className={selectClass} value={status} onChange={event => setStatus(event.target.value as PartnerStatus)}>{statuses.map(item => <option key={item} value={item}>{statusLabel(item, language)}</option>)}</select></Field><div className="flex items-end"><Button type="submit">{busy ? (zh ? '保存中…' : 'Saving…') : (zh ? '保存资格' : 'Save access')}</Button></div></form></Panel>
        </TabsContent>
        <TabsContent value="rules" className="space-y-5">
          <AffiliatePolicyPanel zh={zh} partners={partners} policies={data.policies ?? []}
            submit={(action, payload) => submitCommand(null, () =>
              affiliateOperations.changePolicy(action, payload, { refresh: () => load(true) }))} />
          <Panel title={zh ? '费用承担草案' : 'Draft fee policy'}><p className="mb-4 text-sm text-gray-400">{zh ? '此处仅保存待确认的合作配置，不启用真实付款，也不自动改变已记账金额。' : 'These draft settings do not enable real payouts or rewrite recorded amounts.'}</p><form className="grid gap-4 md:grid-cols-2" onSubmit={event => submitCommand(event, () => affiliateOperations.saveFeeDraft(policy, { refresh: () => load(true) }))}>{([['withdrawal', zh ? '平台提现费' : 'Platform withdrawal fee'], ['bank', zh ? '银行收款费' : 'Bank receiving fee'], ['partner_transfer', zh ? '达人转账费' : 'Partner transfer fee']] as const).map(([key, label]) => <Field key={key} label={label}><select className={selectClass} value={policy[key]} onChange={event => setPolicy(current => ({ ...current, [key]: event.target.value }))}><option value="unconfirmed">{zh ? '待确认' : 'Unconfirmed'}</option><option value="company">{zh ? '公司承担（草案）' : 'Company pays (draft)'}</option><option value="partner">{zh ? '达人承担（草案）' : 'Partner pays (draft)'}</option></select></Field>)}<div className="flex items-end"><Button type="submit">{zh ? '保存费用草案' : 'Save draft fee policy'}</Button></div></form></Panel>
        </TabsContent>
        <TabsContent value="finance" className="space-y-5">{process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY !== 'true' && <Panel title={zh ? '付款事实同步' : 'Payment reconciliation'}><p className="mb-4 text-sm text-gray-400">{zh ? '从已核验付款记录重试同步佣金任务。此操作不会再次扣款，也不会将未知净额视为已核实。' : 'Retry commission processing from verified payment records. This does not charge customers again or treat unknown net amounts as verified.'}</p><Button variant="secondary" onClick={() => void submitCommand(null, () => affiliateOperations.syncPayments({ refresh: () => load(true), newIntent: true }))}>{zh ? '重试付款记录同步' : 'Retry payment reconciliation'}</Button></Panel>}<PaymentProcessingStatus data={data} language={language} /><FinanceLists data={data} admin partnerLabels={Object.fromEntries(partners.map(row => [row.id, row.code]))} />
          {data.commissions.some(row => row.state === 'held' && row.rule_snapshot.partner_status_at_payment === 'suspended') && <Panel title={zh ? '审核暂停期间的测试订单' : 'Review test orders captured during suspension'}><p className="mb-4 text-sm text-gray-400">{zh ? '恢复合作后，核清未决争议并记录审阅依据，才能释放订单继续净额核验。此处不触发付款。' : 'Restore active access, resolve provider events and record review evidence before releasing an order for net verification. This does not make a payment.'}</p><form className="grid gap-4 md:grid-cols-2" onSubmit={event => submitCommand(event, () => affiliateOperations.releaseHold({ paymentId: holdPayment, evidence: holdEvidence }, { refresh: () => load(true) }))}><Field label={zh ? '暂停待审订单' : 'Suspended test order'}><select required className={selectClass} value={holdPayment} onChange={event => setHoldPayment(event.target.value)}><option value="">{zh ? '请选择' : 'Select an order'}</option>{data.commissions.filter(row => row.state === 'held' && row.rule_snapshot.partner_status_at_payment === 'suspended').map(row => <option key={row.id} value={row.payment_id}>{row.payment_id}</option>)}</select></Field><Field label={zh ? '暂停订单审阅依据' : 'Suspension review evidence'}><Input required minLength={3} maxLength={1000} value={holdEvidence} onChange={event => setHoldEvidence(event.target.value)} /></Field><Button type="submit">{zh ? '释放测试订单待审状态' : 'Release test order hold'}</Button></form></Panel>}

          <Panel title={zh ? '审核测试退款 / 争议事件' : 'Review a test refund / dispute event'}><p className="mb-4 text-sm leading-relaxed text-gray-400">{zh ? '先核对原订单及支付平台事件，再输入该订单截至本次的累计退款金额，使用原订单币种的最小单位。已有佣金按原记录冲回；未知或未解决事件继续冻结。' : 'Check the original order and payment provider event first. Enter the cumulative refunded gross amount in the original currency minor units. Commissions reverse against their original records; unresolved events remain held.'}</p><form className="grid gap-4 md:grid-cols-2" onSubmit={event => submitCommand(event, () => affiliateOperations.reviewEvent({ eventId, refundedMinor: refunded, evidence: refundEvidence }, { refresh: () => load(true) }))}><Field label={zh ? '待审核事件' : 'Event to review'}><select required className={selectClass} value={eventId} onChange={event => setEventId(event.target.value)}><option value="">{zh ? '请选择' : 'Select an event'}</option>{data.events.filter(row => !row.resolved).map(row => <option key={row.id} value={row.id}>{row.event_type} · {row.provider_payment_id}</option>)}</select></Field><Field label={zh ? '累计退款金额（最小单位）' : 'Cumulative refunded gross (minor units)'}><Input type="number" min="0" max={Number.MAX_SAFE_INTEGER} step="1" value={refunded} onChange={event => setRefunded(event.target.value)} /></Field><Field label={zh ? '审核凭据 / 说明' : 'Review evidence / notes'}><Input required minLength={3} maxLength={1000} value={refundEvidence} onChange={event => setRefundEvidence(event.target.value)} /></Field><div className="flex items-end"><Button type="submit">{zh ? '审核测试事件' : 'Review test event'}</Button></div></form></Panel>
          <AffiliateVerifyNetPanel commissions={data.commissions} disabled={loading || busy} onBusyChange={setBusy} onScopeLost={clearAffiliateScope} refresh={load} />
          <Panel title={zh ? '创建模拟结算批次' : 'Create a simulated settlement'}><form className="grid gap-4 md:grid-cols-2" onSubmit={event => submitCommand(event, () => affiliateOperations.createBatch({ partnerId: batchPartner, currency, minimumMinor: minimum, cutoffUtc, arrivalEvidence }, { refresh: () => load(true) }))}><Field label={zh ? '达人' : 'Partner'}><select required className={selectClass} value={batchPartner} onChange={event => setBatchPartner(event.target.value)}><option value="">{zh ? '请选择' : 'Select a partner'}</option>{partnerOptions}</select></Field><Field label={zh ? '结算币种（首期仅 USD）' : 'Settlement currency (USD only)'}><Input readOnly value={currency} /></Field>
            <Field label={zh ? '结算截止时刻（UTC，含整点）' : 'Settlement cutoff (UTC, inclusive)'}>
              <Input name="cutoff_at" required type="datetime-local" step="1" value={cutoffUtc} onChange={event => setCutoffUtc(event.target.value)} />
            </Field>
            <Field label={zh ? '公司到账凭证编号' : 'Company deposit reference'}>
              <Input name="arrival_evidence" required minLength={3} maxLength={500} value={arrivalEvidence} onChange={event => setArrivalEvidence(event.target.value)} />
            </Field>
            <Field label={zh ? '本批次最低金额（最小单位）' : 'Minimum amount for this batch (minor units)'} hint={zh ? '按本次输入和已生效政策中较高的门槛执行，不足则结转。' : 'Amounts below the higher of this minimum and the active policy minimum carry forward.'}><Input required type="number" min="0" step="1" max={Number.MAX_SAFE_INTEGER} value={minimum} onChange={event => setMinimum(event.target.value)} /></Field><div className="flex items-end"><Button type="submit">{zh ? '生成模拟批次' : 'Create simulated batch'}</Button></div></form></Panel>
          <Panel title={zh ? '独立复核与模拟付款' : 'Independent review and simulated payment'}>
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
              <Field label={zh ? '测试批次' : 'Test batch'}>
                <select name="batch_id" required className={selectClass} value={batchId} onChange={event => {
                  setInstruction(undefined)
                  setResult('unknown')
                  setBatchId(event.target.value)
                  setChoice(undefined)
                  setReceipt('')
                  setChangeAccount(false)
                }}>
                  <option value="">{zh ? '请选择' : 'Select a batch'}</option>
                  {data.batches.map(row => <option key={row.id} value={row.id}>{row.id} · {statusLabel(row.status, language)} · {formatExactMinor(String(row.amount_minor), row.currency)}</option>)}
                </select>
              </Field>
              {reviewed && <div className="min-w-0 space-y-2 break-all rounded-lg border border-white/10 p-4 text-sm text-gray-200 md:col-span-2">
                <p>{reviewed.partner_id} · {formatExactMinor(String(reviewed.amount_minor), reviewed.currency)}</p>
                {reviewed.review ? <>
                  <p>{zh ? '模拟账户版本' : 'Simulated account version'} {reviewed.review.account_version}</p>
                  <p>{zh ? '制单人' : 'Prepared by'} {reviewed.review.creator}</p>
                  <p>{zh ? '到账凭证' : 'Deposit reference'} {reviewed.arrival_evidence} · {reviewed.cutoff_at}</p>
                  <p>{zh ? '订单、佣金与扣项、费用凭证' : 'Orders, commissions, deductions and fee evidence'}</p>
                  {reviewed.review.items.map(item => <p key={item.ledger}>{item.payment} · {formatExactMinor(String(item.delta), reviewed.currency)} · {item.evidence}</p>)}
                  <p>{zh ? '复核摘要' : 'Review digest'} {reviewed.review_digest}</p>
                  {reviewed.approved_by && <p>{zh ? '批准人' : 'Approved by'} {reviewed.approved_by}</p>}
                </> : unsent && <p>{zh ? '旧批次缺少复核依据，请退回重制。' : 'Missing review details. Return this legacy batch for reissue.'}</p>}
                {reviewed.return_reason && <p>{reviewed.return_reason}</p>}
              </div>}
              {batchStatus && <>
                {checking ? <>
                  <div className="break-all text-sm text-amber-200 md:col-span-2">
                    <p>{zh ? '原付款参考号 ' : 'Original payment reference '}{batchId}</p>
                    {instruction === batchId && reviewed.status === 'submitted'
                      ? <strong>{zh ? '仅限一次人工出款演练' : 'One manual payout simulation only'}</strong>
                      : <p>{zh ? '仅按原号查款，禁止重复送款。' : 'Look up this reference only. Do not send again.'}</p>}
                    {reviewed.lookup_result && <strong>{labels[reviewed.lookup_result]}</strong>}
                  </div>
                  <Field label={zh ? '原号查款结果' : 'Lookup result'}>
                    <select name="lookup_result" className={selectClass} value={result} onChange={event => {
                      setInstruction(undefined)
                      setResult(event.target.value as LookupResult)
                      setReceipt('')
                    }}>
                      {Object.entries(labels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                  </Field>
                  {batchStatus !== 'unknown' && <div className="space-y-2" key={batchId + result}>
                    <Field label={zh ? '凭证上的付款参考号' : 'Payment reference on evidence'}><Input required name="proof_reference" /></Field>
                    <Field label={zh ? '凭证金额（分）' : 'Evidence amount (minor units)'}><Input required name="proof_amount" type="number" min="1" /></Field>
                    <Field label={zh ? '凭证币种' : 'Evidence currency'}><Input required name="proof_currency" pattern="[A-Z]{3}" /></Field>
                  </div>}
                </> : <Field label={zh ? '操作' : 'Action'}>
                  <select name="status" className={selectClass} value={batchStatus} onChange={event => {
                    setChoice(event.target.value as BatchStatus)
                    setChangeAccount(false)
                    setReceipt('')
                  }}>
                    {actions.map(item => <option key={item} value={item}>{item === 'submitted' ? (zh ? '占用付款参考号，再按原号模拟出款' : 'Reserve payment reference before manual simulation') : unsent && item === 'failed' ? (zh ? '退回' : 'Return') : statusLabel(item, language)}</option>)}
                  </select>
                </Field>}
                {(batchStatus === 'paid_simulated' || batchStatus === 'failed') && <Field label={returning ? (zh ? '退回原因' : 'Reason for return') : (zh ? '回单或明确未扣款凭证编号' : 'Receipt or confirmed non-debit evidence ID')}>
                  <Input name="receipt_reference" type="text" required minLength={3} maxLength={500} value={receipt} onChange={event => setReceipt(event.target.value)} />
                </Field>}
                {returning && <label><input type="checkbox" name="change_account" checked={changeAccount} onChange={event => setChangeAccount(event.target.checked)} /> {zh ? '更换模拟收款账户并撤批' : 'Change simulated payout account and cancel batch'}</label>}
                {selfReview && <p>{zh ? '请由另一位管理员独立复核。' : 'Another administrator must review this batch.'}</p>}
                <div><Button disabled={selfReview} type="submit">{zh ? '确认操作' : 'Confirm action'}</Button></div>
              </>}
            </form>
          </Panel>
        </TabsContent>
      </Tabs>
    </fieldset>}
  </div>
}
