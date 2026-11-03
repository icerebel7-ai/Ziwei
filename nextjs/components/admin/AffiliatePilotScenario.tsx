'use client'

import { useRef, useState } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Panel, selectClass } from '@/components/partner/AffiliateViews'
import * as api from '@/api/affiliate'
import type { AffiliatePartner } from '@/types/affiliate'

export default function AffiliatePilotScenario({ partners, onChange }: { partners: AffiliatePartner[]; onChange: () => Promise<void> }) {
  const { language } = useLanguage()
  const zh = language === 'zh'
  const [partner, setPartner] = useState('')
  const [scenario, setScenario] = useState<api.PilotScenario | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const request = useRef<{ partner: string; id: string } | null>(null)
  const events = useRef<Record<string, Record<string, unknown>>>({})
  async function run(kind: 'create' | 'succeeded' | 'refund' | 'mature') {
    if (busy) return
    setBusy(true); setMessage('')
    try {
      if (kind === 'create') {
        if (!request.current || request.current.partner !== partner) request.current = { partner, id: crypto.randomUUID() }
        const result = await api.createPilotScenario(partner, request.current.id)
        if (result.error || !result.data) throw new Error(result.error?.message || 'Unavailable')
        setScenario(result.data)
      } else if (scenario) {
        if (kind === 'mature') {
          const result = await api.maturePilotScenario(scenario.payment_id)
          if (result.error) throw new Error(result.error.message)
        } else {
          events.current[kind] ||= { request_id: crypto.randomUUID(), event_action: kind, payment_id: scenario.payment_id,
            amount_minor: kind === 'succeeded' ? 10000 : 5000,
            occurred_at: kind === 'succeeded' ? scenario.occurred_at : new Date().toISOString(),
            ...(kind === 'refund' ? { event_type: 'refund.succeeded', provider_event_id: 'pilot_sim_refund_' + scenario.payment_id } : {}) }
          const result = await api.sendPilotEvent(events.current[kind])
          if (result.error) throw new Error(result.error.message)
        }
      }
      await onChange()
      setMessage(zh ? '模拟操作已完成。重复点击会复用同一请求。' : 'Simulation applied. Repeated clicks reuse the same request.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unavailable') }
    finally { setBusy(false) }
  }
  return <Panel title={zh ? '指定账号灰度演练' : 'Account pilot rehearsal'}>
    <p className="mb-4 text-sm leading-relaxed text-gray-300">{zh ? '独立虚构客户 · USD 100 模拟订单 · 不发积分、不收款、不转账。先模拟成功，在净额面板核实费用，再模拟到期并创建批次。退款按钮模拟 USD 50 退款。' : 'Fictional customer · USD 100 order · No credits, charge or transfer. Simulate success, verify net fees, simulate maturity, then create a batch. Refund simulates USD 50.'}</p>
    <select aria-label={zh ? '演练达人' : 'Pilot partner'} className={selectClass + ' mb-3 max-w-full'} value={partner} disabled={busy || !!scenario} onChange={e => setPartner(e.target.value)}>
      <option value="">{zh ? '选择已开通达人' : 'Select an active partner'}</option>
      {partners.filter(p => p.status === 'active').map(p => <option key={p.id} value={p.id}>{p.email || p.code}</option>)}
    </select>
    <div className="flex flex-wrap gap-2">
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" disabled={busy || !partner || !!scenario} onClick={() => void run('create')}>{zh ? '创建虚构订单' : 'Create fictional order'}</Button>
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" disabled={busy || !scenario} onClick={() => void run('succeeded')}>{zh ? '签名模拟成功' : 'Signed success'}</Button>
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" disabled={busy || !scenario} onClick={() => void run('mature')}>{zh ? '模拟到期（须先核实净额）' : 'Simulate maturity (verify net first)'}</Button>
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" disabled={busy || !scenario} onClick={() => void run('refund')}>{zh ? '签名模拟退款 $50' : 'Signed $50 refund'}</Button>
      <Button className="min-h-11 h-auto max-w-full whitespace-normal" variant="outline" disabled={busy || !scenario} onClick={() => { setScenario(null); request.current = null; events.current = {}; setMessage('') }}>{zh ? '开始另一笔演练' : 'Start another rehearsal'}</Button>
    </div>
    {scenario && <p className="mt-3 break-all text-sm text-gray-300">{zh ? '模拟订单 ID（用于核实净额）：' : 'Payment ID (for net verification): '}{scenario.payment_id}</p>}
    {message && <p role="status" className="mt-3 break-words text-sm text-gray-300">{message}</p>}
  </Panel>
}
