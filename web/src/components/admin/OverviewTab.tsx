import { useState, useEffect } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import { supabase } from '@/lib/supabase'
import {
  FileText,
  Calendar,
  Users,
  BookOpen,
  MessageSquare,
  Sparkles,
} from 'lucide-react'

interface OverviewStats {
  casesCount: number
  usersCount: number
  knowledgeCount: number
  promptsCount: number
  fortuneToday: number
}

interface OverviewTabProps {
  onTabChange: (tab: string) => void
}

export default function OverviewTab({ onTabChange }: OverviewTabProps) {
  const { t } = useLanguage()
  const [stats, setStats] = useState<OverviewStats>({
    casesCount: 0,
    usersCount: 0,
    knowledgeCount: 0,
    promptsCount: 0,
    fortuneToday: 0,
  })

  useEffect(() => {
    loadStats()
  }, [])

  const loadStats = async () => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const [cases, users, knowledge, prompts, fortune] = await Promise.all([
      supabase.from('examples').select('*', { count: 'exact', head: true }),
      supabase.from('profiles').select('*', { count: 'exact', head: true }),
      supabase.from('knowledge_base').select('*', { count: 'exact', head: true }),
      supabase.from('prompts').select('*', { count: 'exact', head: true }),
      supabase
        .from('daily_fortunes')
        .select('*', { count: 'exact', head: true })
        .gte('claimed_at', today.toISOString()),
    ])

    setStats({
      casesCount: cases.count || 0,
      usersCount: users.count || 0,
      knowledgeCount: knowledge.count || 0,
      promptsCount: prompts.count || 0,
      fortuneToday: fortune.count || 0,
    })
  }

  const cards = [
    {
      key: 'cases',
      icon: FileText,
      iconColor: 'text-green-400',
      title: t('admin.cases'),
      desc: t('admin.casesDesc'),
      button: t('admin.manageCases'),
      tab: 'cases',
    },
    {
      key: 'fortune',
      icon: Calendar,
      iconColor: 'text-yellow-400',
      title: t('admin.fortune'),
      desc: t('admin.fortuneDesc'),
      button: t('admin.manageFortune'),
      tab: 'fortune',
    },
    {
      key: 'users',
      icon: Users,
      iconColor: 'text-blue-400',
      title: t('admin.users'),
      desc: t('admin.usersDesc'),
      button: t('admin.manageUsers'),
      tab: 'users',
    },
    {
      key: 'knowledge',
      icon: BookOpen,
      iconColor: 'text-cyan-400',
      title: t('admin.knowledgeBase'),
      desc: t('admin.knowledgeDesc'),
      button: t('admin.manageKnowledge'),
      tab: 'knowledge',
    },
    {
      key: 'prompts',
      icon: MessageSquare,
      iconColor: 'text-pink-400',
      title: t('admin.prompts'),
      desc: t('admin.promptsDesc'),
      button: t('admin.managePrompts'),
      tab: 'prompts',
    },
  ]

  return (
    <div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        {cards.map((card) => (
          <div
            key={card.key}
            className="p-6 rounded-xl bg-white/5 backdrop-blur border border-purple-500/20 flex flex-col"
          >
            <div className="flex items-center gap-3 mb-3">
              <card.icon className={`h-5 w-5 ${card.iconColor}`} />
              <h3 className="text-white font-semibold">{card.title}</h3>
            </div>
            <p className="text-gray-400 text-sm flex-1 mb-4">{card.desc}</p>
            <button
              onClick={() => onTabChange(card.tab)}
              className="w-full py-2 px-4 rounded-lg bg-white text-gray-900 font-medium text-sm hover:bg-gray-100 transition-colors"
            >
              {card.button}
            </button>
          </div>
        ))}

        {/* System Status Card */}
        <div className="p-6 rounded-xl bg-white/5 backdrop-blur border border-purple-500/20">
          <div className="flex items-center gap-3 mb-4">
            <Sparkles className="h-5 w-5 text-cyan-400" />
            <h3 className="text-white font-semibold">{t('admin.systemStatus')}</h3>
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-gray-400 text-sm">{t('admin.systemStatus')}</span>
              <span className="text-green-400 text-sm font-medium">{t('admin.statusNormal')}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-400 text-sm">数据库</span>
              <span className="text-green-400 text-sm font-medium">{t('admin.dbConnected')}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-gray-400 text-sm">AI服务</span>
              <span className="text-green-400 text-sm font-medium">{t('admin.aiAvailable')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Guide */}
      <div className="p-6 rounded-xl bg-white/5 backdrop-blur border border-purple-500/20">
        <h3 className="text-white font-semibold mb-3">{t('admin.quickGuide')}</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm text-gray-400">
          <div>Cases: {stats.casesCount}</div>
          <div>Users: {stats.usersCount}</div>
          <div>Knowledge: {stats.knowledgeCount}</div>
          <div>Fortune Today: {stats.fortuneToday}</div>
        </div>
      </div>
    </div>
  )
}
