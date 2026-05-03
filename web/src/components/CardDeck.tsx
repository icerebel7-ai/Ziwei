import { useState, useEffect } from 'react';
import { Language } from '../App';
import { motion } from 'motion/react';

interface CardDeckProps {
  language: Language;
  isDrawing: boolean;
  cards?: string[];
}

// 紫微斗数主要星曜
const CARD_NAMES = {
  en: [
    'Emperor Star', 'Empress Star', 'Treasury Star', 'Fortune Star',
    'Power Star', 'Literary Star', 'Wealth Star', 'Longevity Star',
    'Blessing Star', 'Authority Star', 'Intelligence Star', 'Charm Star',
    'Travel Star', 'Career Star', 'Health Star', 'Love Star',
    'Family Star', 'Friend Star', 'Mentor Star', 'Opportunity Star',
  ],
  zh: [
    '紫微星', '天机星', '太阳星', '武曲星',
    '天同星', '廉贞星', '天府星', '太阴星',
    '贪狼星', '巨门星', '天相星', '天梁星',
    '七杀星', '破军星', '文昌星', '文曲星',
    '左辅星', '右弼星', '天魁星', '天钺星',
  ],
};

export function CardDeck({ language, isDrawing, cards }: CardDeckProps) {
  const [displayCards, setDisplayCards] = useState<string[]>([]);

  useEffect(() => {
    if (cards && cards.length > 0) {
      setDisplayCards(cards);
    }
  }, [cards]);

  const translations = {
    en: {
      drawing: 'Drawing your cards...',
    },
    zh: {
      drawing: '正在为您抽取卡牌...',
    },
  };

  const t = translations[language];

  if (isDrawing) {
    return (
      <div className="flex flex-col items-center gap-6">
        <div className="text-center opacity-70">{t.drawing}</div>
        <div className="flex gap-4 justify-center">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="w-32 h-48 bg-gradient-to-br from-purple-600 to-indigo-600 rounded-lg shadow-xl"
              initial={{ rotateY: 0, scale: 0.8 }}
              animate={{
                rotateY: [0, 180, 360],
                scale: [0.8, 1.1, 0.8],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                delay: i * 0.2,
              }}
            >
              <div className="w-full h-full flex items-center justify-center text-white text-6xl">
                ✨
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-4 justify-center flex-wrap">
      {displayCards.map((card, i) => (
        <motion.div
          key={i}
          className="w-40 h-56 bg-gradient-to-br from-purple-600 via-indigo-600 to-blue-600 rounded-lg shadow-2xl p-6 flex flex-col items-center justify-center text-white relative overflow-hidden"
          initial={{ opacity: 0, y: 50, rotateY: 180 }}
          animate={{ opacity: 1, y: 0, rotateY: 0 }}
          transition={{ duration: 0.6, delay: i * 0.2 }}
        >
          {/* Decorative background pattern */}
          <div className="absolute inset-0 opacity-10">
            <div className="absolute top-4 left-4 text-4xl">✦</div>
            <div className="absolute bottom-4 right-4 text-4xl">✦</div>
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-6xl">
              ✨
            </div>
          </div>

          {/* Card content */}
          <div className="relative z-10 text-center">
            <div className="text-5xl mb-4">⭐</div>
            <div className="text-lg leading-tight break-words">{card}</div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}
