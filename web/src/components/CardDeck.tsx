import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useLanguage } from '@/contexts/LanguageContext'
import type { Card as CardType } from '@/lib/cards-data'
import DivinationCard from './DivinationCard'
import { Sparkles, Loader2 } from 'lucide-react'

interface CardDeckProps {
  cards: CardType[]
  isDrawing: boolean
  onDrawComplete: () => void
}

export default function CardDeck({ cards, isDrawing, onDrawComplete }: CardDeckProps) {
  const { language } = useLanguage()
  const [showCards, setShowCards] = useState(false)
  const [flippedCards, setFlippedCards] = useState<boolean[]>([false, false, false])

  useEffect(() => {
    if (isDrawing) {
      setShowCards(false)
      setFlippedCards([false, false, false])
    }
  }, [isDrawing])

  useEffect(() => {
    if (cards.length === 3 && !isDrawing) {
      const timer = setTimeout(() => {
        setShowCards(true)
      }, 500)
      return () => clearTimeout(timer)
    }
  }, [cards, isDrawing])

  useEffect(() => {
    if (showCards && flippedCards.every((f) => !f)) {
      // Auto flip cards one by one
      const timers = [
        setTimeout(() => setFlippedCards([true, false, false]), 800),
        setTimeout(() => setFlippedCards([true, true, false]), 1400),
        setTimeout(() => {
          setFlippedCards([true, true, true])
          setTimeout(onDrawComplete, 500)
        }, 2000),
      ]
      return () => timers.forEach(clearTimeout)
    }
  }, [showCards])

  const handleCardClick = (index: number) => {
    if (!flippedCards[index]) {
      const newFlipped = [...flippedCards]
      newFlipped[index] = true
      setFlippedCards(newFlipped)
    }
  }

  if (!showCards || cards.length !== 3) {
    return (
      <div className="flex items-center justify-center h-80">
        <motion.div
          animate={{ rotateY: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
          className="relative"
        >
          <div className="w-32 h-44 rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 border-2 border-yellow-400/50 shadow-xl flex items-center justify-center">
            <Sparkles className="h-12 w-12 text-yellow-400" />
          </div>
          <motion.div
            className="absolute -top-2 -right-2"
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 1, repeat: Infinity }}
          >
            <Sparkles className="h-6 w-6 text-yellow-400" />
          </motion.div>
        </motion.div>
      </div>
    )
  }

  return (
    <div className="relative h-96 flex items-center justify-center">
      {/* Background Glow */}
      <div className="absolute inset-0 bg-gradient-radial from-yellow-400/10 via-transparent to-transparent" />

      {/* Cards */}
      <div className="relative flex items-center justify-center gap-4 md:gap-8">
        {cards.map((card, index) => (
          <motion.div
            key={card.id}
            initial={{ opacity: 0, x: -100, rotate: -10 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            transition={{
              duration: 0.6,
              delay: index * 0.15,
              type: 'spring',
              stiffness: 100,
            }}
            className="relative"
            style={{
              zIndex: cards.length - index,
              transform: `translateX(${index * 20}px) rotate(${(index - 1) * 5}deg)`,
            }}
          >
            <DivinationCard
              card={card}
              index={index}
              isFlipped={flippedCards[index]}
              onClick={() => handleCardClick(index)}
              className="w-40 md:w-52"
            />
          </motion.div>
        ))}
      </div>

      {/* Drawing Animation Overlay */}
      <AnimatePresence>
        {isDrawing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm rounded-2xl"
          >
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="h-12 w-12 text-yellow-400 animate-spin" />
              <p className="text-white text-lg">
                {language === 'zh' ? '抽取中...' : 'Drawing...'}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
