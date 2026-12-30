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
  const global = zh ? '全局默认' : 'Global default'
  const fields = [
    ['rate_bps', zh ? '净额费率（基点）' : 'Net rate (bps)', 0, 10000, 4000],
    ['window_hours', zh ? '注册窗口（小时）' : 'Registration window (hours)', 1, 87600, 720],
    ['freeze_hours', zh ? '付款后冻结（小时）' : 'Freeze after payment (hours)', 1, 87600, 720],
    ['cycle_days', zh ? '制单间隔（天）' : 'Batch interval (days)', 1, 366, 30],
    ['minimum_minor', zh ? '门槛（美分）' : 'Minimum (US cents)', 0, 2147483647, 2000],
    ['limit_minor', zh ? '单批限额（美分）' : 'Batch limit (US cents)', 1, 2147483647, undefined],
  ] as const
  return <Panel title={zh ? '测试规则与复核' : 'Test policies and review'}>
    <p className="mb-4 text-sm text-gray-300">{zh
      ? '仅模拟。另一位管理员须在生效前复核。达人专属规则优先，按渠道付款成功时间计首购和复购。4000 基点为 40%，金额仅作示例。'
      : 'Simulation only. Another admin must approve before activation. Partner overrides take priority. First and repeat purchases use provider payment time. 4000 bps is 40%. Amounts are examples.'}</p>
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
      <Field label={zh ? '规则对象' : 'Applies to'}><select name="partner_id" className={selectClass}>
        <option value="">{global}</option>
        {partners.map(p => <option key={p.id} value={p.id}>{p.code}</option>)}
      </select></Field>
      <Field label={zh ? '生效时间（本地）' : 'Effective time (local)'}><Input name="effective_at" type="datetime-local" required /></Field>
      {fields.map(([key, label, min, max, value]) => <Field key={key} label={label}>
        <Input name={key} type="number" required min={min} max={max} step={1} defaultValue={value} />
      </Field>)}
      <Field label={zh ? '变更原因' : 'Reason for change'}><Input name="reason" required minLength={3} maxLength={500} /></Field>
      <label className="text-sm"><input name="payout_enabled" type="checkbox" /> {zh ? '允许模拟送款' : 'Allow simulated submissions'}</label>
      <Button type="submit">{zh ? '提交复核' : 'Submit for review'}</Button>
    </form>
    {policies.map(p => {
      const future = Date.parse(p.effective_at) > Date.now()
      const status = p.reviewer ? (future ? (zh ? '已排期' : 'Scheduled') : (zh ? '已复核' : 'Reviewed'))
        : future ? (zh ? '待复核' : 'Pending review') : (zh ? '已过期' : 'Expired')
      return <article key={p.id} className="mt-5 space-y-2 border-t border-white/15 pt-4 text-sm text-gray-300 [overflow-wrap:anywhere]">
        <h3 className="font-semibold text-white">{p.partner_id ? partners.find(row => row.id === p.partner_id)?.code || p.partner_id : global} · <span>{status}</span></h3>
        <p>{p.reason} · {p.id}</p>
        <p>{zh ? '生效' : 'Effective'} {p.effective_at}</p>
        <p>{fields.map(([key, label]) => label + ' ' + p[key]).join(' · ')}</p>
        <p>{p.payout_enabled ? (zh ? '允许模拟送款' : 'Simulated submissions on') : (zh ? '暂停模拟送款' : 'Simulated submissions off')}</p>
        <p>{zh ? '提交' : 'Proposed'} {p.proposer} · {p.proposed_at}</p>
        {p.reviewer && <p>{zh ? '复核' : 'Approved'} {p.reviewer} · {p.reviewed_at}</p>}
        {!p.reviewer && future && user && user.id !== p.proposer &&
          <Button type="button" onClick={() => submit('approve_policy', { id: p.id })}>{zh ? '复核通过' : 'Approve'}</Button>}
      </article>
    })}
  </Panel>
}
