import { motion } from 'framer-motion'
import { useLanguage } from '@/contexts/LanguageContext'
import type { Card as CardType } from '@/lib/cards-data'
import { getElementEmoji } from '@/lib/cards-data'
import { cn } from '@/lib/utils'
import { Sparkles, Star } from 'lucide-react'

interface DivinationCardProps {
  card: CardType
  index?: number
  isFlipped?: boolean
  isRevealed?: boolean
  onClick?: () => void
  className?: string
}

export default function DivinationCard({
  card,
  index = 0,
  isFlipped = false,
  isRevealed = false,
  onClick,
  className,
}: DivinationCardProps) {
  const { language } = useLanguage()

  const name = language === 'zh' ? card.nameZh : card.nameEn
  const description = language === 'zh' ? card.descriptionZh : card.descriptionEn
  const fortune = language === 'zh' ? card.fortuneZh : card.fortuneEn
  const categoryLabel = language === 'zh'
    ? { major: '主星', auxiliary: '辅星', malefic: '煞星', supporting: '助星' }[card.category]
    : { major: 'Major', auxiliary: 'Auxiliary', malefic: 'Malefic', supporting: 'Supporting' }[card.category]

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
            {/* Decorative Elements */}
            <div className="absolute top-4 right-4">
              <Sparkles className="h-6 w-6 text-white/50" />
            </div>
            <div className="absolute bottom-4 left-4">
              <Star className="h-8 w-8 text-white/30" />
            </div>

            {/* Card Border Pattern */}
            <div className="absolute inset-2 border border-white/20 rounded-xl" />
            <div className="absolute inset-4 border border-dashed border-white/10 rounded-lg" />

            {/* Center Content */}
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6">
              <div className="text-4xl mb-4">
                {getElementEmoji(card.element)}
              </div>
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
          <div className="h-full bg-gradient-to-br from-gray-900 to-gray-800 p-6 flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <span className="px-3 py-1 text-xs font-medium rounded-full bg-yellow-400/20 text-yellow-400">
                {categoryLabel}
              </span>
              <span className="text-2xl">
                {getElementEmoji(card.element)}
              </span>
            </div>

            {/* Title */}
            <h3 className="text-2xl font-bold text-white text-center mb-4">
              {name}
            </h3>

            {/* Description */}
            <p className="text-gray-300 text-sm text-center flex-1 overflow-y-auto">
              {description}
            </p>

            {/* Fortune */}
            <div className="mt-4 pt-4 border-t border-white/10">
              <p className="text-yellow-400 text-sm text-center font-medium">
                ✨ {fortune}
              </p>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
