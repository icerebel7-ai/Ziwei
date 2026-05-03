import { useState, useEffect } from 'react';
import { Language } from '../App';
import { Card } from './ui/card';
import { projectId, publicAnonKey } from '../utils/supabase/info';
import { ThumbsUp, ThumbsDown } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from './ui/dialog';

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

interface CaseShowcaseProps {
  language: Language;
}

export function CaseShowcase({ language }: CaseShowcaseProps) {
  const [cases, setCases] = useState<Case[]>([]);
  const [selectedCase, setSelectedCase] = useState<Case | null>(null);

  const translations = {
    en: {
      title: 'Example Cases',
      subtitle: 'See how others have used our divination service',
      helpful: 'Helpful',
      question: 'Question',
      guidance: 'Guidance',
      close: 'Close',
    },
    zh: {
      title: '案例展示',
      subtitle: '看看其他用户如何使用占卜服务',
      helpful: '有帮助',
      question: '问题',
      guidance: '指引',
      close: '关闭',
    },
  };

  const t = translations[language];

  useEffect(() => {
    loadCases();
  }, [language]);

  const loadCases = async () => {
    try {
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
    }
  };

  return (
    <>
      <div className="mb-12">
        <div className="text-center mb-8 text-white">
          <h2 className="mb-2">{t.title}</h2>
          <p className="opacity-80">{t.subtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {cases.map((caseItem) => (
            <Card
              key={caseItem.id}
              className="p-6 space-y-4 bg-white/95 backdrop-blur hover:shadow-xl transition-shadow cursor-pointer"
              onClick={() => setSelectedCase(caseItem)}
            >
              <div>
                <div className="text-sm opacity-60 mb-2">{t.question}</div>
                <p className="leading-relaxed">{caseItem.question}</p>
              </div>

              <div>
                <div className="text-sm opacity-60 mb-2">{t.guidance}</div>
                <p className="text-sm leading-relaxed opacity-80 line-clamp-3">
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
    </>
  );
}