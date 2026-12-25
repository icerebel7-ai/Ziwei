'use client'

import { useState } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Panel, selectClass } from '@/components/partner/AffiliateViews'
import { affiliateOperations } from '@/api/affiliate-operations'
import { affiliateOperationMessageKey, type PilotScenario } from '@/lib/affiliate-operations'
import type { AffiliatePartner } from '@/types/affiliate'

export default function AffiliatePilotScenario({ partners, onChange, onScopeLost }: { partners: AffiliatePartner[]; onChange: () => Promise<void>; onScopeLost: (message: string) => void }) {
  const { t } = useLanguage()
  const [partner, setPartner] = useState('')
  const [scenario, setScenario] = useState<PilotScenario | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [newIntent, setNewIntent] = useState(false)
  async function run(kind: 'create' | 'succeeded' | 'refund' | 'dispute' | 'mature') {
    if (busy || (kind !== 'create' && !scenario)) return
    setBusy(true); setMessage('')
    try {
      if (kind === 'create') {
        setNewIntent(false)
        const result = await affiliateOperations.createPilotScenario(partner, { refresh: onChange, newIntent })
        if (result.discarded) return
        if (result.category === 'unauthenticated' || result.category === 'forbidden') {
          onScopeLost(t(affiliateOperationMessageKey(result)))
          return
        }
        setScenario(result.data ?? null)
        setMessage(t(affiliateOperationMessageKey(result)) + (result.refreshFailed ? ' ' + t('affiliateOperations.refreshFailed') : ''))
      } else if (scenario) {
        const result = kind === 'mature'
          ? await affiliateOperations.maturePilotScenario(scenario.payment_id, { refresh: onChange })
          : await affiliateOperations.sendPilotEvent({
            paymentId: scenario.payment_id,
            kind,
            amountMinor: kind === 'succeeded' ? 10000 : 5000,
            occurredAt: scenario.occurred_at,
            ...(kind === 'refund' ? { eventType: 'refund.succeeded', resourceId: 'pilot_sim_refund_' + scenario.payment_id } : kind === 'dispute' ? { eventType: 'dispute.opened', resourceId: 'pilot_sim_dispute_' + scenario.payment_id } : {}),
          }, { refresh: onChange })
        if (result.discarded) return
        if (result.category === 'unauthenticated' || result.category === 'forbidden') {
          setScenario(null)
          onScopeLost(t(affiliateOperationMessageKey(result)))
          return
        }
        setMessage(t(affiliateOperationMessageKey(result)) + (result.refreshFailed ? ' ' + t('affiliateOperations.refreshFailed') : ''))
      }
    } finally { setBusy(false) }
  }
  return <Panel title={t('affiliateOperations.pilotTitle')}>
    <p className="mb-4 text-sm leading-relaxed text-gray-300">{t('affiliateOperations.pilotInstructions')}</p>
    <select aria-label={t('affiliateOperations.pilotPartner')} className={selectClass + ' mb-3 max-w-full'} value={partner} disabled={busy || !!scenario} onChange={e => setPartner(e.target.value)}>
      <option value="">{t('affiliateOperations.pilotChoosePartner')}</option>
      {partners.filter(p => p.status === 'active').map(p => <option key={p.id} value={p.id}>{p.email || p.code}</option>)}
    </select>
    <div className="flex flex-wrap gap-2">
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" disabled={busy || !partner || !!scenario} onClick={() => void run('create')}>{t('affiliateOperations.pilotCreate')}</Button>
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" disabled={busy || !scenario} onClick={() => void run('succeeded')}>{t('affiliateOperations.pilotSuccess')}</Button>
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" disabled={busy || !scenario} onClick={() => void run('mature')}>{t('affiliateOperations.pilotMature')}</Button>
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" disabled={busy || !scenario} onClick={() => void run('refund')}>{t('affiliateOperations.pilotRefund')}</Button>
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" disabled={busy || !scenario} onClick={() => void run('dispute')}>{t('affiliateOperations.pilotDispute')}</Button>
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" variant="outline" disabled={busy || !scenario} onClick={() => { setScenario(null); setNewIntent(true); setMessage('') }}>{t('affiliateOperations.pilotRestart')}</Button>
    </div>
    {scenario && <p className="mt-3 break-all text-sm text-gray-300">{t('affiliateOperations.pilotPaymentId')}{scenario.payment_id}</p>}
    {message && <p role="status" className="mt-3 break-words text-sm text-gray-300">{message}</p>}
  </Panel>
}
