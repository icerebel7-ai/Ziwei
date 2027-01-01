import { affiliateText } from '@/i18n'
import { useAuth } from '@/contexts/AuthContext'
import { Field, Panel, selectClass } from '@/components/partner/AffiliateViews'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { AffiliatePartner, AffiliatePolicy } from '@/types/affiliate'

export default function AffiliatePolicyPanel({ zh, partners, policies, submit }: {
  zh: boolean
  partners: AffiliatePartner[]
  policies: AffiliatePolicy[]
  submit: (action: 'propose_policy' | 'approve_policy', payload: Record<string, unknown>) => void
}) {
  const { user } = useAuth()
  const global = affiliateText(zh, 'globalDefault')
  const fields = [
    ['rate_bps', affiliateText(zh, 'netRateBps'), 0, 10000, 4000],
    ['window_hours', affiliateText(zh, 'registrationWindowHours'), 1, 87600, 720],
    ['freeze_hours', affiliateText(zh, 'freezeAfterPaymentHours'), 1, 87600, 720],
    ['cycle_days', affiliateText(zh, 'batchIntervalDays'), 1, 366, 30],
    ['minimum_minor', affiliateText(zh, 'minimumUSCents'), 0, 2147483647, 2000],
    ['limit_minor', affiliateText(zh, 'batchLimitUSCents'), 1, 2147483647, undefined],
  ] as const
  return <Panel title={affiliateText(zh, 'testPoliciesAndReview')}>
    <p className="mb-4 text-sm text-gray-300">{affiliateText(zh, 'simulationApprovalHint')}</p>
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
      <Field label={affiliateText(zh, 'appliesTo')}><select name="partner_id" className={selectClass}>
        <option value="">{global}</option>
        {partners.map(p => <option key={p.id} value={p.id}>{p.code}</option>)}
      </select></Field>
      <Field label={affiliateText(zh, 'effectiveTimeLocal')}><Input name="effective_at" type="datetime-local" required /></Field>
      {fields.map(([key, label, min, max, value]) => <Field key={key} label={label}>
        <Input name={key} type="number" required min={min} max={max} step={1} defaultValue={value} />
      </Field>)}
      <Field label={affiliateText(zh, 'reasonForChange')}><Input name="reason" required minLength={3} maxLength={500} /></Field>
      <label className="text-sm"><input name="payout_enabled" type="checkbox" /> {affiliateText(zh, 'allowSimulatedSubmissions')}</label>
      <Button type="submit">{affiliateText(zh, 'submitForReview')}</Button>
    </form>
    {policies.map(p => {
      const future = Date.parse(p.effective_at) > Date.now()
      const status = p.reviewer ? (future ? affiliateText(zh, 'scheduled') : affiliateText(zh, 'reviewed'))
        : future ? affiliateText(zh, 'pendingReview') : affiliateText(zh, 'expired')
      return <article key={p.id} className="mt-5 space-y-2 border-t border-white/15 pt-4 text-sm text-gray-300 [overflow-wrap:anywhere]">
        <h3 className="font-semibold text-white">{p.partner_id ? partners.find(row => row.id === p.partner_id)?.code || p.partner_id : global} · <span>{status}</span></h3>
        <p>{p.reason} · {p.id}</p>
        <p>{affiliateText(zh, 'effective')} {p.effective_at}</p>
        <p>{fields.map(([key, label]) => label + ' ' + p[key]).join(' · ')}</p>
        <p>{p.payout_enabled ? affiliateText(zh, 'simulatedSubmissionsOn') : affiliateText(zh, 'simulatedSubmissionsOff')}</p>
        <p>{affiliateText(zh, 'proposed')} {p.proposer} · {p.proposed_at}</p>
        {p.reviewer && <p>{affiliateText(zh, 'approved')} {p.reviewer} · {p.reviewed_at}</p>}
        {!p.reviewer && future && user && user.id !== p.proposer &&
          <Button type="button" onClick={() => submit('approve_policy', { id: p.id })}>{affiliateText(zh, 'approve')}</Button>}
      </article>
    })}
  </Panel>
}
