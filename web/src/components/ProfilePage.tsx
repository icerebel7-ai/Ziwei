import { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { useLanguage } from './LanguageContext';
import { ArrowLeft, User, CreditCard, History, Globe, HelpCircle, Info, LogOut } from 'lucide-react';
import { projectId } from '../utils/supabase/info';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { toast } from 'sonner@2.0.3';

interface ProfilePageProps {
  user: any;
  onNavigate: (page: any) => void;
  onLogout: () => void;
  onBack: () => void;
}

export function ProfilePage({ user, onNavigate, onLogout, onBack }: ProfilePageProps) {
  const { t, language, setLanguage } = useLanguage();
  const [profile, setProfile] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProfile();
    loadHistory();
  }, []);

  const loadProfile = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/user/profile`,
        {
          headers: {
            'Authorization': `Bearer ${user.accessToken}`,
          },
        }
      );

      const data = await response.json();
      
      if (response.ok) {
        setProfile(data);
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/divination/history`,
        {
          headers: {
            'Authorization': `Bearer ${user.accessToken}`,
          },
        }
      );

      const data = await response.json();
      
      if (response.ok) {
        setHistory(data.history || []);
      }
    } catch (error) {
      console.error('Error loading history:', error);
    }
  };

  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-white">{t('loading')}</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="border-b border-white/10 bg-black/20 backdrop-blur">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={onBack}
              className="text-white hover:bg-white/10"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t('back')}
            </Button>

            <h1 className="text-white">{t('myProfile')}</h1>

            <Button
              variant="ghost"
              onClick={onLogout}
              className="text-white hover:bg-white/10"
            >
              <LogOut className="w-4 h-4 mr-2" />
              {t('logout')}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <Tabs defaultValue="info" className="w-full">
            <TabsList className="grid w-full grid-cols-4 bg-white/10 backdrop-blur">
              <TabsTrigger value="info" className="text-white data-[state=active]:bg-white/20">
                <User className="w-4 h-4 mr-2" />
                {t('accountInfo')}
              </TabsTrigger>
              <TabsTrigger value="history" className="text-white data-[state=active]:bg-white/20">
                <History className="w-4 h-4 mr-2" />
                {t('divinationHistory')}
              </TabsTrigger>
              <TabsTrigger value="settings" className="text-white data-[state=active]:bg-white/20">
                <Globe className="w-4 h-4 mr-2" />
                {t('languageSwitch')}
              </TabsTrigger>
              <TabsTrigger value="help" className="text-white data-[state=active]:bg-white/20">
                <HelpCircle className="w-4 h-4 mr-2" />
                {t('help')}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="info" className="mt-6 space-y-4">
              <Card className="border-purple-500/20 bg-white/95 backdrop-blur">
                <CardHeader>
                  <CardTitle>{t('accountInfo')}</CardTitle>
                  <CardDescription>{t('loginInfo')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex justify-between items-center py-3 border-b">
                    <span className="text-muted-foreground">{t('email')}</span>
                    <span>{user.email}</span>
                  </div>
                  <div className="flex justify-between items-center py-3 border-b">
                    <span className="text-muted-foreground">{t('name')}</span>
                    <span>{profile?.name || '-'}</span>
                  </div>
                  <div className="flex justify-between items-center py-3">
                    <span className="text-muted-foreground">User ID</span>
                    <span className="text-xs text-muted-foreground">{user.id.slice(0, 8)}...</span>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-yellow-500/20 bg-gradient-to-br from-yellow-50 to-orange-50">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-yellow-900">
                    <CreditCard className="w-5 h-5" />
                    {t('pointsBalance')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-yellow-900 mb-2">{profile?.points || 0}</p>
                      <p className="text-yellow-700">{t('currentPoints')}</p>
                    </div>
                    <Button
                      onClick={() => onNavigate('recharge')}
                      className="bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600"
                    >
                      {t('accountRecharge')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="history" className="mt-6">
              <Card className="border-purple-500/20 bg-white/95 backdrop-blur">
                <CardHeader>
                  <CardTitle>{t('divinationHistory')}</CardTitle>
                  <CardDescription>
                    {language === 'zh' ? '您的占卜记录' : 'Your divination records'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {history.length > 0 ? (
                    <div className="space-y-4">
                      {history.map((record, index) => (
                        <div key={index} className="border rounded-lg p-4 hover:bg-muted/50 transition-colors">
                          <div className="flex justify-between items-start mb-2">
                            <p className="line-clamp-2">{record.question}</p>
                            <span className="text-xs text-muted-foreground whitespace-nowrap ml-2">
                              {formatDate(record.timestamp)}
                            </span>
                          </div>
                          <div className="flex gap-2 mb-2">
                            {record.cards && [
                              record.cards.mainStar,
                              record.cards.auxiliaryStar,
                              record.cards.twelveStage
                            ].filter(Boolean).map((card: any, i: number) => (
                              <span key={i} className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">
                                {card.name} {card.reversed ? '⤵' : '⤴'}
                              </span>
                            ))}
                          </div>
                          <p className="text-muted-foreground line-clamp-2">{record.result}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      <History className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p>{t('noHistory')}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="settings" className="mt-6">
              <Card className="border-purple-500/20 bg-white/95 backdrop-blur">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Globe className="w-5 h-5" />
                    {t('languageSwitch')}
                  </CardTitle>
                  <CardDescription>
                    {language === 'zh' ? '选择您的首选语言' : 'Choose your preferred language'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Button
                    variant={language === 'zh' ? 'default' : 'outline'}
                    className="w-full justify-start"
                    onClick={() => {
                      setLanguage('zh');
                      toast.success(t('success'), { description: '已切换至中文' });
                    }}
                  >
                    🇨🇳 中文 (Chinese)
                  </Button>
                  <Button
                    variant={language === 'en' ? 'default' : 'outline'}
                    className="w-full justify-start"
                    onClick={() => {
                      setLanguage('en');
                      toast.success(t('success'), { description: 'Switched to English' });
                    }}
                  >
                    🇺🇸 English
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="help" className="mt-6">
              <Card className="border-purple-500/20 bg-white/95 backdrop-blur">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Info className="w-5 h-5" />
                    {t('aboutUs')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <h4 className="mb-2">{language === 'zh' ? '关于紫微斗数' : 'About Zi Wei Dou Shu'}</h4>
                    <p className="text-muted-foreground">
                      {language === 'zh' 
                        ? '紫微斗数是中国古老的命理学系统，通过排列星宿来预测和解读人生运势。本平台结合现代AI技术，为您提供专业的占卜服务。'
                        : 'Zi Wei Dou Shu is an ancient Chinese astrological system that predicts and interprets life destiny through star arrangements. Our platform combines modern AI technology to provide professional divination services.'}
                    </p>
                  </div>

                  <div>
                    <h4 className="mb-2">{language === 'zh' ? '如何使用' : 'How to Use'}</h4>
                    <ol className="list-decimal list-inside space-y-2 text-muted-foreground">
                      <li>{language === 'zh' ? '充值获取积分' : 'Recharge to get points'}</li>
                      <li>{language === 'zh' ? '输入您想占卜的问题' : 'Enter your question'}</li>
                      <li>{language === 'zh' ? '抽取三张卡牌' : 'Draw three cards'}</li>
                      <li>{language === 'zh' ? '获得AI解读结果' : 'Get AI interpretation'}</li>
                    </ol>
                  </div>

                  <div>
                    <h4 className="mb-2">{language === 'zh' ? '联系我们' : 'Contact Us'}</h4>
                    <p className="text-muted-foreground">
                      Email: support@ziwei-divination.com
                    </p>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </main>
    </div>
  );
}
