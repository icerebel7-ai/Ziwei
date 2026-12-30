'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import {
  LayoutDashboard,
  FileText,
  Calendar,
  Users,
  BookOpen,
  MessageSquare,
  ShieldX,
  Newspaper,
  CreditCard,
  ChartNoAxesCombined,
} from 'lucide-react'
import OverviewTab from './OverviewTab'
import CasesTab from './CasesTab'
import FortuneTab from './FortuneTab'
import UsersTab from './UsersTab'
import KnowledgeTab from './KnowledgeTab'
import PromptsTab from './PromptsTab'
import ArticlesTab from './ArticlesTab'
import SupportRefund from './SupportRefund'
import PaymentTab from './PaymentTab'
import AnalyticsTab from './analytics/AnalyticsTab'
import type { AnalyticsDays } from '@/api/admin'
import { affiliateEnabled } from '@/api/affiliate'
import AffiliateRehearsal from './AffiliateRehearsal'
import AffiliatesTab from './AffiliatesTab'
import { useAffiliateAccess } from '@/hooks/useAffiliateAccess'

const rehearsalEnabled = process.env.NEXT_PUBLIC_AFFILIATE_REHEARSAL === 'true'
const ADMIN_TABS = new Set(['overview', 'analytics', 'cases', 'fortune', 'users', 'knowledge', 'prompts', 'articles', 'payments', ...(affiliateEnabled ? ['affiliates'] : []), ...(rehearsalEnabled ? ['rehearsal'] : [])])

