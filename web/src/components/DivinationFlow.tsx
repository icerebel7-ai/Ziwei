import { useState } from 'react';
import { Language, User } from '../App';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Label } from './ui/label';
import { projectId } from '../utils/supabase/info';
import { CardDeck } from './CardDeck';
import { Sparkles, Loader2, AlertCircle } from 'lucide-react';

interface DivinationFlowProps {
  language: Language;
  user: User | null;
  accessToken: string | null;
  onLoginRequired: () => void;
  onRechargeRequired: () => void;
  onRefreshCredits: () => void;
}

type FlowStep = 'input' | 'drawing' | 'result';

export function DivinationFlow({
  language,
  user,
  accessToken,
  onLoginRequired,
  onRechargeRequired,
  onRefreshCredits,
}: DivinationFlowProps) {
  const [step, setStep] = useState<FlowStep>('input');
  const [question, setQuestion] = useState('');
  const [cards, setCards] = useState<string[]>([]);
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const translations = {
    en: {
      title: 'Divine Your Future',
      subtitle: 'Ask a question and draw three cards to receive guidance',
      question: 'Your Question',
      questionPlaceholder: 'What would you like to know about your future?',
      startDivination: 'Start Divination',
      cost: 'Cost: 10 credits',
      insufficientCredits: 'Insufficient credits. Please recharge.',
      loginRequired: 'Please login to use divination.',
      drawAgain: 'Draw Again',
      yourCards: 'Your Cards',
      guidance: 'Guidance',
      minLength: 'Please enter at least 10 characters',
    },
    zh: {
      title: '占卜你的未来',
      subtitle: '输入你的问题，抽取三张卡牌获得指引',
      question: '你的问题',
      questionPlaceholder: '你想了解关于未来的什么问题？',
      startDivination: '开始占卜',
      cost: '消耗：10积分',
      insufficientCredits: '积分不足，请充值。',
      loginRequired: '请先登录使用占卜功能。',
      drawAgain: '再次占卜',
      yourCards: '你的卡牌',
      guidance: '占卜结果',
      minLength: '请输入至少10个字符',
    },
  };

  const t = translations[language];

  const handleStartDivination = async () => {
    setError('');

    if (!user) {
      onLoginRequired();
      return;
    }

    if (question.length < 10) {
      setError(t.minLength);
      return;
    }

    if (user.credits < 10) {
      setError(t.insufficientCredits);
      setTimeout(() => {
        onRechargeRequired();
      }, 2000);
      return;
    }

    setLoading(true);
    setStep('drawing');

    // Simulate card drawing animation
    setTimeout(async () => {
      try {
        const response = await fetch(
          `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/divination/submit`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ question, language }),
          }
        );

        const data = await response.json();

        if (!response.ok) {
          setError(data.error || 'Divination failed');
          setStep('input');
          setLoading(false);
          return;
        }

        setCards(data.cards);
        setResult(data.result);
        setStep('result');
        onRefreshCredits();
      } catch (err: any) {
        console.error('Divination error:', err);
        setError(err.message || 'Divination failed');
        setStep('input');
      } finally {
        setLoading(false);
      }
    }, 3000);
  };

  const handleDrawAgain = () => {
    setStep('input');
    setQuestion('');
    setCards([]);
    setResult('');
    setError('');
  };

  return (
    <div className="mb-12">
      <Card className="max-w-4xl mx-auto p-8 bg-white/95 backdrop-blur">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-500 rounded-full mb-4">
            <Sparkles className="size-8 text-white" />
          </div>
          <h2 className="mb-2">{t.title}</h2>
          <p className="opacity-70">{t.subtitle}</p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded flex items-start gap-2">
            <AlertCircle className="size-4 mt-0.5 flex-shrink-0" />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {step === 'input' && (
          <div className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="question">{t.question}</Label>
              <Textarea
                id="question"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={t.questionPlaceholder}
                rows={5}
                className="resize-none"
              />
            </div>

            <div className="flex flex-col items-center gap-4">
              <Button
                onClick={handleStartDivination}
                size="lg"
                disabled={loading || !question.trim()}
                className="w-full sm:w-auto"
              >
                <Sparkles className="size-4 mr-2" />
                {t.startDivination}
              </Button>
              <span className="text-sm opacity-60">{t.cost}</span>
            </div>
          </div>
        )}

        {step === 'drawing' && (
          <div className="py-12">
            <CardDeck language={language} isDrawing={true} />
          </div>
        )}

        {step === 'result' && (
          <div className="space-y-8">
            <div>
              <h3 className="mb-4 text-center">{t.yourCards}</h3>
              <CardDeck language={language} isDrawing={false} cards={cards} />
            </div>

            <div className="space-y-3">
              <h3>{t.guidance}</h3>
              <div className="bg-gradient-to-br from-purple-50 to-indigo-50 p-6 rounded-lg">
                <p className="leading-relaxed whitespace-pre-wrap">{result}</p>
              </div>
            </div>

            <div className="text-center">
              <Button onClick={handleDrawAgain} variant="outline">
                {t.drawAgain}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
