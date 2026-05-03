import { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { useLanguage } from './LanguageContext';
import { Sparkles, User, CreditCard, Sun, TrendingUp, Globe } from 'lucide-react';
import { projectId, publicAnonKey } from '../utils/supabase/info';
import { toast } from 'sonner@2.0.3';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';

interface HomePageProps {
  user: any;
  onNavigate: (page: any) => void;
  onLogout: () => void;
}

export function HomePage({ user, onNavigate, onLogout }: HomePageProps) {
  const { t, language, setLanguage } = useLanguage();
  const [userProfile, setUserProfile] = useState<any>(null);
  const [dailyFortune, setDailyFortune] = useState<any>(null);
  const [examples, setExamples] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedExample, setSelectedExample] = useState<any>(null);
  const [dailyMessage, setDailyMessage] = useState<{zh: string, en: string} | null>(null);

  useEffect(() => {
    loadUserProfile();
    loadDailyFortune();
    loadExamples();
  }, [language]); // Add language dependency to reload when language changes

  const loadUserProfile = async () => {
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
        setUserProfile(data);
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadDailyFortune = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/daily/fortune`,
        {
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
          },
        }
      );

      const data = await response.json();
      
      if (response.ok) {
        setDailyFortune(data);
      }
    } catch (error) {
      console.error('Error loading daily fortune:', error);
    }
  };

  const loadExamples = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/examples`,
        {
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
          },
        }
      );

      const data = await response.json();
      
      if (response.ok) {
        setExamples(data.examples || []);
      }
    } catch (error) {
      console.error('Error loading examples:', error);
    }
  };

  const handleDrawDaily = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/daily/draw`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${user.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ language }),
        }
      );

      const data = await response.json();
      
      if (response.ok) {
        // Store both zh and en versions
        setDailyMessage({
          zh: data.messageZh,
          en: data.messageEn,
        });
        toast.success(
          language === 'zh' ? '抽取成功' : 'Success', 
          { 
            description: language === 'zh' ? '今日寄语已送达' : 'Daily blessing received',
            duration: 3000,
          }
        );
      } else {
        // If already drawn, still show the message
        if (data.messageZh && data.messageEn) {
          setDailyMessage({
            zh: data.messageZh,
            en: data.messageEn,
          });
        }
        toast.info(
          language === 'zh' ? '提示' : 'Notice', 
          { 
            description: language === 'zh' ? '您今天已经抽取过寄语了' : 'You have already drawn today\'s blessing',
            duration: 3000,
          }
        );
      }
    } catch (error: any) {
      console.error('Error drawing daily card:', error);
      toast.error(t('error'), { description: error.message });
    }
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="border-b border-white/10 bg-black/20 backdrop-blur">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Sparkles className="w-8 h-8 text-yellow-400" />
              <div>
                <h1 className="text-white">{t('ziWeiDivination')}</h1>
                <p className="text-purple-200">Zi Wei Dou Shu</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')}
                className="text-white hover:bg-white/10"
              >
                <Globe className="w-4 h-4 mr-2" />
                {language === 'zh' ? 'EN' : '中文'}
              </Button>

              {!loading && userProfile && (
                <div className="flex items-center gap-2 text-white bg-white/10 px-3 py-2 rounded-lg">
                  <CreditCard className="w-4 h-4" />
                  <span>{userProfile.points || 0} {t('points')}</span>
                </div>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => onNavigate('profile')}
                className="text-white hover:bg-white/10"
              >
                <User className="w-4 h-4 mr-2" />
                {t('profile')}
              </Button>

              {(user?.email?.includes('admin')) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate('admin')}
                  className="text-yellow-300 hover:bg-white/10"
                >
                  ⚙️ Admin
                </Button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-white mb-4">
              {language === 'zh' ? '探索命运，洞察未来' : 'Explore Destiny, Insight Future'}
            </h2>
            <p className="text-purple-200 mb-8">
              {language === 'zh' 
                ? '紫微斗数，中国古老的命理学系统，通过星宿排布解读人生运势'
                : 'Zi Wei Dou Shu, an ancient Chinese astrological system for life destiny reading'}
            </p>
            <Button
              size="lg"
              onClick={() => onNavigate('divination')}
              className="bg-gradient-to-r from-yellow-400 to-orange-500 hover:from-yellow-500 hover:to-orange-600 text-black"
            >
              <Sparkles className="w-5 h-5 mr-2" />
              {t('startDivination')}
            </Button>
          </div>
        </div>

        {/* Daily Fortune Section */}
        <Card className="mb-8 border-yellow-500/20 bg-gradient-to-br from-yellow-50 to-orange-50">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Sun className="w-6 h-6 text-yellow-600" />
                  <CardTitle className="text-yellow-900">{t('todayFortune')}</CardTitle>
                </div>
                <CardDescription className="text-yellow-700">
                  {dailyFortune?.date || new Date().toISOString().split('T')[0]}
                </CardDescription>
              </div>
              <Button
                onClick={handleDrawDaily}
                variant="outline"
                size="sm"
                className="border-purple-600 text-purple-700 hover:bg-purple-100"
              >
                <Sparkles className="w-4 h-4 mr-2" />
                {language === 'zh' ? '抽取寄语' : 'Draw Blessing'}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {dailyFortune ? (
              <div className="space-y-4">
                <p className="text-yellow-800 leading-relaxed whitespace-pre-wrap">
                  {language === 'zh' ? dailyFortune.message : (dailyFortune.messageEn || dailyFortune.message)}
                </p>
                
                {/* Daily Message - Only shows if user has drawn it */}
                {dailyMessage && (
                  <div className="pt-4 border-t border-yellow-300/50">
                    <div className="text-xs text-purple-600 mb-2 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {language === 'zh' ? '今日寄语' : 'Daily Blessing'}
                    </div>
                    <div className="text-purple-800 leading-relaxed p-4 bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg border border-purple-200">
                      <p className="italic text-center">{language === 'zh' ? dailyMessage.zh : dailyMessage.en}</p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-yellow-700">
                {language === 'zh' 
                  ? '正在加载今日运势...'
                  : 'Loading today\'s fortune...'}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Example Cases Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-6 h-6 text-purple-300" />
              <h3 className="text-white">{t('exampleCases')}</h3>
            </div>
            <Button 
              variant="link" 
              className="text-purple-300"
              onClick={() => onNavigate('cases')}
            >
              {t('viewMore')} →
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {examples.length > 0 ? (
              examples.map((example, index) => (
                <Card 
                  key={index} 
                  className="border-purple-500/20 bg-white/10 backdrop-blur hover:bg-white/15 transition-all hover:scale-105 cursor-pointer"
                  onClick={() => setSelectedExample(example)}
                >
                  <CardHeader>
                    <CardTitle className="text-white">
                      {language === 'zh' ? example.question : (example.questionEn || example.question)}
                    </CardTitle>
                    <CardDescription className="text-purple-200">
                      {example.feedback}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-purple-100 line-clamp-3">
                      {language === 'zh' ? example.result : (example.resultEn || example.result)}
                    </p>
                  </CardContent>
                </Card>
              ))
            ) : (
              <>
                <Card className="border-purple-500/20 bg-white/10 backdrop-blur">
                  <CardHeader>
                    <CardTitle className="text-white">
                      {language === 'zh' ? '事业发展' : 'Career Development'}
                    </CardTitle>
                    <CardDescription className="text-purple-200">
                      ⭐⭐⭐⭐⭐
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-purple-100">
                      {language === 'zh' 
                        ? '今年是否适合跳槽？抽到紫微、天府、武曲三星，预示事业运势强劲...'
                        : 'Is this year suitable for job change? Drew Emperor, Treasury, and Scholar stars...'}
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-purple-500/20 bg-white/10 backdrop-blur">
                  <CardHeader>
                    <CardTitle className="text-white">
                      {language === 'zh' ? '感情姻缘' : 'Love & Marriage'}
                    </CardTitle>
                    <CardDescription className="text-purple-200">
                      ⭐⭐⭐⭐⭐
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-purple-100">
                      {language === 'zh' 
                        ? '何时能遇到真命天子？太阴、贪狼、天相显示桃花运旺盛...'
                        : 'When will I meet my soulmate? Moon, Blessing, and Fame stars indicate strong romance...'}
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-purple-500/20 bg-white/10 backdrop-blur">
                  <CardHeader>
                    <CardTitle className="text-white">
                      {language === 'zh' ? '财运投资' : 'Wealth & Investment'}
                    </CardTitle>
                    <CardDescription className="text-purple-200">
                      ⭐⭐⭐⭐
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-purple-100">
                      {language === 'zh' 
                        ? '是否应该投资房产？天府、武曲、天相三星汇聚，财运稳健...'
                        : 'Should I invest in real estate? Treasury, Scholar, and Fame stars converge...'}
                    </p>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>
      </main>

      {/* Example Detail Dialog */}
      <Dialog open={!!selectedExample} onOpenChange={(open) => !open && setSelectedExample(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {language === 'zh' ? '案例详情' : 'Case Details'}
            </DialogTitle>
            <DialogDescription className="text-base mt-4">
              <span className="opacity-60">
                {language === 'zh' ? '问题' : 'Question'}:
              </span>{' '}
              {language === 'zh' 
                ? selectedExample?.question 
                : (selectedExample?.questionEn || selectedExample?.question)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <div className="text-sm opacity-60 mb-2">
                {language === 'zh' ? '占卜解读' : 'Divination Result'}
              </div>
              <p className="leading-relaxed whitespace-pre-wrap">
                {language === 'zh' 
                  ? selectedExample?.result 
                  : (selectedExample?.resultEn || selectedExample?.result)}
              </p>
            </div>
            <div className="flex items-center gap-2 pt-4 border-t">
              <span className="text-yellow-500">{selectedExample?.feedback}</span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}