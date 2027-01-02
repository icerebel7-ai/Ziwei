import { useLanguage } from '@/contexts/LanguageContext'
import { useAuth } from '@/contexts/AuthContext'
import { Field, Panel, selectClass } from '@/components/partner/AffiliateViews'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { AffiliatePartner, AffiliatePolicy } from '@/types/affiliate'

export default function AffiliatePolicyPanel({ partners, policies, submit }: {
  partners: AffiliatePartner[]
  policies: AffiliatePolicy[]
  submit: (action: 'propose_policy' | 'approve_policy', payload: Record<string, unknown>) => void
}) {
  const { t } = useLanguage()
  const { user } = useAuth()
  const global = t('affiliate.globalDefault')
  const fields = [
    ['rate_bps', t('affiliate.netRateBps'), 0, 10000, 4000],
    ['window_hours', t('affiliate.registrationWindowHours'), 1, 87600, 720],
    ['freeze_hours', t('affiliate.freezeAfterPaymentHours'), 1, 87600, 720],
    ['cycle_days', t('affiliate.batchIntervalDays'), 1, 366, 30],
    ['minimum_minor', t('affiliate.minimumUSCents'), 0, 2147483647, 2000],
    ['limit_minor', t('affiliate.batchLimitUSCents'), 1, 2147483647, undefined],
  ] as const
  return <Panel title={t('affiliate.testPoliciesAndReview')}>
    <p className="mb-4 text-sm text-gray-300">{t('affiliate.simulationApprovalHint')}</p>
    <form className="grid min-w-0 gap-4 md:grid-cols-2" onSubmit={event => {
      event.preventDefault()
      const form = new FormData(event.currentTarget)
      submit('propose_policy', {
        partner_id: form.get('partner_id') || null,
        effective_at: new Date(String(form.get('effective_at'))).toISOString(),
        reason: form.get('reason'), payout_enabled: form.has('payout_enabled'),
        ...Object.fromEntries(fields.map(([key]) => [key, Number(form.get(key))])),
      })
    }}>
      <Field label={t('affiliate.appliesTo')}><select name="partner_id" className={selectClass}>
        <option value="">{global}</option>
        {partners.map(p => <option key={p.id} value={p.id}>{p.code}</option>)}
      </select></Field>
      <Field label={t('affiliate.effectiveTimeLocal')}><Input name="effective_at" type="datetime-local" required /></Field>
      {fields.map(([key, label, min, max, value]) => <Field key={key} label={label}>
        <Input name={key} type="number" required min={min} max={max} step={1} defaultValue={value} />
      </Field>)}
      <Field label={t('affiliate.reasonForChange')}><Input name="reason" required minLength={3} maxLength={500} /></Field>
      <label className="text-sm"><input name="payout_enabled" type="checkbox" /> {t('affiliate.allowSimulatedSubmissions')}</label>
      <Button type="submit">{t('affiliate.submitForReview')}</Button>
    </form>
    {policies.map(p => {
      const future = Date.parse(p.effective_at) > Date.now()
      const status = p.reviewer ? (future ? t('affiliate.scheduled') : t('affiliate.reviewed'))
        : future ? t('affiliate.pendingReview') : t('affiliate.expired')
      return <article key={p.id} className="mt-5 space-y-2 border-t border-white/15 pt-4 text-sm text-gray-300 [overflow-wrap:anywhere]">
        <h3 className="font-semibold text-white">{p.partner_id ? partners.find(row => row.id === p.partner_id)?.code || p.partner_id : global} · <span>{status}</span></h3>
        <p>{p.reason} · {p.id}</p>
        <p>{t('affiliate.effective')} {p.effective_at}</p>
        <p>{fields.map(([key, label]) => label + ' ' + p[key]).join(' · ')}</p>
        <p>{p.payout_enabled ? t('affiliate.simulatedSubmissionsOn') : t('affiliate.simulatedSubmissionsOff')}</p>
        <p>{t('affiliate.proposed')} {p.proposer} · {p.proposed_at}</p>
        {p.reviewer && <p>{t('affiliate.approved')} {p.reviewer} · {p.reviewed_at}</p>}
        {!p.reviewer && future && user && user.id !== p.proposer &&
          <Button type="button" onClick={() => submit('approve_policy', { id: p.id })}>{t('affiliate.approve')}</Button>}
      </article>
    })}
  </Panel>
}
