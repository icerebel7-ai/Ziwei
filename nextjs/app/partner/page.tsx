'use client'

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
    if (overview.error || !overview.data) return setView({ kind: 'error', message: overview.error?.message || (language === 'zh' ? '达人数据加载失败。' : 'Partner data could not be loaded.') })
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
    try { await navigator.clipboard.writeText(value); setCopied(zh ? '已复制。' : 'Copied.') }
    catch { if (value === link) linkField.current?.select(); setCopied(zh ? '无法自动复制，请选中并复制下方文字。' : 'Automatic copy is unavailable. Select and copy the text below.') }
  }
  const policy = view.kind === 'ready' ? view.data.current_policy : null
  const latestRule = view.kind === 'ready' ? [...view.data.rules].sort((a, b) => b.effective_at.localeCompare(a.effective_at)) : []
  const rule = view.kind === 'ready' ? latestRule.find(row => row.partner_id === view.partner.id) || latestRule.find(row => row.partner_id === null) : undefined

  return <div className="min-h-screen bg-gradient-to-br from-gray-950 via-purple-950/30 to-gray-950 px-4 py-8"><div className="mx-auto max-w-6xl space-y-5"><header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold text-white">{zh ? '达人中心' : 'Partner Center'}</h1><p className="mt-1 text-sm text-gray-400">{zh ? '你的推广、合作规则与佣金记录。' : 'Your links, partnership rules and commission records.'}</p></div><div className="flex flex-wrap gap-2">{isAdmin && affiliateEnabled && <Button variant="secondary" asChild><Link href="/admin?tab=affiliates">{zh ? '切换到管理后台' : 'Admin workspace'}</Link></Button>}<Button variant="secondary" asChild><Link href="/">{zh ? '返回网站' : 'Back to website'}</Link></Button>{affiliateEnabled && user && <Button variant="ghost" disabled={view.kind === 'loading'} onClick={() => void load()}><RefreshCw aria-hidden="true" className="mr-2 h-4 w-4" />{zh ? '刷新' : 'Refresh'}</Button>}</div></header>
    {pilotChecking ? <p role="status" className="py-10 text-center text-gray-400">{t('affiliateOperations.pilotChecking')}</p> : !affiliateEnabled ? <Panel title={zh ? '达人中心尚未开放' : 'Partner Center is not available yet'}><p className="text-sm text-gray-400">{zh ? '请等待合作资格开通通知。' : 'Please wait for your partner access invitation.'}</p></Panel> : authLoading || !user || view.kind === 'loading' || (view.kind === 'ready' && view.userId !== user.id) ? <p role="status" className="py-10 text-center text-gray-400">{zh ? '正在核验达人资格…' : 'Checking your partner access…'}</p> : view.kind === 'error' ? <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/10 p-6"><p className="text-sm text-rose-100">{view.message}</p><Button className="mt-4" onClick={() => void load()}>{zh ? '重试' : 'Retry'}</Button></div> : view.kind === 'unavailable' ? <Panel title={zh ? '尚未开通达人资格' : 'Partner access has not been enabled'}><ShieldX aria-hidden="true" className="mb-3 h-8 w-8 text-purple-300" /><p className="text-sm leading-relaxed text-gray-400">{zh ? '此账号尚未关联达人合作资格。请联系合作负责人，使用已有网站账号开通。你仍可正常使用网站和积分邀请。' : 'This account is not linked to a partner membership. Contact your partnership manager to enable access for your existing website account. Your usual website and invitation rewards remain available.'}</p></Panel> : <>
      <SimulationNotice />
      <Panel title={zh ? '合作状态' : 'Partner status'}><p className="text-lg font-medium text-purple-200">{statusLabel(view.partner.status, language)}</p>{view.partner.status !== 'active' && <p className="mt-2 text-sm leading-relaxed text-gray-400">{zh ? '当前不开放新的推广操作。历史佣金和结算记录仍可查看，具体合作状态请联系负责人。' : 'New promotion actions are unavailable. Historical commissions and settlements remain visible. Contact your partnership manager for details.'}</p>}</Panel>
      {view.partner.status === 'active' && (process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY === 'true' || view.partner.can_share !== true || !view.partner.code ? <Panel title={t('affiliateOperations.pilotPartnerAccess')}><p className="mb-3 text-sm leading-relaxed text-gray-300">{t('affiliateOperations.pilotPartnerInstructions')}</p></Panel> : <Panel title={zh ? '专属推广链接' : 'Your referral link'}><p className="mb-4 text-sm leading-relaxed text-gray-400">{zh ? '合作有效期间可持续使用同一链接。每位新用户从注册成功起单独计算 720 小时，以渠道付款成功时间为准，到期时刻不计入。' : 'This link stays valid while your partnership is active. Each new customer has a separate 720-hour window from registration. Eligibility uses the provider’s payment success time, excluding the cutoff.'}</p><div className="flex min-w-0 flex-col gap-3 sm:flex-row"><input ref={linkField} onFocus={event => event.currentTarget.select()} aria-label={zh ? '专属推广链接' : 'Your referral link'} readOnly value={link} className="h-11 min-w-0 flex-1 rounded-lg border border-white/20 bg-white/5 px-3 text-sm text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400" /><Button variant="secondary" onClick={() => void copy(link)}><Copy aria-hidden="true" className="mr-2 h-4 w-4" />{zh ? '复制链接' : 'Copy link'}</Button></div><div className="mt-4 flex flex-wrap items-center gap-3 text-sm"><span className="text-gray-400">{zh ? '推广码' : 'Partner code'}</span><code className="break-all rounded bg-white/5 px-3 py-2 text-purple-200">{view.partner.code}</code><Button variant="ghost" className="min-h-11" onClick={() => void copy(view.partner.code!)}>{zh ? '复制推广码' : 'Copy code'}</Button></div>{copied && <p role="status" className="mt-2 text-sm text-gray-300">{copied}</p>}</Panel>)}
      <Panel title={zh ? '当前测试佣金规则' : 'Current test commission rules'}>
        {policy ? <p className="text-sm leading-relaxed text-gray-300">{zh
          ? `按渠道付款成功时间，注册起 ${policy.window_hours} 小时内的首购及复购按核实净额的 ${policy.rate_bps / 100}% 计佣。付款满 ${policy.freeze_hours} 小时且净额核实后可审核。`
          : `First and repeat purchases paid within ${policy.window_hours} hours of registration earn ${policy.rate_bps / 100}% of verified net revenue. Review is possible after verification and ${policy.freeze_hours} hours from provider payment success.`}</p>
          : rule ? <p className="text-sm text-gray-300">{zh
            ? `历史规则：首购 ${rule.first_bps / 100}%，复购 ${rule.mode === 'first_only' ? 0 : rule.repeat_bps / 100}%。签名支付限注册起 720 小时内。`
            : `Legacy terms apply. First purchase ${rule.first_bps / 100}%, repeat purchases ${rule.mode === 'first_only' ? 0 : rule.repeat_bps / 100}%. Signed payments must fall within 720 hours of registration.`}</p>
          : <p>{zh ? '合作规则尚未设置。' : 'Commission rules have not been set.'}</p>}
        <p className="mt-3 text-sm text-gray-400">{zh ? '不含窗口截止时刻。历史订单保留原规则。' : 'The cutoff is exclusive. Historical orders keep their original terms.'}</p>
      </Panel>
      <details className="rounded-xl border border-white/10 p-4 text-sm leading-relaxed text-gray-300">
        <summary className="cursor-pointer text-purple-200">{zh ? '常见问题 · 何时可审核？' : 'FAQ · When is a commission eligible for review?'}</summary>
        <p className="mt-3">{zh
          ? '账单时间均为 UTC。冻结从渠道付款成功时开始，逐单按当时规则计算。冻结到期不代表到账，净额须已核实，退款或争议须已处理。'
          : 'All statement times are UTC. Each freeze starts at provider payment success under the terms then in effect. Freeze expiry does not mean payment. Review requires verified net revenue and resolved refunds or disputes.'}</p>
        <p className="mt-2">{zh
          ? '按订单原币种分别核算。负数表示冲回或待抵扣余额，已付订单的冲回不改写原回单。'
          : 'Each order stays in its original currency. Negative amounts show reversals or balances to offset. A reversal leaves the original paid receipt intact.'}</p>
      </details>
      <FinanceLists data={view.data} />
    </>}
  </div></div>
}
