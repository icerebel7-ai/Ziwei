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
} from 'lucide-react'
import OverviewTab from './OverviewTab'
import CasesTab from './CasesTab'
import FortuneTab from './FortuneTab'
import UsersTab from './UsersTab'
import KnowledgeTab from './KnowledgeTab'
import PromptsTab from './PromptsTab'
import ArticlesTab from './ArticlesTab'
import PaymentTab from './PaymentTab'

export default function AdminPage() {
  const router = useRouter()
  const { isAdmin, loading: authLoading, user } = useAuth()
  const { t } = useLanguage()
  const [activeTab, setActiveTab] = useState('overview')

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/auth?mode=login&redirect=/admin')
    }
  }, [user, authLoading, router])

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
          <TabsList className="mb-6 flex-wrap">
            <TabsTrigger value="overview" className="flex items-center gap-2">
              <LayoutDashboard className="h-4 w-4" />
              {t('admin.overview')}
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
          </TabsList>

          <TabsContent value="overview">
            <OverviewTab onTabChange={setActiveTab} />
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
            <PaymentTab />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
