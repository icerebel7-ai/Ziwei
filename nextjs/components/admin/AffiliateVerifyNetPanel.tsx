'use client'

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLanguage } from '@/contexts/LanguageContext'
import { affiliateOperations } from '@/api/affiliate-operations'
import {
  affiliateFieldMessage,
  affiliateOperationMessage,
  type VerifyNetField,
} from '@/lib/affiliate-operations'
import type { AffiliateCommission } from '@/types/affiliate'
import { Field, Panel, selectClass } from '@/components/partner/AffiliateViews'

export default function AffiliateVerifyNetPanel({
  commissions,
  disabled,
  onBusyChange,
  onScopeLost,
  refresh,
}: {
  commissions: AffiliateCommission[]
  disabled: boolean
  onBusyChange: (busy: boolean) => void
  onScopeLost: () => void
  refresh: () => Promise<void>
}) {
  const { language } = useLanguage()
  const zh = language === 'zh'
  const [payment, setPayment] = useState('')
  const [tax, setTax] = useState('')
  const [paymentFee, setPaymentFee] = useState('')
  const [fxFee, setFxFee] = useState('')
  const [evidence, setEvidence] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<VerifyNetField, string>>>({})
  const commission = commissions.find(row => row.payment_id === payment)

  const clearFieldError = (field: VerifyNetField) => {
    setFieldErrors(current => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || disabled) return
    setBusy(true)
    onBusyChange(true)
    setError('')
    setNotice('')
    setFieldErrors({})
    try {
      const result = await affiliateOperations.verifyNet({
        paymentId: commission?.payment_id || '',
        currency: commission?.currency || '',
        grossMinor: commission?.gross_minor ?? '',
        taxMinor: tax,
        paymentFeeMinor: paymentFee,
        fxFeeMinor: fxFee,
        evidence,
      }, { refresh })
      setFieldErrors(result.fieldErrors || {})
      const message = affiliateOperationMessage(result, language)
      if (result.category === 'applied' || result.category === 'replayed') {
        if (result.refreshFailed) setError(message)
        else setNotice(message)
      } else {
        if (result.category === 'forbidden' || result.category === 'unauthenticated') onScopeLost()
        setError(message)
      }
    } finally {
      setBusy(false)
      onBusyChange(false)
    }
  }

  const orderError = fieldErrors.paymentId || fieldErrors.currency || fieldErrors.grossMinor

  return <Panel title={zh ? '核验测试订单净额' : 'Verify a test order net amount'}>
    <p className="mb-4 text-sm text-gray-400">{zh ? '首期仅支持 USD 模拟核验，其他币种保持冻结。输入美分，例如 100 表示 $1.00。须有可追溯费用凭据；未知费用不能填零。' : 'Only USD test verification is supported; other currencies remain held. Enter cents: 100 means $1.00. Use traceable evidence. Do not enter zero for unknown fees.'}</p>
    <form className="grid gap-4 md:grid-cols-2" onSubmit={event => void submit(event)}>
      <Field label={zh ? '测试订单' : 'Test order'} hint={orderError ? affiliateFieldMessage(orderError, language) : undefined}>
        <select
          required
          aria-invalid={Boolean(orderError)}
          className={selectClass}
          value={payment}
          onChange={event => { setPayment(event.target.value); clearFieldError('paymentId'); clearFieldError('currency'); clearFieldError('grossMinor') }}
        >
          <option value="">{zh ? '请选择' : 'Select an order'}</option>
          {commissions.filter(row => (row.environment === 'test' || row.environment === 'test_mode') && row.currency === 'USD' && row.gross_minor !== null).map(row => <option key={row.id} value={row.payment_id}>{row.payment_id} · {row.currency}</option>)}
        </select>
      </Field>
      {[
        [zh ? '税费（最小单位）' : 'Tax (minor units)', tax, setTax, 'taxMinor'],
        [zh ? '支付手续费（最小单位）' : 'Payment fee (minor units)', paymentFee, setPaymentFee, 'paymentFeeMinor'],
        [zh ? '换汇费用（最小单位）' : 'FX fee (minor units)', fxFee, setFxFee, 'fxFeeMinor'],
      ].map(([label, value, setter, field]) => {
        const key = field as VerifyNetField
        const fieldError = fieldErrors[key]
        return <Field key={String(label)} label={String(label)} hint={fieldError ? affiliateFieldMessage(fieldError, language) : undefined}>
          <Input
            required
            aria-invalid={Boolean(fieldError)}
            type="number"
            min="0"
            max={Number.MAX_SAFE_INTEGER}
            step="1"
            value={String(value)}
            onChange={event => { (setter as (value: string) => void)(event.target.value); clearFieldError(key) }}
          />
        </Field>
      })}
      <Field label={zh ? '核对凭据编号 / 说明' : 'Evidence reference / notes'} hint={fieldErrors.evidence ? affiliateFieldMessage(fieldErrors.evidence, language) : undefined}>
        <Input
          required
          aria-invalid={Boolean(fieldErrors.evidence)}
          minLength={3}
          maxLength={1000}
          value={evidence}
          onChange={event => { setEvidence(event.target.value); clearFieldError('evidence') }}
        />
      </Field>
      <div className="flex items-end"><Button type="submit" disabled={disabled || busy}>{busy ? (zh ? '核验中…' : 'Verifying…') : (zh ? '核验测试净额' : 'Verify test net amount')}</Button></div>
    </form>
    {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
    {notice && <p role="status" className="mt-3 text-sm text-emerald-300">{notice}</p>}
  </Panel>
}
