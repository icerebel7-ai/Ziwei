import { useState } from 'react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Textarea } from './ui/textarea';
import { useLanguage } from './LanguageContext';
import { ArrowLeft, Sparkles, CreditCard } from 'lucide-react';
import { projectId } from '../utils/supabase/info';
import { toast } from 'sonner@2.0.3';
import { DivinationCard } from './DivinationCard';
import { motion, AnimatePresence } from 'motion/react';

interface DivinationPageProps {
  user: any;
  onBack: () => void;
}

const DIVINATION_COST = 10;

export function DivinationPage({ user, onBack }: DivinationPageProps) {
  const { t } = useLanguage();
  const [question, setQuestion] = useState('');
  const [step, setStep] = useState<'input' | 'drawing' | 'result'>('input');
  const [drawnCards, setDrawnCards] = useState<any>(null);
  const [result, setResult] = useState('');
  const [userPoints, setUserPoints] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const handleStartDivination = async () => {
    if (!question.trim()) {
      toast.error(t('error'), { description: 'Please enter your question' });
      return;
    }

    setLoading(true);

    try {
      // Check points balance
      const profileResponse = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/user/profile`,
        {
          headers: {
            'Authorization': `Bearer ${user.accessToken}`,
          },
        }
      );

      const profileData = await profileResponse.json();
      setUserPoints(profileData.points || 0);

      if (profileData.points < DIVINATION_COST) {
        toast.error(t('insufficientPoints'), { 
          description: `${t('pointsRequired')} ${DIVINATION_COST} ${t('points')}`,
          action: {
            label: t('goRecharge'),
            onClick: () => onBack(),
          },
        });
        setLoading(false);
        return;
      }

      // Start drawing cards
      setStep('drawing');
      
      // Simulate card drawing animation
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Call divination API
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/divination/draw`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${user.accessToken}`,
          },
          body: JSON.stringify({ question }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Divination failed');
      }

      setDrawnCards(data.cards);
      setResult(data.result);
      setUserPoints(data.remainingPoints);
      setStep('result');
      
      toast.success(t('success'), { 
        description: `${t('pointsRequired')} ${DIVINATION_COST} ${t('points')}` 
      });
    } catch (error: any) {
      console.error('Divination error:', error);
      toast.error(t('error'), { description: error.message });
      setStep('input');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setQuestion('');
    setStep('input');
    setDrawnCards(null);
    setResult('');
  };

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

            <div className="flex items-center gap-2 text-white bg-white/10 px-3 py-2 rounded-lg">
              <CreditCard className="w-4 h-4" />
              <span>{userPoints !== null ? userPoints : '...'} {t('points')}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <AnimatePresence mode="wait">
            {step === 'input' && (
              <motion.div
                key="input"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
              >
                <Card className="border-purple-500/20 bg-white/95 backdrop-blur">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Sparkles className="w-6 h-6 text-purple-600" />
                      {t('enterQuestion')}
                    </CardTitle>
                    <CardDescription>
                      {DIVINATION_COST} {t('points')} / {t('divination')}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Textarea
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder={t('questionPlaceholder')}
                      rows={6}
                      className="resize-none"
                    />

                    <Button
                      onClick={handleStartDivination}
                      disabled={loading || !question.trim()}
                      className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700"
                      size="lg"
                    >
                      <Sparkles className="w-5 h-5 mr-2" />
                      {loading ? t('loading') : t('drawCards')}
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            )}

            {step === 'drawing' && (
              <motion.div
                key="drawing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-center py-20"
              >
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                  className="inline-block mb-6"
                >
                  <Sparkles className="w-16 h-16 text-yellow-400" />
                </motion.div>
                <h3 className="text-white mb-2">{t('drawing')}</h3>
                <p className="text-purple-200">{t('analyzing')}</p>
              </motion.div>
            )}

            {step === 'result' && (
              <motion.div
                key="result"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-6"
              >
                {/* Question */}
                <Card className="border-purple-500/20 bg-white/95 backdrop-blur">
                  <CardHeader>
                    <CardTitle>{t('yourQuestion')}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-muted-foreground">{question}</p>
                  </CardContent>
                </Card>

                {/* Drawn Cards */}
                <Card className="border-purple-500/20 bg-white/95 backdrop-blur">
                  <CardHeader>
                    <CardTitle>{t('drawnCards')}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {drawnCards && [
                        { ...drawnCards.mainStar, type: '主星 Main Star' },
                        { ...drawnCards.auxiliaryStar, type: '辅星 Auxiliary Star' },
                        { ...drawnCards.twelveStage, type: '十二长生 Twelve Stage' }
                      ].map((card, index) => (
                        <motion.div
                          key={index}
                          initial={{ opacity: 0, scale: 0.8, rotateY: 180 }}
                          animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                          transition={{ delay: index * 0.2 }}
                        >
                          <DivinationCard card={card} />
                        </motion.div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Result */}
                <Card className="border-yellow-500/20 bg-gradient-to-br from-yellow-50 to-orange-50">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-yellow-900">
                      <Sparkles className="w-6 h-6" />
                      {t('divinationResult')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="prose prose-sm max-w-none text-yellow-900">
                      <p className="whitespace-pre-wrap">{result}</p>
                    </div>
                  </CardContent>
                </Card>

                {/* Actions */}
                <div className="flex gap-4">
                  <Button
                    onClick={handleReset}
                    variant="outline"
                    className="flex-1"
                  >
                    {t('drawAgain')}
                  </Button>
                  <Button
                    onClick={onBack}
                    className="flex-1 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700"
                  >
                    {t('back')}
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
