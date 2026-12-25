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
import type { AffiliateOverview, AffiliatePartner } from '@/types/affiliate'
import { useAffiliateAccess } from '@/hooks/useAffiliateAccess'
import { FinanceLists, Panel, SimulationNotice, statusLabel } from '@/components/partner/AffiliateViews'

type View = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'unavailable' } | { kind: 'ready'; userId: string; partner: AffiliatePartner; data: AffiliateOverview }

export default function PartnerPage() {
  const { user, loading: authLoading, isAdmin } = useAuth()
  const { enabled: affiliateEnabled, checking: pilotChecking } = useAffiliateAccess()
  const { language } = useLanguage()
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
    affiliateOperations.restoreAccess()
    const url = new URL('/', window.location.origin)
    url.searchParams.set('partner', me.data.partner.code)
    setLink(url.toString())
    setView({ kind: 'ready', userId, partner: me.data.partner, data: overview.data })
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
    catch { setCopied(zh ? '无法自动复制，请选中并复制下方文字。' : 'Automatic copy is unavailable. Select and copy the text below.') }
  }
  const latestRule = view.kind === 'ready' ? [...view.data.rules].sort((a, b) => b.effective_at.localeCompare(a.effective_at)) : []
  const rule = view.kind === 'ready' ? latestRule.find(row => row.partner_id === view.partner.id) || latestRule.find(row => row.partner_id === null) : undefined

  return <div className="min-h-screen bg-gradient-to-br from-gray-950 via-purple-950/30 to-gray-950 px-4 py-8"><div className="mx-auto max-w-6xl space-y-5"><header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-bold text-white">{zh ? '达人中心' : 'Partner Center'}</h1><p className="mt-1 text-sm text-gray-400">{zh ? '你的推广、合作规则与佣金记录。' : 'Your links, partnership rules and commission records.'}</p></div><div className="flex flex-wrap gap-2">{isAdmin && affiliateEnabled && <Button variant="secondary" asChild><Link href="/admin?tab=affiliates">{zh ? '切换到管理后台' : 'Admin workspace'}</Link></Button>}<Button variant="secondary" asChild><Link href="/">{zh ? '返回网站' : 'Back to website'}</Link></Button>{affiliateEnabled && user && <Button variant="ghost" disabled={view.kind === 'loading'} onClick={() => void load()}><RefreshCw aria-hidden="true" className="mr-2 h-4 w-4" />{zh ? '刷新' : 'Refresh'}</Button>}</div></header>
    {pilotChecking ? <p role="status" className="py-10 text-center text-gray-400">{zh ? '正在核验灰度资格…' : 'Checking pilot access…'}</p> : !affiliateEnabled ? <Panel title={zh ? '达人中心尚未开放' : 'Partner Center is not available yet'}><p className="text-sm text-gray-400">{zh ? '请等待合作资格开通通知。' : 'Please wait for your partner access invitation.'}</p></Panel> : authLoading || !user || view.kind === 'loading' || (view.kind === 'ready' && view.userId !== user.id) ? <p role="status" className="py-10 text-center text-gray-400">{zh ? '正在核验达人资格…' : 'Checking your partner access…'}</p> : view.kind === 'error' ? <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-400/10 p-6"><p className="text-sm text-rose-100">{view.message}</p><Button className="mt-4" onClick={() => void load()}>{zh ? '重试' : 'Retry'}</Button></div> : view.kind === 'unavailable' ? <Panel title={zh ? '尚未开通达人资格' : 'Partner access has not been enabled'}><ShieldX aria-hidden="true" className="mb-3 h-8 w-8 text-purple-300" /><p className="text-sm leading-relaxed text-gray-400">{zh ? '此账号尚未关联达人合作资格。请联系合作负责人，使用已有网站账号开通。你仍可正常使用网站和积分邀请。' : 'This account is not linked to a partner membership. Contact your partnership manager to enable access for your existing website account. Your usual website and invitation rewards remain available.'}</p></Panel> : <>
      <SimulationNotice />
      <Panel title={zh ? '合作状态' : 'Partner status'}><p className="text-lg font-medium text-purple-200">{statusLabel(view.partner.status, language)}</p>{view.partner.status !== 'active' && <p className="mt-2 text-sm leading-relaxed text-gray-400">{zh ? '当前不开放新的推广操作。历史佣金和结算记录仍可查看，具体合作状态请联系负责人。' : 'New promotion actions are unavailable. Historical commissions and settlements remain visible. Contact your partnership manager for details.'}</p>}</Panel>
      {view.partner.status === 'active' && (process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY === 'true' ? <Panel title={zh ? '灰度推广资格' : 'Pilot partner access'}><p className="mb-3 text-sm leading-relaxed text-gray-300">{zh ? '当前仅验证指定账号的模拟佣金链路，公开推广注册归因尚未开放。请先在管理后台创建独立虚构客户演练，不要将推广码用于真实获客。' : 'This pilot verifies simulated commissions for selected accounts. Public signup attribution is not available yet. Use fictional customer scenarios in the admin panel before promoting to real customers.'}</p><code className="break-all text-sm text-purple-200">{view.partner.code}</code></Panel> : <Panel title={zh ? '专属推广链接' : 'Your referral link'}><p className="mb-4 text-sm leading-relaxed text-gray-400">{zh ? '注册前 30 天内最后一次有效链接参与归因；新用户手动输入有效推广码时优先采用，注册后归属固定。推广码本身不提供折扣。' : 'The last valid link within 30 days before signup is eligible. A valid code entered manually takes priority. Attribution is fixed at registration. The code does not provide a discount.'}</p><div className="flex min-w-0 flex-col gap-3 sm:flex-row"><input aria-label={zh ? '专属推广链接' : 'Your referral link'} readOnly value={link} className="h-11 min-w-0 flex-1 rounded-lg border border-white/20 bg-white/5 px-3 text-sm text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400" /><Button variant="secondary" onClick={() => void copy(link)}><Copy aria-hidden="true" className="mr-2 h-4 w-4" />{zh ? '复制链接' : 'Copy link'}</Button></div><div className="mt-4 flex flex-wrap items-center gap-3 text-sm"><span className="text-gray-400">{zh ? '推广码' : 'Partner code'}</span><code className="break-all rounded bg-white/5 px-3 py-2 text-purple-200">{view.partner.code}</code><Button variant="ghost" className="min-h-11" onClick={() => void copy(view.partner.code)}>{zh ? '复制推广码' : 'Copy code'}</Button></div>{copied && <p role="status" className="mt-2 text-sm text-gray-300">{copied}</p>}</Panel>)}
      <Panel title={zh ? '当前测试佣金规则' : 'Current test commission rules'}>{!rule ? <p className="text-sm text-gray-400">{zh ? '合作规则尚未设置，请联系负责人确认。' : 'Commission rules have not been set. Contact your partnership manager.'}</p> : <dl className="grid gap-4 text-sm sm:grid-cols-3"><div><dt className="text-gray-400">{zh ? '首单比例' : 'First purchase'}</dt><dd className="mt-1 text-lg text-white">{rule.first_bps / 100}%</dd></div><div><dt className="text-gray-400">{zh ? '复购比例' : 'Repeat purchases'}</dt><dd className="mt-1 text-lg text-white">{rule.repeat_bps / 100}%</dd></div><div><dt className="text-gray-400">{zh ? '适用模式' : 'Commission mode'}</dt><dd className="mt-1 text-white">{rule.mode === 'first_only' ? (zh ? '仅首单' : 'First purchase only') : rule.mode === 'limited' ? (zh ? `${rule.months} 个月` : `${rule.months} months`) : (zh ? '无固定期限，适用生效中的合作规则' : 'No fixed end date; current partnership terms apply')}</dd></div></dl>}{rule && <p className="mt-4 text-sm leading-relaxed text-amber-200">{zh ? '测试假设：复购期限从首次成功付款起算，规则变更不重置；首单退款不恢复首单资格。真实合作条款仍待确认。' : 'Test assumptions: the repeat purchase term starts at the first successful payment and does not reset when rules change. Refunding the first purchase does not restore first-purchase eligibility. Final partnership terms await confirmation.'}</p>}<p className="mt-4 text-sm leading-relaxed text-gray-400">{zh ? '按核实后的净额计佣，支付满 30 天且净额核实后才进入月结候选。规则变更影响未来订单；历史订单保留原规则。' : 'Commissions use verified net revenue. Payments must be at least 30 days old and verified before monthly settlement consideration. Rule changes apply to future orders; historical orders keep their original rules.'}</p></Panel>
      <FinanceLists data={view.data} />
    </>}
  </div></div>
}
