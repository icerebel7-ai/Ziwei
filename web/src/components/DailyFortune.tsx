import { useState, useEffect } from 'react';
import { Language, User } from '../App';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { projectId, publicAnonKey } from '../utils/supabase/info';
import { motion } from 'motion/react';
import { Sunrise, Loader2 } from 'lucide-react';

interface DailyFortuneProps {
  language: Language;
  user: User | null;
  accessToken: string | null;
  onRefreshCredits: () => void;
}

export function DailyFortune({
  language,
  user,
  accessToken,
  onRefreshCredits,
}: DailyFortuneProps) {
  const [fortune, setFortune] = useState<string | null>(null);
  const [hasClaimedToday, setHasClaimedToday] = useState(false);
  const [loading, setLoading] = useState(false);

  const translations = {
    en: {
      title: 'Daily Fortune',
      subtitle: 'Get your free daily message',
      claim: 'Claim Today\'s Fortune',
      claimed: 'Come back tomorrow for a new fortune',
      fortune: 'Today\'s Message',
    },
    zh: {
      title: '每日运势',
      subtitle: '免费获取今日寄语',
      claim: '抽取今日寄语',
      claimed: '明天再来获取新的运势',
      fortune: '今日寄语',
    },
  };

  const t = translations[language];

  useEffect(() => {
    checkDailyFortune();
  }, [user, language]);

  const checkDailyFortune = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/daily-fortune?language=${language}`,
        {
          headers: {
            'Authorization': `Bearer ${accessToken || publicAnonKey}`,
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        if (data.fortune) {
          setFortune(data.fortune);
          setHasClaimedToday(data.claimed || false);
        }
      }
    } catch (error) {
      console.error('Failed to check daily fortune:', error);
    }
  };

  const claimFortune = async () => {
    setLoading(true);

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/daily-fortune/claim`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken || publicAnonKey}`,
          },
          body: JSON.stringify({ language }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        setFortune(data.fortune);
        setHasClaimedToday(true);
        if (user) {
          onRefreshCredits();
        }
      }
    } catch (error) {
      console.error('Failed to claim daily fortune:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mb-12">
      <Card className="max-w-2xl mx-auto p-8 bg-gradient-to-br from-orange-50 to-yellow-50 border-2 border-orange-200">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-orange-400 to-yellow-400 rounded-full mb-4">
            <Sunrise className="size-8 text-white" />
          </div>
          <h2 className="mb-2">{t.title}</h2>
          <p className="opacity-70 mb-6">{t.subtitle}</p>

          {!fortune && !hasClaimedToday && (
            <Button
              onClick={claimFortune}
              disabled={loading}
              size="lg"
              className="bg-gradient-to-r from-orange-500 to-yellow-500 hover:from-orange-600 hover:to-yellow-600"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 mr-2 animate-spin" />
                  ...
                </>
              ) : (
                <>
                  <Sunrise className="size-4 mr-2" />
                  {t.claim}
                </>
              )}
            </Button>
          )}

          {fortune && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="mt-6 p-6 bg-white rounded-lg shadow-lg"
            >
              <div className="text-sm opacity-60 mb-3">{t.fortune}</div>
              <p className="text-lg leading-relaxed">{fortune}</p>
              {hasClaimedToday && (
                <p className="text-sm opacity-60 mt-4">{t.claimed}</p>
              )}
            </motion.div>
          )}
        </div>
      </Card>
    </div>
  );
}
