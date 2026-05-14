import { useState } from 'react'
import { motion } from 'framer-motion'
import { useLanguage } from '@/contexts/LanguageContext'
import type { DrawnCard } from '@/lib/cards-data'
import { cn } from '@/lib/utils'
import { Sparkles, Star } from 'lucide-react'

interface DivinationCardProps {
  drawnCard: DrawnCard
  index?: number
  isFlipped?: boolean
  isRevealed?: boolean
  onClick?: () => void
  className?: string
}

const layerLabel = {
  zh: { main: '主星', auxiliary: '辅星', stage: '长生' },
  en: { main: 'Core', auxiliary: 'Trend', stage: 'Stage' },
}

export default function DivinationCard({
  drawnCard,
  index = 0,
  isFlipped = false,
  isRevealed = false,
  onClick,
  className,
}: DivinationCardProps) {
  const { language } = useLanguage()
  const { card, isReversed } = drawnCard
  const [imageLoaded, setImageLoaded] = useState(false)

  const name = language === 'zh' ? card.nameZh : card.nameEn
  const position = isReversed
    ? (language === 'zh' ? '逆位' : 'Reversed')
    : (language === 'zh' ? '正位' : 'Upright')
  const label = layerLabel[language][card.layer]

  return (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.2 }}
      className={cn('perspective-1000', className)}
      onClick={onClick}
    >
      <motion.div
        className="relative w-full h-80 cursor-pointer"
        initial={false}
        animate={{ rotateY: isFlipped || isRevealed ? 180 : 0 }}
        transition={{ duration: 0.8, ease: 'easeInOut' }}
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* Card Front */}
        <div
          className="absolute inset-0 rounded-2xl border-2 border-yellow-400/50 shadow-xl overflow-hidden backface-hidden"
          style={{ backfaceVisibility: 'hidden' }}
        >
          <div className={cn('h-full bg-gradient-to-br', card.gradient)}>
            <div className="absolute top-4 right-4">
              <Sparkles className="h-6 w-6 text-white/50" />
            </div>
            <div className="absolute bottom-4 left-4">
              <Star className="h-8 w-8 text-white/30" />
            </div>
            <div className="absolute inset-2 border border-white/20 rounded-xl" />
            <div className="absolute inset-4 border border-dashed border-white/10 rounded-lg" />
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6">
              <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center mb-4">
                <span className="text-2xl font-bold text-white">
                  {index + 1}
                </span>
              </div>
              <p className="text-white/70 text-sm">
                {language === 'zh' ? '点击翻转' : 'Click to flip'}
              </p>
            </div>
          </div>
        </div>

        {/* Card Back */}
        <div
          className="absolute inset-0 rounded-2xl border-2 border-yellow-400/50 shadow-xl overflow-hidden backface-hidden"
          style={{
            backfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
          }}
        >
          <div className="h-full relative bg-gradient-to-br from-gray-900 to-gray-800 overflow-hidden">
            <img
              src={card.image}
              alt=""
              className={cn(
                'absolute inset-0 w-full h-full object-cover transition-opacity duration-500',
                imageLoaded ? 'opacity-100' : 'opacity-0'
              )}
              onLoad={() => setImageLoaded(true)}
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
              loading="lazy"
            />
            <div className="absolute inset-0 bg-black/30" />
            <div className="relative z-10 p-6 flex flex-col items-center justify-center h-full">
              {/* Layer Label */}
              <span className="px-3 py-1 text-xs font-medium rounded-full bg-yellow-400/20 text-yellow-400 mb-4">
                {label}
              </span>

              {/* Card Name */}
              <h3 className="text-2xl font-bold text-white text-center mb-3 drop-shadow-lg">
                {name}
              </h3>

              {/* Position (正位/逆位) */}
              <span className={cn(
                'px-4 py-1.5 text-sm font-medium rounded-full',
                isReversed
                  ? 'bg-red-500/20 text-red-400'
                  : 'bg-emerald-500/20 text-emerald-400'
              )}>
                {position}
              </span>

              {/* Quantity Value for stage cards */}
              {card.quantityValue && (
                <p className="mt-4 text-gray-300 text-sm drop-shadow">
                  {language === 'zh' ? `量化值：${card.quantityValue}` : `Value: ${card.quantityValue}`}
                </p>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
