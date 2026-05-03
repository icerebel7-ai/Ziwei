import { Card, CardContent } from './ui/card';
import { useLanguage } from './LanguageContext';
import { Sparkles } from 'lucide-react';

interface DivinationCardProps {
  card: {
    id: string;
    name: string;
    description: string;
    element?: string;
    type?: string;
    reversed?: boolean;
  };
}

export function DivinationCard({ card }: DivinationCardProps) {
  const { t } = useLanguage();

  const getCardGradient = (id: string) => {
    const gradients: Record<string, string> = {
      emperor: 'from-purple-500 to-purple-700',
      general: 'from-blue-500 to-blue-700',
      treasury: 'from-yellow-500 to-orange-600',
      scholar: 'from-green-500 to-emerald-700',
      minister: 'from-pink-500 to-rose-700',
      assistant: 'from-indigo-500 to-indigo-700',
      messenger: 'from-cyan-500 to-cyan-700',
      wealth: 'from-gray-400 to-gray-600',
      blessing: 'from-red-500 to-red-700',
      power: 'from-violet-500 to-violet-700',
      fame: 'from-amber-500 to-amber-700',
      longevity: 'from-teal-500 to-teal-700',
      career: 'from-slate-600 to-slate-800',
      relationship: 'from-fuchsia-500 to-fuchsia-700',
    };
    
    return gradients[id] || 'from-purple-500 to-indigo-700';
  };

  return (
    <Card className="overflow-hidden border-2 border-yellow-400/50 bg-gradient-to-br from-purple-900/50 to-indigo-900/50 backdrop-blur">
      <div className={`h-48 bg-gradient-to-br ${getCardGradient(card.id)} flex items-center justify-center relative overflow-hidden`}>
        <div className="absolute inset-0 opacity-20">
          <div className="absolute top-4 left-4">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
          <div className="absolute bottom-4 right-4">
            <Sparkles className="w-6 h-6 text-white" />
          </div>
        </div>
        <div className="text-center relative z-10">
          <div className="mb-2">
            {card.type && (
              <div className="text-xs text-white/80 mb-1">{card.type}</div>
            )}
            <h3 className="text-white">{card.name}</h3>
            {card.reversed && (
              <div className="text-xs text-yellow-300 mt-1">逆位 (Reversed)</div>
            )}
          </div>
          {card.element && (
            <span className="inline-block px-3 py-1 bg-white/20 backdrop-blur rounded-full text-white text-sm">
              {card.element}
            </span>
          )}
        </div>
      </div>
      <CardContent className="p-4 bg-white/95">
        <p className="text-muted-foreground text-sm">{card.description || `${card.name} - ${card.reversed ? '逆位' : '正位'}`}</p>
      </CardContent>
    </Card>
  );
}
