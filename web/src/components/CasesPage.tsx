import { useState, useEffect } from 'react';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { ArrowLeft, ThumbsUp } from 'lucide-react';
import { projectId, publicAnonKey } from '../utils/supabase/info';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';
import { useLanguage } from './LanguageContext';

interface Case {
  id: string;
  question: string;
  result: string;
  feedback: 'positive' | 'negative' | null;
  feedbackCount: number;
  // Bilingual support
  questionZh?: string;
  questionEn?: string;
  resultZh?: string;
  resultEn?: string;
}

interface CasesPageProps {
  onBack: () => void;
}

export function CasesPage({ onBack }: CasesPageProps) {
  const { language } = useLanguage();
  const [cases, setCases] = useState<Case[]>([]);
  const [selectedCase, setSelectedCase] = useState<Case | null>(null);
  const [loading, setLoading] = useState(true);

  const translations = {
    en: {
      title: 'Example Cases',
      subtitle: 'Explore how our divination service has helped others',
      back: 'Back to Home',
      helpful: 'Helpful',
      question: 'Question',
      guidance: 'Guidance',
      noCases: 'No cases available at the moment.',
    },
    zh: {
      title: '案例展示',
      subtitle: '探索我们的占卜服务如何帮助他人',
      back: '返回首页',
      helpful: '有帮助',
      question: '问题',
      guidance: '指引',
      noCases: '暂无案例',
    },
  };

  const t = translations[language];

  useEffect(() => {
    loadCases();
  }, [language]);

  const loadCases = async () => {
    try {
      setLoading(true);
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/cases?language=${language}`,
        {
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        setCases(data.cases || []);
      }
    } catch (error) {
      console.error('Failed to load cases:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-purple-800 to-indigo-900 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Button 
            variant="ghost" 
            className="text-white mb-4"
            onClick={onBack}
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t.back}
          </Button>
          <div className="text-center text-white">
            <h1 className="mb-2">{t.title}</h1>
            <p className="opacity-80">{t.subtitle}</p>
          </div>
        </div>

        {/* Cases Grid */}
        {loading ? (
          <div className="text-white text-center py-12">Loading...</div>
        ) : cases.length === 0 ? (
          <div className="text-white text-center py-12">{t.noCases}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {cases.map((caseItem) => (
              <Card
                key={caseItem.id}
                className="p-6 space-y-4 bg-white/95 backdrop-blur hover:shadow-xl transition-all hover:scale-105 cursor-pointer"
                onClick={() => setSelectedCase(caseItem)}
              >
                <div>
                  <div className="text-sm opacity-60 mb-2">{t.question}</div>
                  <p className="leading-relaxed">{caseItem.question}</p>
                </div>

                <div>
                  <div className="text-sm opacity-60 mb-2">{t.guidance}</div>
                  <p className="text-sm leading-relaxed opacity-80 line-clamp-4">
                    {caseItem.result}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t">
                  <ThumbsUp className="size-4 text-green-600" />
                  <span className="text-sm opacity-60">
                    {caseItem.feedbackCount} {t.helpful}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Case Detail Dialog */}
      <Dialog open={!!selectedCase} onOpenChange={(open) => !open && setSelectedCase(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t.question}</DialogTitle>
            <DialogDescription className="text-base mt-4">
              {language === 'zh' ? selectedCase?.questionZh : selectedCase?.questionEn || selectedCase?.question}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div>
              <div className="text-sm opacity-60 mb-2">{t.guidance}</div>
              <p className="leading-relaxed whitespace-pre-wrap">
                {language === 'zh' ? selectedCase?.resultZh : selectedCase?.resultEn || selectedCase?.result}
              </p>
            </div>
            <div className="flex items-center gap-2 pt-4 border-t">
              <ThumbsUp className="size-4 text-green-600" />
              <span className="text-sm opacity-60">
                {selectedCase?.feedbackCount} {t.helpful}
              </span>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}