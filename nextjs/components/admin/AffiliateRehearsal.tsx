'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { requestAffiliateRehearsal } from '@/api/affiliate-operations'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/contexts/LanguageContext'
import type { TranslationKey } from '@/i18n'

type Mode = 'solo' | 'dual'
type Status = 'order' | 'mature' | 'draft' | 'approved' | 'unknown' | 'paid' | 'closed'
type Action = 'create' | 'mature' | 'draft' | 'approve' | 'pay' | 'pay_unknown' | 'reconcile' | 'refund' | 'append_order' | 'processing' | 'mismatch' | 'not_debited' | 'chargeback' | 'change_account'
interface Run {
  revision: number
  account_version: number
  registered_at: string | null
  clock_at: string
  paid_at: string
  mature_at: string
  lookup: 'processing' | 'mismatch' | 'not_debited' | 'reconcile' | null
  loss: 'refund' | 'chargeback' | null
  id: string
  mode: Mode
  status: Status
  partner_id: string
  customer_id: string
  order_id: string
  gross_minor: number
  net_minor: number
  commission_minor: number
  previous_run_id?: string | null
  offset_minor?: number
  can_append?: boolean
  reversal_minor: number
  batch_minor: number | null
  maker_id: string | null
  reviewer_id: string | null
  attempt_id: string | null
  receipt: { reference: string; amount_minor: number; currency: string } | null
}

const actions: Record<Status, Action[]> = {
  order: ['mature'],
  mature: ['draft'],
  draft: ['approve', 'change_account'],
  approved: ['pay', 'pay_unknown', 'change_account'],
  unknown: ['processing', 'mismatch', 'not_debited', 'reconcile'],
  closed: [],
  paid: [],
}

const money = (minor: number) => 'USD ' + (minor / 100).toFixed(2)

