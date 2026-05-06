import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { User, CreditCard, History, Settings, LogOut, Globe, Mail } from 'lucide-react'
import { formatDate } from '@/lib/utils'

export default function ProfilePage() {
  const navigate = useNavigate()
  const { user, profile, signOut, updateProfile } = useAuth()
  const { language, setLanguage } = useLanguage()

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
                <Button
                  variant="secondary"
                  onClick={() => navigate('/history')}
                  className="w-full"
                >
                  <History className="h-4 w-4 mr-2" />
                  {language === 'zh' ? '查看全部记录' : 'View all records'}
                </Button>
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
        </Tabs>
      </div>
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
    }
  }
  return translations['zh'][key] || translations['en'][key] || key
}
