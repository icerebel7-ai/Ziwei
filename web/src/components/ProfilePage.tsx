import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import ShareModal from '@/components/ShareModal'
import { useReferral } from '@/hooks/useReferral'
import { User, CreditCard, History, Settings, LogOut, Globe, Mail, Sparkles, Eye, Loader2, Gift, Copy, Check } from 'lucide-react'
import { formatDate, formatDateTime } from '@/lib/utils'
import { supabase } from '@/lib/supabase'
import { getCardById, type Card as CardType } from '@/lib/cards-data'
import { toast } from 'sonner'

interface DivinationRecord {
  id: string
  question: string
  cards: string[]
  interpretation: string
  created_at: string
}

export default function ProfilePage() {
  const navigate = useNavigate()
  const { user, profile, signOut, updateProfile } = useAuth()
  const { language, setLanguage } = useLanguage()

  const [records, setRecords] = useState<DivinationRecord[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [selectedRecord, setSelectedRecord] = useState<DivinationRecord | null>(null)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [codeCopied, setCodeCopied] = useState(false)
  const { inviteUrl, stats, loading: referralLoading, fetchInviteCode, fetchReferralStats } = useReferral()

  useEffect(() => {
    if (user) fetchHistory()
  }, [user])

  const fetchHistory = async () => {
    if (!user) return
    try {
      const { data, error } = await supabase
        .from('divinations')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20)
      if (error) throw error
      setRecords(data || [])
    } catch (error) {
      console.error('Error fetching history:', error)
    } finally {
      setHistoryLoading(false)
    }
  }

  const handleLogout = async () => {
    await signOut()
    navigate('/')
  }

  const handleLanguageChange = async (lang: 'zh' | 'en') => {
    await setLanguage(lang)
    await updateProfile({ language: lang })
  }

  if (!user || !profile) {
    return null
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="container mx-auto max-w-4xl">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <h1 className="text-2xl font-bold text-white">{t('profile.title')}</h1>
        </div>

        {/* Profile Card */}
        <Card className="bg-gray-900/80 border-purple-500/20 mb-6">
          <CardContent className="p-6">
            <div className="flex items-center gap-6">
              <div className="w-20 h-20 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 flex items-center justify-center text-3xl font-bold text-white">
                {profile.full_name?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-white">
                  {profile.full_name || user.email?.split('@')[0]}
                </h2>
                <p className="text-gray-400 flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  {user.email}
                </p>
                <p className="text-gray-500 text-sm mt-1">
                  {language === 'zh' ? '注册于' : 'Member since'} {formatDate(profile.created_at, language)}
                </p>
              </div>
              <div className="text-right">
                <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-yellow-400/20 to-orange-500/20 border border-yellow-400/30">
                  <CreditCard className="h-5 w-5 text-yellow-400" />
                  <span className="text-xl font-bold text-yellow-400">
                    {profile.credits}
                  </span>
                </div>
                <p className="text-gray-500 text-sm mt-2">
                  {t('profile.credits')}
                </p>
              </div>
            </div>
            <div className="mt-6 flex gap-3">
              <Button
                variant="accent"
                onClick={() => navigate('/recharge')}
                className="flex-1"
              >
                <CreditCard className="h-4 w-4 mr-2" />
                {t('profile.recharge')}
              </Button>
              <Button
                variant="secondary"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4 mr-2" />
                {t('profile.logout')}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="personal" className="w-full">
          <TabsList className="w-full justify-start mb-6">
            <TabsTrigger value="personal" className="flex items-center gap-2">
              <User className="h-4 w-4" />
              {t('profile.personalInfo')}
            </TabsTrigger>
            <TabsTrigger value="history" className="flex items-center gap-2">
              <History className="h-4 w-4" />
              {t('profile.divinationHistory')}
            </TabsTrigger>
            <TabsTrigger value="settings" className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              {t('profile.settings')}
            </TabsTrigger>
            <TabsTrigger value="referrals" className="flex items-center gap-2" onClick={() => { if (!stats) fetchReferralStats() }}>
              <Gift className="h-4 w-4" />
              {t('referral.myReferrals')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="personal">
            <Card className="bg-gray-900/80 border-purple-500/20">
              <CardHeader>
                <CardTitle className="text-white">{t('profile.personalInfo')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-gray-400">{t('profile.email')}</span>
                  <span className="text-white">{user.email}</span>
                </div>
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-gray-400">{t('profile.name')}</span>
                  <span className="text-white">
                    {profile.full_name || '-'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-3 border-b border-white/10">
                  <span className="text-gray-400">{t('profile.credits')}</span>
                  <span className="text-yellow-400 font-medium">
                    {profile.credits} {t('recharge.credits')}
                  </span>
                </div>
                <div className="flex justify-between items-center py-3">
                  <span className="text-gray-400">{t('profile.memberSince')}</span>
                  <span className="text-white">
                    {formatDate(profile.created_at, language)}
                  </span>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history">
            <Card className="bg-gray-900/80 border-purple-500/20">
              <CardHeader>
                <CardTitle className="text-white">{t('profile.divinationHistory')}</CardTitle>
              </CardHeader>
              <CardContent>
                {historyLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 text-primary-500 animate-spin" />
                  </div>
                ) : records.length === 0 ? (
                  <div className="text-center py-8">
                    <Sparkles className="h-10 w-10 text-gray-600 mx-auto mb-3" />
                    <p className="text-gray-400 mb-4">
                      {language === 'zh' ? '暂无占卜记录' : 'No records yet'}
                    </p>
                    <Button variant="accent" onClick={() => navigate('/divination')}>
                      <Sparkles className="h-4 w-4 mr-2" />
                      {language === 'zh' ? '开始占卜' : 'Start Divination'}
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {records.map((record) => {
                      const cards = record.cards
                        .map((raw) => {
                          const id = raw.includes(':') ? raw.split(':')[0] : raw
                          return getCardById(id)
                        })
                        .filter(Boolean) as CardType[]

                      return (
                        <div
                          key={record.id}
                          className="p-4 rounded-lg bg-white/5 border border-white/10 hover:border-purple-500/40 transition-all cursor-pointer"
                          onClick={() => setSelectedRecord(record)}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-gray-500 mb-1">
                                {formatDateTime(record.created_at, language)}
                              </p>
                              <p className="text-white font-medium line-clamp-2">
                                {record.question}
                              </p>
                              <div className="flex items-center gap-2 mt-2">
                                {cards.slice(0, 3).map((card) => (
                                  <span
                                    key={card.id}
                                    className="px-2 py-0.5 text-xs rounded-full bg-white/5 text-gray-300"
                                  >
                                    {language === 'zh' ? card.nameZh : card.nameEn}
                                  </span>
                                ))}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="p-1.5 rounded-full bg-purple-500/20">
                                <Sparkles className="h-4 w-4 text-purple-400" />
                              </div>
                              <Eye className="h-4 w-4 text-gray-500" />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                    {records.length >= 20 && (
                      <Button
                        variant="ghost"
                        className="w-full text-gray-400 hover:text-white"
                        onClick={() => navigate('/history')}
                      >
                        <History className="h-4 w-4 mr-2" />
                        {language === 'zh' ? '查看更多记录' : 'View more records'}
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="settings">
            <Card className="bg-gray-900/80 border-purple-500/20">
              <CardHeader>
                <CardTitle className="text-white">{t('profile.settings')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Language */}
                <div>
                  <label className="text-gray-400 mb-3 block flex items-center gap-2">
                    <Globe className="h-4 w-4" />
                    {t('profile.language')}
                  </label>
                  <div className="flex gap-3">
                    <Button
                      variant={language === 'zh' ? 'default' : 'secondary'}
                      onClick={() => handleLanguageChange('zh')}
                      className="flex-1"
                    >
                      中文
                    </Button>
                    <Button
                      variant={language === 'en' ? 'default' : 'secondary'}
                      onClick={() => handleLanguageChange('en')}
                      className="flex-1"
                    >
                      English
                    </Button>
                  </div>
                </div>

                {/* About */}
                <div className="pt-4 border-t border-white/10">
                  <h3 className="text-white font-medium mb-3">{t('profile.about')}</h3>
                  <p className="text-gray-400 text-sm">
                    {language === 'zh'
                      ? '紫微斗数卡牌占卜是一款结合传统命理与现代AI技术的占卜应用。'
                      : 'Ziwei Card Divination is an app combining traditional fortune-telling with modern AI technology.'}
                  </p>
                </div>

                {/* Help */}
                <div className="pt-4 border-t border-white/10">
                  <h3 className="text-white font-medium mb-3">{t('profile.help')}</h3>
                  <p className="text-gray-400 text-sm">
                    {language === 'zh'
                      ? '如有问题，请联系 support@ziwei-divination.com'
                      : 'For questions, please contact support@ziwei-divination.com'}
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="referrals">
            <Card className="bg-gray-900/80 border-purple-500/20">
              <CardHeader>
                <CardTitle className="text-white flex items-center gap-2">
                  <Gift className="h-5 w-5 text-yellow-400" />
                  {t('referral.myReferrals')}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {referralLoading ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 text-primary-500 animate-spin" />
                  </div>
                ) : (
                  <>
                    {/* Invite Code */}
                    <div className="p-4 rounded-lg bg-white/5 border border-white/10">
                      <p className="text-sm text-gray-400 mb-2">{t('referral.inviteCode')}</p>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-gray-300 truncate font-mono">
                          {inviteUrl || (language === 'zh' ? '点击下方按钮生成' : 'Click below to generate')}
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={async () => {
                            if (!inviteUrl) await fetchInviteCode()
                            const url = inviteUrl
                            if (url) {
                              await navigator.clipboard.writeText(url)
                              setCodeCopied(true)
                              toast.success(t('referral.copied'))
                              setTimeout(() => setCodeCopied(false), 2000)
                            }
                          }}
                        >
                          {codeCopied ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
                          <span className="ml-1.5">{t('referral.copyLink')}</span>
                        </Button>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 rounded-lg bg-white/5 border border-white/10 text-center">
                        <p className="text-2xl font-bold text-white">{stats?.total_referrals || 0}</p>
                        <p className="text-sm text-gray-400 mt-1">{t('referral.totalReferrals')}</p>
                      </div>
                      <div className="p-4 rounded-lg bg-white/5 border border-white/10 text-center">
                        <p className="text-2xl font-bold text-yellow-400">{stats?.total_credits_earned || 0}</p>
                        <p className="text-sm text-gray-400 mt-1">{t('referral.creditsEarned')}</p>
                      </div>
                    </div>

                    {/* History */}
                    {stats && stats.referrals.length > 0 ? (
                      <div>
                        <h3 className="text-sm text-gray-400 mb-3">{t('referral.referralHistory')}</h3>
                        <div className="space-y-2">
                          {stats.referrals.map((ref) => (
                            <div key={ref.id} className="flex items-center justify-between p-3 rounded-lg bg-white/5 border border-white/10">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center">
                                  <User className="h-4 w-4 text-purple-400" />
                                </div>
                                <span className="text-sm text-gray-300">
                                  {ref.invitee_id.slice(0, 4)}****{ref.invitee_id.slice(-2)}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="text-sm text-yellow-400 font-medium">+{ref.credits_awarded}</span>
                                <p className="text-xs text-gray-500">{formatDate(ref.created_at, language)}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-4">
                        <p className="text-gray-400 text-sm mb-4">{t('referral.noReferrals')}</p>
                      </div>
                    )}

                    {/* Share CTA */}
                    <Button
                      variant="accent"
                      className="w-full"
                      onClick={() => setShareModalOpen(true)}
                    >
                      <Gift className="h-4 w-4 mr-2" />
                      {t('referral.inviteFriend')}
                    </Button>
                    <p className="text-center text-xs text-gray-500">{t('referral.perReferralReward')}</p>
                  </>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Detail Modal */}
        {selectedRecord && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setSelectedRecord(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full max-w-2xl max-h-[80vh] overflow-y-auto bg-[#0D1E3C] border border-[#D4AF37]/20 rounded-2xl shadow-xl shadow-black/40"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 bg-[#0D1E3C]/95 backdrop-blur-sm p-4 border-b border-[#D4AF37]/10 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[#F5ECC8]">
                  {language === 'zh' ? '占卜详情' : 'Divination Details'}
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setSelectedRecord(null)}
                >
                  ✕
                </Button>
              </div>
              <div className="p-6 space-y-6">
                <div>
                  <p className="text-sm text-[#D4AF37]/60">
                    {formatDateTime(selectedRecord.created_at, language)}
                  </p>
                </div>
                <div>
                  <h3 className="text-sm text-[#A8B8CC] mb-2">
                    {language === 'zh' ? '您的问题' : 'Your Question'}
                  </h3>
                  <p className="text-white text-lg">
                    {selectedRecord.question}
                  </p>
                </div>
                <div>
                  <h3 className="text-sm text-[#A8B8CC] mb-3">
                    {language === 'zh' ? '抽取的卡牌' : 'Drawn Cards'}
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    {selectedRecord.cards.map((raw) => {
                      const parts = raw.includes(':') ? raw.split(':') : [raw, 'upright']
                      const cardId = parts[0]
                      const position = parts[1]
                      const card = getCardById(cardId)
                      if (!card) return null
                      return (
                        <div
                          key={raw}
                          className="relative rounded-xl overflow-hidden border border-yellow-400/20 shadow-lg"
                        >
                          <div className="relative aspect-[9/16] overflow-hidden">
                            <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient}`} />
                            <img
                              src={card.image}
                              alt=""
                              className="absolute inset-0 w-full h-full object-cover opacity-80"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                            <div className="absolute inset-0 flex flex-col items-center justify-end pb-3 px-2">
                              <p className="text-sm font-bold text-white drop-shadow-lg">
                                {language === 'zh' ? card.nameZh : card.nameEn}
                              </p>
                              <span className={`mt-1 px-2 py-0.5 text-[10px] font-medium rounded-full ${
                                position === 'reversed'
                                  ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}>
                                {position === 'reversed'
                                  ? (language === 'zh' ? '逆位' : 'Reversed')
                                  : (language === 'zh' ? '正位' : 'Upright')}
                              </span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div>
                  <h3 className="text-sm text-[#A8B8CC] mb-2">
                    {language === 'zh' ? 'AI解读' : 'AI Interpretation'}
                  </h3>
                  <div className="p-4 rounded-xl bg-[#0A1628] border border-[#D4AF37]/10">
                    <p className="text-gray-200 whitespace-pre-wrap leading-relaxed">
                      {selectedRecord.interpretation}
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </div>
      <ShareModal open={shareModalOpen} onOpenChange={setShareModalOpen} />
    </div>
  )
}

// Helper function
function t(key: string): string {
  // This would normally come from context, but for simplicity using a simple switch
  const translations: Record<string, Record<string, string>> = {
    'zh': {
      'profile.title': '个人中心',
      'profile.credits': '积分余额',
      'profile.personalInfo': '个人信息',
      'profile.divinationHistory': '占卜记录',
      'profile.settings': '设置',
      'profile.email': '邮箱',
      'profile.name': '姓名',
      'profile.memberSince': '注册时间',
      'profile.language': '语言',
      'profile.about': '关于我们',
      'profile.help': '帮助支持',
      'profile.logout': '退出登录',
      'profile.recharge': '充值',
      'recharge.credits': '积分',
      'referral.myReferrals': '我的邀请',
      'referral.inviteCode': '邀请码',
      'referral.copyLink': '复制链接',
      'referral.copied': '已复制！',
      'referral.totalReferrals': '成功邀请',
      'referral.creditsEarned': '获得积分',
      'referral.referralHistory': '邀请记录',
      'referral.noReferrals': '还没有邀请记录，分享链接给好友吧！',
      'referral.inviteFriend': '邀请好友',
      'referral.perReferralReward': '每次邀请奖励10积分',
    },
    'en': {
      'profile.title': 'Profile',
      'profile.credits': 'Credits Balance',
      'profile.personalInfo': 'Personal Info',
      'profile.divinationHistory': 'Divination History',
      'profile.settings': 'Settings',
      'profile.email': 'Email',
      'profile.name': 'Name',
      'profile.memberSince': 'Member Since',
      'profile.language': 'Language',
      'profile.about': 'About Us',
      'profile.help': 'Help & Support',
      'profile.logout': 'Logout',
      'profile.recharge': 'Recharge',
      'recharge.credits': 'credits',
      'referral.myReferrals': 'My Referrals',
      'referral.inviteCode': 'Invite Code',
      'referral.copyLink': 'Copy Link',
      'referral.copied': 'Copied!',
      'referral.totalReferrals': 'Successful Referrals',
      'referral.creditsEarned': 'Credits Earned',
      'referral.referralHistory': 'Referral History',
      'referral.noReferrals': 'No referrals yet. Share your link with friends!',
      'referral.inviteFriend': 'Invite Friends',
      'referral.perReferralReward': '10 credits per referral',
    }
  }
  return translations['zh'][key] || translations['en'][key] || key
}