export default function AffiliateRehearsal({ userId }: { userId: string }) {
  const { t } = useLanguage()
  const [runs, setRuns] = useState<Run[]>([])
  const [terms, setTerms] = useState({ gross: '10000', fee: '1000', registered: new Date().toISOString().slice(0, 10), delay: '0' })
  const [mode, setMode] = useState<Mode>('solo')
  const [access, setAccess] = useState(false)
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState<TranslationKey | null>(null)
  const mounted = useRef(false)
  const pending = useRef(false)
  const requestIds = useRef(new Map<string, string>())

  const request = useCallback(<T,>(body: Record<string, unknown>) =>
    requestAffiliateRehearsal<T>(userId, body, () => mounted.current), [userId])

  const load = useCallback(async () => {
    const response = await request<Run[]>({ action: 'list' })
    if (!mounted.current) return
    if (response?.data) {
      setRuns(response.data.data)
      setAccess(true)
      return
    }
    setRuns([])
    setAccess(false)
    setMessage(response?.error?.status === 403 ? 'rehearsal.denied' : 'rehearsal.unconfirmed')
  }, [request])

  useEffect(() => {
    mounted.current = true
    void load().finally(() => { if (mounted.current) setBusy(false) })
    return () => { mounted.current = false }
  }, [load])

  async function act(action: Action, run?: Run) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage(null)
    const payload = {
      ...(run ? { id: run.id, revision: run.revision } : { mode }),
      ...(!run || action === 'append_order' ? terms : {}),
    }
    const intent = ['rehearsal', userId, action, JSON.stringify(payload)].join(':')
    let requestId = requestIds.current.get(intent) ?? crypto.randomUUID()
    try {
      requestId = sessionStorage.getItem(intent) ?? requestId
      sessionStorage.setItem(intent, requestId)
    } catch { /* Keep the pending ID in memory when storage is unavailable. */ }
    requestIds.current.set(intent, requestId)

    try {
      const result = await request<Run>({ action, requestId, payload })
      if (!mounted.current) return
      const status = result?.error?.status
      if (result?.data || (status && status < 500)) {
        requestIds.current.delete(intent)
        try { sessionStorage.removeItem(intent) } catch { /* Storage can be disabled. */ }
      }
      if (!result?.data) setMessage(result?.error?.code === 'INDEPENDENT_REVIEW_REQUIRED'
        ? 'rehearsal.independent' : status === 409 ? 'rehearsal.conflict' : 'rehearsal.unconfirmed')
      await load()
    } finally {
      pending.current = false
      if (mounted.current) setBusy(false)
    }
  }

  return <section aria-labelledby="rehearsal-title" className="space-y-5 rounded-2xl border border-amber-300/25 bg-slate-950 p-4 text-slate-100 sm:p-6">
    <div className="border-b border-amber-300/20 pb-4">
      <h2 id="rehearsal-title" className="text-2xl font-semibold text-amber-100">{t('rehearsal.title')}</h2>
      <p className="mt-2 text-sm text-slate-300">{t('rehearsal.intro')}</p>
    </div>
    {message && <p role="status" className="text-sm text-amber-200">{t(message)}</p>}
    <div className="flex flex-wrap items-end gap-3">
      {access && <>
        <label className="grid gap-1 text-sm">{t('rehearsal.mode')}
          <select value={mode} disabled={busy} onChange={event => setMode(event.target.value as Mode)} className="min-h-11 rounded-md border border-slate-500 bg-slate-900 px-3">
            <option value="solo">{t('rehearsal.solo')}</option>
            <option value="dual">{t('rehearsal.dual')}</option>
          </select>
        </label>
        {(['gross', 'fee', 'registered', 'delay'] as const).map(field =>
          <label key={field} className="grid gap-1 text-sm">{t(`rehearsal.${field}`)}
            <input name={field} className="min-h-11 rounded-md border border-slate-500 bg-slate-900 px-3"
              type={field === 'registered' ? 'date' : 'number'} min={field === 'registered' ? undefined : 0}
              disabled={busy} value={terms[field]} onChange={event => setTerms({ ...terms, [field]: event.target.value })} />
          </label>)}
        <Button className="h-auto min-h-11 whitespace-normal" disabled={busy} onClick={() => void act('create')}>{t('rehearsal.create')}</Button>
      </>}
      <Button variant="outline" disabled={busy} onClick={() => { setBusy(true); setMessage(null); void load().finally(() => setBusy(false)) }}>
        {t('rehearsal.refresh')}
      </Button>
    </div>
    <div aria-busy={busy} className="grid gap-4">
      {runs.map(run => {
        const offset = run.offset_minor ?? 0
        const available = run.commission_minor - run.reversal_minor - offset
        const settledByOffset = run.status === 'mature' && available === 0
        const runActions = actions[run.status].filter(action => action !== 'draft' || available > 0)
        if (run.status !== 'closed' && run.commission_minor && run.loss !== 'chargeback' &&
          (run.status !== 'paid' || available === run.batch_minor || run.can_append) &&
          (run.status !== 'mature' || available >= 0 || run.can_append)) {
          if (!run.loss && !run.reversal_minor) runActions.push('refund')
          runActions.push('chargeback')
        }
        if (run.can_append) runActions.push('append_order')
        return <article key={run.id} className="min-w-0 break-words space-y-3 rounded-lg border border-slate-700 p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="break-all font-mono text-sm">{run.id}</h3>
            <p className="text-amber-200">{t(`rehearsal.${run.mode}`)} · {t(settledByOffset ? 'rehearsal.state_zero' : `rehearsal.state_${run.status}`)}</p>
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt>{t('rehearsal.partner')}</dt><dd className="break-all font-mono text-slate-300">{run.partner_id}</dd></div>
            <div><dt>{t('rehearsal.customer')}</dt><dd className="break-all font-mono text-slate-300">{run.customer_id}</dd></div>
            <div><dt>{t('rehearsal.order')}</dt><dd className="break-all font-mono text-slate-300">{run.order_id}</dd></div>
            <div><dt>{t('rehearsal.amounts')}</dt><dd className="font-mono text-slate-300">{money(run.gross_minor)} / {money(run.net_minor)} / {money(run.commission_minor)}</dd></div>
            {run.registered_at && <div><dt>{t('rehearsal.timeline')}</dt><dd>{[run.registered_at, run.paid_at, run.mature_at, run.clock_at].join(' / ')}</dd></div>}
            <div><dt>{t('rehearsal.account')}</dt><dd>{run.account_version}</dd></div>
            {run.lookup && <div><dt>{t('rehearsal.lookup')}</dt><dd>{t(`rehearsal.${run.lookup}`)}</dd></div>}
            {run.previous_run_id && <div><dt>{t('rehearsal.previous_run')}</dt><dd className="break-all font-mono text-slate-300">{run.previous_run_id}</dd></div>}
            {offset > 0 && <div><dt>{t('rehearsal.offset')}</dt><dd>−{money(offset)}</dd></div>}
            {offset > 0 && run.batch_minor === null && <div><dt>{t('rehearsal.next_amount')}</dt><dd>{money(available)}</dd></div>}
            {run.batch_minor !== null && <div><dt>{t('rehearsal.batch')}</dt><dd>{money(run.batch_minor)}</dd></div>}
            {run.reversal_minor > 0 && <div><dt>{t('rehearsal.reversal')}</dt><dd>−{money(run.reversal_minor)}</dd></div>}
            {run.maker_id && <div><dt>{t('rehearsal.maker')}</dt><dd className="break-all font-mono text-slate-300">{run.maker_id}</dd></div>}
            {run.reviewer_id && <div><dt>{t('rehearsal.reviewer')}</dt><dd className="break-all font-mono text-slate-300">{run.reviewer_id}</dd></div>}
            {run.attempt_id && <div><dt>{t(run.receipt ? 'rehearsal.receipt' : 'rehearsal.reference')}</dt><dd className="break-all font-mono text-slate-300">{run.attempt_id}{run.receipt && ` · ${money(run.receipt.amount_minor)}`}</dd></div>}
          </dl>
          <div className="flex flex-wrap gap-2">
            {runActions.map(action =>
              <Button className="h-auto min-h-11 whitespace-normal" key={action} variant="secondary" disabled={busy || (action === 'approve' && run.mode === 'dual' && run.maker_id === userId)}
                onClick={() => void act(action, run)}>{t(`rehearsal.${action}`)}</Button>)}
          </div>
          {run.status === 'draft' && run.mode === 'dual' && run.maker_id === userId &&
            <p className="text-sm text-slate-300">{t('rehearsal.independent')}</p>}
        </article>
      })}
    </div>
  </section>
}
