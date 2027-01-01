'use client'

import { affiliateText } from '@/i18n'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Copy, RefreshCw, ShieldX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { affiliateOperations } from '@/api/affiliate-operations'
import { affiliateEnabled as featureEnabled, getAffiliateMe, getPartnerOverview } from '@/api/affiliate'
import type { AffiliateOverview } from '@/types/affiliate'
import { useAffiliateAccess } from '@/hooks/useAffiliateAccess'
import { FinanceLists, Panel, SimulationNotice, statusLabel } from '@/components/partner/AffiliateViews'

type View = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'unavailable' } | { kind: 'ready'; userId: string; partner: NonNullable<AffiliateOverview['membership']>; data: AffiliateOverview }

export default function PartnerPage() {
  const { user } = useAuth()
  return <PartnerStatement key={user?.id} />
}

function PartnerStatement() {
  const linkField = useRef<HTMLInputElement>(null)
  const { user, loading: authLoading, isAdmin } = useAuth()
  const { enabled: affiliateEnabled, checking: pilotChecking } = useAffiliateAccess()
  const { language, t } = useLanguage()
  const router = useRouter()
  const zh = language === 'zh'
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState('')
  const request = useRef(0)

  const load = useCallback(async () => {
    if (!user) return
    const userId = user.id
    const id = ++request.current
    setView({ kind: 'loading' }); setCopied('')
    const me = await getAffiliateMe()
    if (id !== request.current) return
    if (me.error) return setView({ kind: 'error', message: me.error.message })
    if (!me.data?.partner) return setView({ kind: 'unavailable' })
    const overview = await getPartnerOverview()
    if (id !== request.current) return
    if (overview.error || !overview.data) return setView({ kind: 'error', message: overview.error?.message || affiliateText(language === 'zh', 'partnerDataCouldNotBeLoaded') })
    const partner = overview.data.membership
    if (!partner || partner.id !== me.data.partner.id) return setView({ kind: 'unavailable' })
    affiliateOperations.restoreAccess()
    const url = new URL('/', window.location.origin)
    url.searchParams.set('partner', partner.code ?? '')
    setLink(url.toString())
    setView({ kind: 'ready', userId, partner, data: overview.data })
  }, [language, user?.id])

  useEffect(() => {
    if (!featureEnabled || authLoading) return
    if (!user) { router.replace('/auth?mode=login&redirect=%2Fpartner'); return }
    if (!affiliateEnabled) return
    void load()
    return () => { request.current++ }
  }, [authLoading, user?.id, load, router, affiliateEnabled])

  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(affiliateText(zh, 'copied')) }
    catch { if (value === link) linkField.current?.select(); setCopied(affiliateText(zh, 'manualCopyHint')) }
  }
  const policy = view.kind === 'ready' ? view.data.current_policy : null
  const latestRule = view.kind === 'ready' ? [...view.data.rules].sort((a, b) => b.effective_at.localeCompare(a.effective_at)) : []
  const rule = view.kind === 'ready' ? latestRule.find(row => row.partner_id === view.partner.id) || latestRule.find(row => row.partner_id === null) : undefined

  return <div className="min-h-screen bg-gradient-to-br from-gray-950 via-purple-950/30 to-gray-950 px-4 py-8"><div className="mx-auto max-w-6xl space-y-5"><header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold text-white">{affiliateText(zh, 'partnerCenter')}</h1><p className="mt-1 text-sm text-gray-400">{affiliateText(zh, 'yourLinksPartnershipRulesAndCommission')}</p></div><div className="flex flex-wrap gap-2">{isAdmin && affiliateEnabled && <Button variant="secondary" asChild><Link href="/admin?tab=affiliates">{affiliateText(zh, 'adminWorkspace')}</Link></Button>}<Button variant="secondary" asChild><Link href="/">{affiliateText(zh, 'backToWebsite')}</Link></Button>{affiliateEnabled && user && <Button variant="ghost" disabled={view.kind === 'loading'} onClick={() => void load()}><RefreshCw aria-hidden="true" className="mr-2 h-4 w-4" />{affiliateText(zh, 'refresh')}</Button>}</div></header>
    {pilotChecking ? <p role="status" className="py-10 text-center text-gray-400">{t('affiliateOperations.pilotChecking')}</p> : !affiliateEnabled ? <Panel title={affiliateText(zh, 'partnerCenterIsNotAvailableYet')}><p className="text-sm text-gray-400">{affiliateText(zh, 'pleaseWaitForYourPartnerAccess')}</p></Panel> : authLoading || !user || view.kind === 'loading' || (view.kind === 'ready' && view.userId !== user.id) ? <p role="status" className="py-10 text-center text-gray-400">{affiliateText(zh, 'checkingYourPartnerAccess')}</p> : view.kind === 'error' ? <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/10 p-6"><p className="text-sm text-rose-100">{view.message}</p><Button className="mt-4" onClick={() => void load()}>{affiliateText(zh, 'retry')}</Button></div> : view.kind === 'unavailable' ? <Panel title={affiliateText(zh, 'partnerAccessHasNotBeenEnabled')}><ShieldX aria-hidden="true" className="mb-3 h-8 w-8 text-purple-300" /><p className="text-sm leading-relaxed text-gray-400">{affiliateText(zh, 'thisAccountIsNotLinkedTo')}</p></Panel> : <>
      <SimulationNotice />
      <Panel title={affiliateText(zh, 'partnerStatus')}><p className="text-lg font-medium text-purple-200">{statusLabel(view.partner.status, language)}</p>{view.partner.status !== 'active' && <p className="mt-2 text-sm leading-relaxed text-gray-400">{affiliateText(zh, 'newPromotionActionsAreUnavailableHistorical')}</p>}</Panel>
      {view.partner.status === 'active' && (process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY === 'true' || view.partner.can_share !== true || !view.partner.code ? <Panel title={t('affiliateOperations.pilotPartnerAccess')}><p className="mb-3 text-sm leading-relaxed text-gray-300">{t('affiliateOperations.pilotPartnerInstructions')}</p></Panel> : <Panel title={affiliateText(zh, 'yourReferralLink')}><p className="mb-4 text-sm leading-relaxed text-gray-400">{affiliateText(zh, 'linkValidity')}</p><div className="flex min-w-0 flex-col gap-3 sm:flex-row"><input ref={linkField} onFocus={event => event.currentTarget.select()} aria-label={affiliateText(zh, 'yourReferralLink')} readOnly value={link} className="h-11 min-w-0 flex-1 rounded-lg border border-white/20 bg-white/5 px-3 text-sm text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400" /><Button variant="secondary" onClick={() => void copy(link)}><Copy aria-hidden="true" className="mr-2 h-4 w-4" />{affiliateText(zh, 'copyLink')}</Button></div><div className="mt-4 flex flex-wrap items-center gap-3 text-sm"><span className="text-gray-400">{affiliateText(zh, 'partnerCodeLabel')}</span><code className="break-all rounded bg-white/5 px-3 py-2 text-purple-200">{view.partner.code}</code><Button variant="ghost" className="min-h-11" onClick={() => void copy(view.partner.code!)}>{affiliateText(zh, 'copyCode')}</Button></div>{copied && <p role="status" className="mt-2 text-sm text-gray-300">{copied}</p>}</Panel>)}
      <Panel title={affiliateText(zh, 'currentTestCommissionRules')}>
        {policy ? <p className="text-sm leading-relaxed text-gray-300">{affiliateText(zh, 'registrationRates', policy.window_hours, policy.rate_bps / 100, policy.freeze_hours)}</p>
          : rule ? <p className="text-sm text-gray-300">{affiliateText(zh, 'legacyRates', rule.first_bps / 100, rule.mode === 'first_only' ? 0 : rule.repeat_bps / 100)}</p>
          : <p>{affiliateText(zh, 'commissionRulesHaveNotBeenSet')}</p>}
        <p className="mt-3 text-sm text-gray-400">{affiliateText(zh, 'theCutoffIsExclusiveHistoricalOrders')}</p>
      </Panel>
      <details className="rounded-xl border border-white/10 p-4 text-sm leading-relaxed text-gray-300">
        <summary className="cursor-pointer text-purple-200">{affiliateText(zh, 'faqWhenIsACommissionEligible')}</summary>
        <p className="mt-3">{affiliateText(zh, 'statementTimePolicy')}</p>
        <p className="mt-2">{affiliateText(zh, 'eachOrderStaysInItsOriginal')}</p>
      </details>
      <FinanceLists data={view.data} />
    </>}
  </div></div>
}
