import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { User, Language } from '../App';
import { projectId } from '../utils/supabase/info';
import { Coins, History, Settings, LogOut, CreditCard, Globe, HelpCircle } from 'lucide-react';
import { DivinationHistory } from './DivinationHistory';

interface ProfileCenterProps {
  language: Language;
  user: User;
  accessToken: string | null;
  onClose: () => void;
  onLogout: () => void;
  onRecharge: () => void;
  onLanguageChange: (lang: Language) => void;
  onRefreshCredits: () => void;
}

export function ProfileCenter({
  language,
  user,
  accessToken,
  onClose,
  onLogout,
  onRecharge,
  onLanguageChange,
  onRefreshCredits,
}: ProfileCenterProps) {
  const translations = {
    en: {
      title: 'Profile Center',
      credits: 'Credits',
      history: 'Divination History',
      settings: 'Settings',
      myCredits: 'My Credits',
      recharge: 'Recharge',
      accountInfo: 'Account Information',
      email: 'Email',
      name: 'Name',
      language: 'Language',
      english: 'English',
      chinese: 'Chinese',
      aboutUs: 'About Us',
      help: 'Help & Support',
      logout: 'Logout',
      aboutText: 'Zi Wei Dou Shu is an ancient Chinese astrological system for fortune-telling. Our platform combines traditional wisdom with modern AI to provide insights into your questions.',
      helpText: 'For support, please contact: support@divination.com',
    },
    zh: {
      title: '个人中心',
      credits: '积分',
      history: '占卜记录',
      settings: '设置',
      myCredits: '我的积分',
      recharge: '充值',
      accountInfo: '账号信息',
      email: '邮箱',
      name: '姓名',
      language: '语言',
      english: 'English',
      chinese: '中文',
      aboutUs: '关于我们',
      help: '帮助支持',
      logout: '退出登录',
      aboutText: '紫微斗数是中国古代占星术的重要分支之一。我们的平台结合传统智慧与现代AI技术，为您的问题提供深刻洞察。',
      helpText: '如需支持，请联系：support@divination.com',
    },
  };

  const t = translations[language];

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[80vh] overflow-y-auto bg-gradient-to-br from-purple-50 to-indigo-50">
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="credits" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="credits">
              <Coins className="size-4 mr-2" />
              {t.credits}
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="size-4 mr-2" />
              {t.history}
            </TabsTrigger>
            <TabsTrigger value="settings">
              <Settings className="size-4 mr-2" />
              {t.settings}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="credits" className="space-y-4">
            <div className="bg-gradient-to-br from-purple-500 to-indigo-600 text-white p-6 rounded-lg">
              <div className="text-sm opacity-90">{t.myCredits}</div>
              <div className="text-4xl mt-2">{user.credits}</div>
            </div>
            <Button onClick={onRecharge} className="w-full">
              <CreditCard className="size-4 mr-2" />
              {t.recharge}
            </Button>
          </TabsContent>

          <TabsContent value="history" className="space-y-4">
            <DivinationHistory
              language={language}
              accessToken={accessToken}
            />
          </TabsContent>

          <TabsContent value="settings" className="space-y-6">
            {/* Account Info */}
            <div className="space-y-3">
              <h3 className="text-sm opacity-70">{t.accountInfo}</h3>
              <div className="space-y-2">
                <div className="flex justify-between py-2 border-b">
                  <span className="opacity-70">{t.email}</span>
                  <span>{user.email}</span>
                </div>
                {user.name && (
                  <div className="flex justify-between py-2 border-b">
                    <span className="opacity-70">{t.name}</span>
                    <span>{user.name}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Language Setting */}
            <div className="space-y-3">
              <h3 className="text-sm opacity-70">{t.language}</h3>
              <div className="flex gap-2">
                <Button
                  variant={language === 'en' ? 'default' : 'outline'}
                  onClick={() => onLanguageChange('en')}
                  className="flex-1"
                >
                  <Globe className="size-4 mr-2" />
                  {t.english}
                </Button>
                <Button
                  variant={language === 'zh' ? 'default' : 'outline'}
                  onClick={() => onLanguageChange('zh')}
                  className="flex-1"
                >
                  <Globe className="size-4 mr-2" />
                  {t.chinese}
                </Button>
              </div>
            </div>

            {/* About Us */}
            <div className="space-y-3">
              <h3 className="text-sm opacity-70 flex items-center gap-2">
                <HelpCircle className="size-4" />
                {t.aboutUs}
              </h3>
              <p className="text-sm leading-relaxed">{t.aboutText}</p>
            </div>

            {/* Help */}
            <div className="space-y-3">
              <h3 className="text-sm opacity-70">{t.help}</h3>
              <p className="text-sm">{t.helpText}</p>
            </div>

            {/* Logout */}
            <Button
              variant="destructive"
              onClick={onLogout}
              className="w-full"
            >
              <LogOut className="size-4 mr-2" />
              {t.logout}
            </Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
