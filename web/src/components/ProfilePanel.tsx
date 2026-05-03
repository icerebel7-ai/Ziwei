import { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Label } from './ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Separator } from './ui/separator';
import { translations, Language } from '../lib/translations';
import { projectId, publicAnonKey } from '../utils/supabase/info';
import { Coins, User, Clock, LogOut, CreditCard, Globe, HelpCircle } from 'lucide-react';

interface ProfilePanelProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  onLogout: () => void;
  onPurchaseClick: () => void;
}

export function ProfilePanel({ language, onLanguageChange, onLogout, onPurchaseClick }: ProfilePanelProps) {
  const [profile, setProfile] = useState<any>(null);
  const [credits, setCredits] = useState(0);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const t = translations[language];

  useEffect(() => {
    loadProfile();
    loadHistory();
  }, []);

  const loadProfile = async () => {
    try {
      const accessToken = localStorage.getItem('access_token');
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/profile`,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`
          }
        }
      );

      if (response.ok) {
        const data = await response.json();
        setProfile(data.profile);
        setCredits(data.credits);
      }
    } catch (error) {
      console.error('Error loading profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = async () => {
    try {
      const accessToken = localStorage.getItem('access_token');
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/divination/history`,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`
          }
        }
      );

      if (response.ok) {
        const data = await response.json();
        setHistory(data.history || []);
      }
    } catch (error) {
      console.error('Error loading history:', error);
    }
  };

  const handleLanguageChange = async (newLang: Language) => {
    try {
      const accessToken = localStorage.getItem('access_token');
      await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/profile`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`
          },
          body: JSON.stringify({ language: newLang })
        }
      );
      onLanguageChange(newLang);
    } catch (error) {
      console.error('Error updating language:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <p>{t.loading}</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Profile Info */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="size-5" />
            {t.myProfile}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-lg bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-950/20 dark:to-pink-950/20">
              <div className="flex items-center gap-3">
                <Coins className="size-8 text-amber-500" />
                <div>
                  <p className="text-sm text-muted-foreground">{t.credits}</p>
                  <p className="text-2xl">{credits}</p>
                </div>
              </div>
              <Button onClick={onPurchaseClick}>
                <CreditCard className="size-4 mr-2" />
                {t.recharge}
              </Button>
            </div>

            <Separator />

            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Globe className="size-4" />
                {t.language}
              </Label>
              <Select value={language} onValueChange={handleLanguageChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="zh">中文</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Separator />

            <div className="flex flex-col gap-2">
              <Button variant="outline" className="justify-start">
                <HelpCircle className="size-4 mr-2" />
                {t.help}
              </Button>
              <Button variant="outline" onClick={onLogout} className="justify-start text-red-600 hover:text-red-700">
                <LogOut className="size-4 mr-2" />
                {t.logout}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Divination History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="size-5" />
            {t.divinationHistory}
          </CardTitle>
          <CardDescription>
            {language === 'zh' ? `共 ${history.length} 条记录` : `${history.length} records`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              {language === 'zh' ? '暂无占卜记录' : 'No divination records yet'}
            </p>
          ) : (
            <div className="space-y-4">
              {history.slice(0, 10).map((record) => (
                <div key={record.id} className="p-4 rounded-lg border hover:bg-accent transition-colors">
                  <p className="mb-2">{record.question}</p>
                  <p className="text-sm text-muted-foreground">
                    {new Date(record.timestamp).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US')}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