export default function AdminPage() {
  const router = useRouter()
  const { enabled: pilotEnabled, checking: pilotChecking } = useAffiliateAccess()
  const { isAdmin, loading: authLoading, user, profile, profileStatus } = useAuth()
  const { t, language } = useLanguage()
  const [activeTab, setActiveTab] = useState('overview')
  const [analyticsDays, setAnalyticsDays] = useState<AnalyticsDays>(30)
  const [queryRestored, setQueryRestored] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const requestedTab = params.get('tab') || 'overview'
    const requestedDays = Number(params.get('days'))
    setActiveTab(ADMIN_TABS.has(requestedTab) ? requestedTab : 'overview')
    setAnalyticsDays(([7, 30, 90].includes(requestedDays) ? requestedDays : 30) as AnalyticsDays)
    setQueryRestored(true)
  }, [])

  useEffect(() => {
    if (!queryRestored) return
    const url = new URL(window.location.href)
    if (activeTab === 'overview') url.searchParams.delete('tab')
    else url.searchParams.set('tab', activeTab)
    if (activeTab === 'analytics') url.searchParams.set('days', String(analyticsDays))
    else url.searchParams.delete('days')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  }, [activeTab, analyticsDays, queryRestored])

  useEffect(() => {
    if (queryRestored && !authLoading && !user) {
      const redirect = `/admin?tab=${encodeURIComponent(activeTab)}${activeTab === 'analytics' ? `&days=${analyticsDays}` : ''}`
      router.push(`/auth?mode=login&redirect=${encodeURIComponent(redirect)}`)
    }
  }, [user, authLoading, router, activeTab, analyticsDays, queryRestored])

  useEffect(() => {
    if (queryRestored && !pilotChecking && !pilotEnabled && activeTab === 'affiliates') setActiveTab('overview')
  }, [queryRestored, pilotChecking, pilotEnabled, activeTab])

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-400">{t('common.loading')}</div>
      </div>
    )
  }

  if (!user) {
    return null
  }

  // A cached profile from another account must never reveal this account's admin view.
  if (profileStatus !== 'ready' || profile?.id !== user.id) {
    if (profileStatus === 'error') {
      return <div className="flex min-h-screen items-center justify-center px-4 py-12"><Card className="w-full max-w-md border-purple-500/20 bg-gray-900/80"><CardHeader><CardTitle className="text-white">{language === 'zh' ? '暂时无法确认管理权限' : 'Could not confirm admin access'}</CardTitle></CardHeader><CardContent><p role="alert" className="mb-4 text-sm text-gray-400">{language === 'zh' ? '账号资料加载失败。重新加载后将再次核验，不会展示之前账号的数据。' : 'Your account details could not be loaded. Reload to check access again. Previous account data stays hidden.'}</p><Button onClick={() => window.location.reload()}>{language === 'zh' ? '重新加载' : 'Reload'}</Button></CardContent></Card></div>
    }
    return <div className="flex min-h-screen items-center justify-center"><p role="status" className="text-gray-400">{language === 'zh' ? '正在核验管理权限…' : 'Checking admin access…'}</p></div>
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center py-12 px-4">
        <Card className="w-full max-w-md bg-gray-900/80 border-purple-500/20">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <ShieldX className="h-5 w-5" />
              {t('admin.accessDenied')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-400 mb-4">{t('admin.noPermission')}</p>
            <Button className="w-full" onClick={() => router.push('/')}>
              {t('admin.backToHome')}
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-950 via-purple-950/30 to-gray-950 py-8 px-4">
      <div className="container mx-auto max-w-7xl">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-white">{t('admin.title')}</h1>
          <Button variant="secondary" onClick={() => router.push('/')}>
            {t('admin.backToSite')}
          </Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="mb-6 flex h-auto w-full flex-wrap justify-start">
            <TabsTrigger value="overview" className="flex items-center gap-2">
              <LayoutDashboard className="h-4 w-4" />
              {t('admin.overview')}
            </TabsTrigger>
            <TabsTrigger value="analytics" className="flex items-center gap-2">
              <ChartNoAxesCombined className="h-4 w-4" />
              {language === 'zh' ? '数据分析' : 'Analytics'}
            </TabsTrigger>
            <TabsTrigger value="cases" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              {t('admin.cases')}
            </TabsTrigger>
            <TabsTrigger value="fortune" className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              {t('admin.fortune')}
            </TabsTrigger>
            <TabsTrigger value="users" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              {t('admin.users')}
            </TabsTrigger>
            <TabsTrigger value="knowledge" className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              {t('admin.knowledgeBase')}
            </TabsTrigger>
            <TabsTrigger value="prompts" className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4" />
              {t('admin.prompts')}
            </TabsTrigger>
            <TabsTrigger value="articles" className="flex items-center gap-2">
              <Newspaper className="h-4 w-4" />
              文章管理
            </TabsTrigger>
            <TabsTrigger value="payments" className="flex items-center gap-2">
              <CreditCard className="h-4 w-4" />
              支付设置
            </TabsTrigger>
            {rehearsalEnabled && <TabsTrigger value="rehearsal">{t('rehearsal.title')}</TabsTrigger>}
            {pilotEnabled && <TabsTrigger value="affiliates" className="flex items-center gap-2"><Users className="h-4 w-4" aria-hidden="true" />{language === 'zh' ? '达人分销' : 'Affiliates'}</TabsTrigger>}
          </TabsList>

          <TabsContent value="overview">
            <OverviewTab onTabChange={setActiveTab} />
          </TabsContent>
          <TabsContent value="analytics">
            <AnalyticsTab days={analyticsDays} onDaysChange={setAnalyticsDays} />
          </TabsContent>
          <TabsContent value="cases">
            <CasesTab />
          </TabsContent>
          <TabsContent value="fortune">
            <FortuneTab />
          </TabsContent>
          <TabsContent value="users">
            <UsersTab />
          </TabsContent>
          <TabsContent value="knowledge">
            <KnowledgeTab />
          </TabsContent>
          <TabsContent value="prompts">
            <PromptsTab />
          </TabsContent>
          <TabsContent value="articles">
            <ArticlesTab />
          </TabsContent>
          <TabsContent value="payments">
            <SupportRefund key={user.id} zh={language === 'zh'} />
            <PaymentTab />
          </TabsContent>
          {rehearsalEnabled && <TabsContent value="rehearsal"><AffiliateRehearsal key={user.id} userId={user.id} /></TabsContent>}
          {pilotEnabled && <TabsContent value="affiliates"><AffiliatesTab key={user.id} /></TabsContent>}
        </Tabs>
      </div>
    </div>
  )
}
