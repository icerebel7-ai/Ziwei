'use client'

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLanguage } from '@/contexts/LanguageContext'
import { affiliateOperations } from '@/api/affiliate-operations'
import {
  affiliateFieldMessageKey,
  affiliateOperationMessageKey,
  type VerifyNetField,
} from '@/lib/affiliate-operations'
import type { AffiliateCommission } from '@/types/affiliate'
import { Field, money, Panel, selectClass } from '@/components/partner/AffiliateViews'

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
  onScopeLost: (message: string) => void
  refresh: () => Promise<void>
}) {
  const { t, language } = useLanguage()
  const [selection, setSelection] = useState<Pick<AffiliateCommission, 'payment_id' | 'review_version'>>()
  const commission = commissions.find(row => row.payment_id === selection?.payment_id && row.review_version === selection?.review_version)
  const [tax, setTax] = useState('')
  const [paymentFee, setPaymentFee] = useState('')
  const [fxFee, setFxFee] = useState('')
  const [evidence, setEvidence] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [canStartNew, setCanStartNew] = useState(false)
  const [pendingReference, setPendingReference] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<VerifyNetField, string>>>({})
  const correction = commission?.net_minor != null
  const locked = correction && (commission.state !== 'verified' || !commission.review_version || commission.reversed_minor > 0)
  const selectOrder = (row?: AffiliateCommission) => {
    setSelection(row && { payment_id: row.payment_id, review_version: row.review_version })
    setTax('')
    setPaymentFee('')
    setFxFee('')
    setEvidence('')
    setCanStartNew(false)
    setFieldErrors({})
    setError('')
    setNotice('')
  }

  const clearFieldError = (field: VerifyNetField) => {
    setFieldErrors(current => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  const submit = async (newIntent: boolean) => {
    if (busy || disabled || locked) return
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
        correction,
        expectedVersion: commission?.review_version,
        expectedState: commission?.state,
      }, { refresh, newIntent })
      if (result.discarded) return
      setCanStartNew(result.category === 'applied' || result.category === 'replayed' || result.category === 'invalid' || result.category === 'conflict')
      setPendingReference(result.code === 'AWAITING_RECEIPT' ? result.requestId : '')
      if (result.category === 'conflict' && result.code === 'VERSION_CHANGED') selectOrder()
      setFieldErrors(result.fieldErrors || {})
      const message = t(affiliateOperationMessageKey(result))
        + (result.refreshFailed ? ' ' + t('affiliateOperations.refreshFailed') : '')
      if (result.category === 'applied' || result.category === 'replayed') {
        if (result.refreshFailed) setError(message)
        else { selectOrder(); setNotice(message) }
      } else {
        if (result.category === 'forbidden' || result.category === 'unauthenticated') onScopeLost(message)
        else setError(message)
      }
    } finally {
      setBusy(false)
      onBusyChange(false)
    }
  }

  const orderError = fieldErrors.paymentId || fieldErrors.currency || fieldErrors.grossMinor
  const amountFields = [
    { label: t('affiliateOperations.taxMinor'), prior: commission?.tax_minor, value: tax, setValue: setTax, field: 'taxMinor' as const },
    { label: t('affiliateOperations.paymentFeeMinor'), prior: commission?.payment_fee_minor, value: paymentFee, setValue: setPaymentFee, field: 'paymentFeeMinor' as const },
    { label: t('affiliateOperations.fxFeeMinor'), prior: commission?.fx_fee_minor, value: fxFee, setValue: setFxFee, field: 'fxFeeMinor' as const },
  ]

  return <Panel title={t('affiliateOperations.title')}>
    <p className="mb-4 text-sm text-gray-400">{t('affiliateOperations.help')}</p>
    <form className="grid gap-4 md:grid-cols-2" onSubmit={(event: FormEvent) => { event.preventDefault(); void submit(false) }}>
      <Field label={t('affiliateOperations.testOrder')} hint={orderError ? t(affiliateFieldMessageKey(orderError)) : undefined}>
        <select
          required
          aria-invalid={Boolean(orderError)}
          className={selectClass}
          disabled={busy || disabled}
          value={commission?.payment_id || ''}
          onChange={event => selectOrder(commissions.find(row => row.payment_id === event.target.value))}
        >
          <option value="">{t('affiliateOperations.selectOrder')}</option>
          {commissions.filter(row => (row.environment === 'test' || row.environment === 'test_mode') && row.currency === 'USD' && row.gross_minor !== null).map(row => <option key={row.id} value={row.payment_id}>{row.payment_id} · {row.currency}</option>)}
        </select>
      </Field>
      {commission && <div className="min-w-0 break-words text-sm text-gray-300">
        {t('rehearsal.amounts')}
        <p>{[commission.gross_minor, commission.net_minor, commission.commission_minor].map(value => money(value, commission.currency, language)).join(' / ')}</p>
        {correction && <>
          {amountFields.map(item => <p key={item.field}>{item.label} · {item.prior ?? '—'}</p>)}
          <p>{t('affiliateOperations.evidenceLabel')} · {commission.evidence}</p>
          <p>{language === 'zh' ? '仅可更正未入批、无冻结或退损的订单。请填写完整费用及更正凭据。' : 'Correct only unbatched orders without holds or losses. Enter all fees and supporting evidence.'}</p>
        </>}
      </div>}
      {amountFields.map(item => {
        const fieldError = fieldErrors[item.field]
        return <Field key={item.field} label={item.label} hint={fieldError ? t(affiliateFieldMessageKey(fieldError)) : undefined}>
          <Input
            required
            aria-invalid={Boolean(fieldError)}
            type="number"
            min="0"
            max={Number.MAX_SAFE_INTEGER}
            step="1"
            value={item.value}
            onChange={event => { item.setValue(event.target.value); clearFieldError(item.field) }}
          />
        </Field>
      })}
      <Field label={t('affiliateOperations.evidenceLabel')} hint={fieldErrors.evidence ? t(affiliateFieldMessageKey(fieldErrors.evidence)) : undefined}>
        <Input
          required
          aria-invalid={Boolean(fieldErrors.evidence)}
          minLength={3}
          maxLength={1000}
          value={evidence}
          onChange={event => { setEvidence(event.target.value); clearFieldError('evidence') }}
        />
      </Field>
      <div className="flex items-end"><Button type="submit" disabled={disabled || busy || locked}>{busy ? t('affiliateOperations.verifying') : correction ? (language === 'zh' ? '更正净额' : 'Correct net amount') : t('affiliateOperations.submit')}</Button></div>
    </form>
    {canStartNew && <Button type="button" variant="ghost" disabled={disabled || busy || locked} onClick={() => void submit(true)}>{t('affiliateOperations.newIntent')}</Button>}
    {pendingReference && <p className="mt-3 break-all text-sm text-gray-300">{pendingReference}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
    {notice && <p role="status" className="mt-3 text-sm text-emerald-300">{notice}</p>}
  </Panel>
}
