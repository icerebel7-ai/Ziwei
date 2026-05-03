import { useState, useEffect } from 'react';
import { Language } from '../App';
import { projectId } from '../utils/supabase/info';
import { ScrollArea } from './ui/scroll-area';
import { Card } from './ui/card';
import { Loader2 } from 'lucide-react';

interface DivinationRecord {
  id: string;
  question: string;
  cards: {
    mainStar: any;
    auxiliaryStar: any;
    twelveStage: any;
  };
  result: string;
  timestamp: string;
}

interface DivinationHistoryProps {
  language: Language;
  accessToken: string | null;
}

export function DivinationHistory({
  language,
  accessToken,
}: DivinationHistoryProps) {
  const [records, setRecords] = useState<DivinationRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const translations = {
    en: {
      noRecords: 'No divination records yet',
      question: 'Question',
      cards: 'Cards',
      result: 'Result',
      date: 'Date',
    },
    zh: {
      noRecords: '暂无占卜记录',
      question: '问题',
      cards: '卡牌',
      result: '结果',
      date: '日期',
    },
  };

  const t = translations[language];

  useEffect(() => {
    if (accessToken) {
      loadHistory();
    }
  }, [accessToken]);

  const loadHistory = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/divination/history`,
        {
          headers: {
            'Authorization': `Bearer ${accessToken}`,
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        setRecords(data.records || []);
      }
    } catch (error) {
      console.error('Failed to load divination history:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="size-6 animate-spin text-purple-600" />
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="text-center py-8 opacity-60">
        {t.noRecords}
      </div>
    );
  }

  return (
    <ScrollArea className="h-[400px]">
      <div className="space-y-4">
        {records.map((record) => (
          <Card key={record.id} className="p-4 space-y-2">
            <div className="text-sm opacity-60">
              {new Date(record.timestamp).toLocaleString()}
            </div>
            <div>
              <div className="text-sm opacity-70">{t.question}:</div>
              <div className="mt-1">{record.question}</div>
            </div>
            <div>
              <div className="text-sm opacity-70">{t.cards}:</div>
              <div className="mt-1 flex gap-2">
                {record.cards && [
                  record.cards.mainStar,
                  record.cards.auxiliaryStar,
                  record.cards.twelveStage
                ].filter(Boolean).map((card, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-sm"
                  >
                    {card.name} {card.reversed ? '⤵' : '⤴'}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div className="text-sm opacity-70">{t.result}:</div>
              <div className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">
                {record.result}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </ScrollArea>
  );
}
