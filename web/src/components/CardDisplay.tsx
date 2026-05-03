import { Card } from '../lib/cards-data';
import { Language } from '../lib/translations';
import { Sparkles } from 'lucide-react';

interface CardDisplayProps {
  card: Card;
  language: Language;
  index?: number;
  revealed?: boolean;
}

export function CardDisplay({ card, language, index = 0, revealed = true }: CardDisplayProps) {
  const cardName = language === 'zh' ? card.nameZh : card.nameEn;
  const description = language === 'zh' ? card.descriptionZh : card.descriptionEn;
  const fortune = language === 'zh' ? card.fortuneZh : card.fortuneEn;

  const categoryColors = {
    major: 'from-purple-600 to-purple-800',
    auxiliary: 'from-blue-600 to-blue-800',
    malefic: 'from-red-600 to-red-800',
    supporting: 'from-amber-600 to-amber-800'
  };

  return (
    <div
      className="relative w-full h-[280px] perspective-1000"
      style={{
        animationDelay: `${index * 200}ms`,
        animation: revealed ? 'cardReveal 0.6s ease-out forwards' : 'none'
      }}
    >
      <div className={`relative w-full h-full rounded-xl shadow-2xl ${
        revealed ? '' : 'animate-pulse'
      }`}>
        {!revealed ? (
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-900 rounded-xl border-2 border-purple-400 flex items-center justify-center">
            <Sparkles className="size-16 text-purple-300 animate-spin" />
          </div>
        ) : (
          <div className={`absolute inset-0 bg-gradient-to-br ${categoryColors[card.category as keyof typeof categoryColors] || categoryColors.major} rounded-xl border-2 border-yellow-400 p-6 flex flex-col items-center justify-between`}>
            <div className="absolute top-2 right-2 size-8 rounded-full bg-yellow-400 flex items-center justify-center">
              <span className="text-xs">{card.id}</span>
            </div>
            
            <div className="flex-1 flex items-center justify-center">
              <h3 className="text-white text-center">{cardName}</h3>
            </div>
            
            <div className="space-y-2 text-center">
              <p className="text-white/90 text-sm">{description}</p>
              <div className="px-3 py-2 bg-white/20 rounded-lg backdrop-blur-sm">
                <p className="text-white text-sm">{fortune}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      <style jsx>{`
        @keyframes cardReveal {
          0% {
            transform: rotateY(180deg) scale(0.8);
            opacity: 0;
          }
          100% {
            transform: rotateY(0deg) scale(1);
            opacity: 1;
          }
        }
        .perspective-1000 {
          perspective: 1000px;
        }
      `}</style>
    </div>
  );
}
