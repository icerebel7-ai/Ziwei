'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useLanguage } from '@/contexts/LanguageContext'
import type { DrawnCard } from '@/lib/cards-data'
import DivinationCard from './DivinationCard'
import { Loader2 } from 'lucide-react'

const MYSTICAL_GLYPHS = ['星', '斗', '命', '运', '紫', '微', '天', '机']

const RITUAL_PHASES_ZH = ['天机运转中...', '星辰排列中...', '命盘已成']
const RITUAL_PHASES_EN = ['The celestial wheels are turning...', 'Stars aligning...', 'Destiny revealed']

const PARTICLE_POSITIONS = [
  { x: -100, y: -60, size: 2, gold: true, dur: 1.8, delay: 0 },
  { x: 80, y: -90, size: 1.5, gold: false, dur: 2.2, delay: 0.3 },
  { x: 120, y: 30, size: 2, gold: true, dur: 1.6, delay: 0.7 },
  { x: -110, y: 50, size: 1.5, gold: false, dur: 2.0, delay: 1.0 },
  { x: 40, y: 110, size: 2, gold: true, dur: 1.9, delay: 0.4 },
  { x: -60, y: -110, size: 1.5, gold: false, dur: 2.3, delay: 0.8 },
  { x: -30, y: 100, size: 1.5, gold: true, dur: 2.1, delay: 1.2 },
  { x: 100, y: -40, size: 2, gold: false, dur: 1.7, delay: 0.5 },
  { x: -90, y: -20, size: 1, gold: true, dur: 2.4, delay: 1.5 },
  { x: 60, y: 80, size: 1, gold: false, dur: 1.5, delay: 0.9 },
]

interface CardDeckProps {
  drawnCards: DrawnCard[]
  isDrawing: boolean
  onDrawComplete: () => void
}

export default function CardDeck({ drawnCards, isDrawing, onDrawComplete }: CardDeckProps) {
  const { language } = useLanguage()
  const [showCards, setShowCards] = useState(false)
  const [flippedCards, setFlippedCards] = useState<boolean[]>([false, false, false])
  const completionTriggeredRef = useRef(false)
  const revealAllStartedRef = useRef(false)
  const revealTimersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const onDrawCompleteRef = useRef(onDrawComplete)

  useEffect(() => {
    onDrawCompleteRef.current = onDrawComplete
  }, [onDrawComplete])

  useEffect(() => {
    if (isDrawing) {
      revealTimersRef.current.forEach(clearTimeout)
      revealTimersRef.current = []
      setShowCards(false)
      setFlippedCards([false, false, false])
      completionTriggeredRef.current = false
      revealAllStartedRef.current = false
    }
  }, [isDrawing])

  useEffect(() => () => {
    revealTimersRef.current.forEach(clearTimeout)
  }, [])

  useEffect(() => {
    if (drawnCards.length === 3 && !isDrawing) {
      const timer = setTimeout(() => {
        setShowCards(true)
      }, 500)
      return () => clearTimeout(timer)
    }
  }, [drawnCards, isDrawing])

  useEffect(() => {
    if (flippedCards.every((f) => f) && !completionTriggeredRef.current) {
      completionTriggeredRef.current = true
      const timer = setTimeout(() => onDrawCompleteRef.current(), 600)
      return () => clearTimeout(timer)
    }
  }, [flippedCards])

  const handleCardClick = (index: number) => {
    if (!flippedCards[index]) {
      const newFlipped = [...flippedCards]
      newFlipped[index] = true
      setFlippedCards(newFlipped)
    }
  }

  const handleRevealAll = () => {
    if (revealAllStartedRef.current) return
    revealAllStartedRef.current = true
    setFlippedCards([true, false, false])
    revealTimersRef.current = [
      setTimeout(() => setFlippedCards([true, true, false]), 300),
      setTimeout(() => setFlippedCards([true, true, true]), 600),
    ]
  }

  if (!showCards || drawnCards.length !== 3) {
    return <MysticalDrawingAnimation language={language} />
  }

  const hasUnflipped = flippedCards.some((f) => !f)

  return (
    <div className="relative flex flex-col items-center justify-center">
      <div className="relative h-96 w-full flex items-center justify-center">
        <div className="absolute inset-0 bg-gradient-radial from-yellow-400/10 via-transparent to-transparent" />

        <div className="relative flex items-center justify-center gap-4 md:gap-8">
          {drawnCards.map((drawnCard, index) => (
            <motion.div
              key={drawnCard.card.id}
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
                zIndex: drawnCards.length - index,
                transform: `translateX(${index * 20}px) rotate(${(index - 1) * 5}deg)`,
              }}
            >
              <DivinationCard
                drawnCard={drawnCard}
                index={index}
                isFlipped={flippedCards[index]}
                onClick={() => handleCardClick(index)}
                className="w-40 md:w-52"
              />
            </motion.div>
          ))}
        </div>
      </div>

      {hasUnflipped && (
        <motion.button
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
          onClick={handleRevealAll}
          className="mt-4 px-6 py-2.5 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] font-medium text-sm hover:bg-[#D4AF37]/30 transition-colors"
        >
          {language === 'zh' ? '一键翻牌' : 'Reveal All'}
        </motion.button>
      )}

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

function MysticalDrawingAnimation({ language }: { language: 'zh' | 'en' }) {
  const [phase, setPhase] = useState(0)
  const phases = language === 'zh' ? RITUAL_PHASES_ZH : RITUAL_PHASES_EN

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(1), 900)
    const t2 = setTimeout(() => setPhase(2), 1900)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [])

  return (
    <div className="flex flex-col items-center justify-center h-80 relative select-none overflow-hidden">
      <motion.div
        className="absolute w-80 h-80 rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(147,51,234,0.25) 0%, rgba(88,28,135,0.15) 35%, transparent 65%)',
        }}
        animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0.8, 0.5] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      />

      <motion.div
        className="absolute w-40 h-40 rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(251,191,36,0.12) 0%, rgba(251,191,36,0.04) 50%, transparent 70%)',
        }}
        animate={{ scale: [1, 1.3, 1], opacity: [0.4, 0.9, 0.4] }}
        transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
      />

      <motion.svg
        className="absolute w-64 h-64"
        viewBox="0 0 200 200"
        animate={{ rotate: 360 }}
        transition={{ duration: 15, repeat: Infinity, ease: 'linear' }}
      >
        <defs>
          <linearGradient id="ring-outer" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(168,85,247,0.5)" />
            <stop offset="50%" stopColor="rgba(251,191,36,0.3)" />
            <stop offset="100%" stopColor="rgba(168,85,247,0.1)" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="95" fill="none" stroke="url(#ring-outer)" strokeWidth="1" strokeDasharray="8 12" />
      </motion.svg>

      <motion.svg
        className="absolute w-44 h-44"
        viewBox="0 0 200 200"
        animate={{ rotate: -360 }}
        transition={{ duration: 10, repeat: Infinity, ease: 'linear' }}
      >
        <defs>
          <linearGradient id="ring-inner" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(251,191,36,0.4)" />
            <stop offset="50%" stopColor="rgba(168,85,247,0.2)" />
            <stop offset="100%" stopColor="rgba(251,191,36,0.1)" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="95" fill="none" stroke="url(#ring-inner)" strokeWidth="0.8" strokeDasharray="4 8" />
      </motion.svg>

      {MYSTICAL_GLYPHS.map((glyph, i) => {
        const angle = (i / MYSTICAL_GLYPHS.length) * 360
        const radius = i % 2 === 0 ? 115 : 82
        const duration = i % 2 === 0 ? 12 : 9
        return (
          <motion.span
            key={glyph}
            className="absolute pointer-events-none font-display"
            style={{
              left: '50%',
              top: '50%',
              fontSize: i % 3 === 0 ? '16px' : '13px',
              color: i % 2 === 0 ? 'rgba(251,191,36,0.45)' : 'rgba(192,132,252,0.5)',
              textShadow: i % 2 === 0
                ? '0 0 8px rgba(251,191,36,0.3)'
                : '0 0 8px rgba(168,85,247,0.3)',
            }}
            animate={{
              x: [
                Math.cos((angle * Math.PI) / 180) * radius,
                Math.cos(((angle + 360) * Math.PI) / 180) * radius,
              ],
              y: [
                Math.sin((angle * Math.PI) / 180) * radius,
                Math.sin(((angle + 360) * Math.PI) / 180) * radius,
              ],
              opacity: [0.2, 0.7, 0.2],
            }}
            transition={{
              x: { duration, repeat: Infinity, ease: 'linear' },
              y: { duration, repeat: Infinity, ease: 'linear' },
              opacity: { duration: 2.5, repeat: Infinity, ease: 'easeInOut', delay: i * 0.3 },
            }}
          >
            {glyph}
          </motion.span>
        )
      })}

      {PARTICLE_POSITIONS.map((p, i) => (
        <motion.div
          key={`p-${i}`}
          className="absolute rounded-full"
          style={{
            left: `calc(50% + ${p.x}px)`,
            top: `calc(50% + ${p.y}px)`,
            width: `${p.size}px`,
            height: `${p.size}px`,
            background: p.gold
              ? 'rgba(251,191,36,0.6)'
              : 'rgba(192,132,252,0.5)',
            boxShadow: p.gold
              ? '0 0 4px rgba(251,191,36,0.4)'
              : '0 0 4px rgba(168,85,247,0.3)',
          }}
          animate={{ opacity: [0, 0.8, 0], scale: [0.5, 1, 0.5] }}
          transition={{ duration: p.dur, repeat: Infinity, delay: p.delay }}
        />
      ))}

      <motion.div
        className="relative z-10 w-28 h-28 flex items-center justify-center"
        animate={{ rotate: 360 }}
        transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
      >
        <svg viewBox="0 0 200 200" className="w-full h-full" style={{ filter: 'drop-shadow(0 0 12px rgba(251,191,36,0.3))' }}>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle, i) => {
            const rad = (angle * Math.PI) / 180
            const x = 100 + 80 * Math.cos(rad)
            const y = 100 + 80 * Math.sin(rad)
            const trigrams = ['☰', '☱', '☲', '☳', '☴', '☵', '☶', '☷']
            return (
              <text
                key={i}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#D4AF37"
                fontSize="14"
                opacity="0.8"
              >
                {trigrams[i]}
              </text>
            )
          })}
          <circle cx="100" cy="100" r="35" fill="#D4AF37" opacity="0.15" />
          <path d="M100 65 A35 35 0 0 1 100 135 A17.5 17.5 0 0 1 100 100 A17.5 17.5 0 0 0 100 65" fill="#D4AF37" opacity="0.9" />
          <path d="M100 135 A35 35 0 0 1 100 65 A17.5 17.5 0 0 1 100 100 A17.5 17.5 0 0 0 100 135" fill="#0D1E3C" stroke="#D4AF37" strokeWidth="0.5" opacity="0.9" />
          <circle cx="100" cy="82.5" r="5" fill="#0D1E3C" />
          <circle cx="100" cy="117.5" r="5" fill="#D4AF37" />
          <circle cx="100" cy="100" r="60" fill="none" stroke="#D4AF37" strokeWidth="0.8" opacity="0.4" />
        </svg>
      </motion.div>

      <div className="relative z-10 mt-8 h-8">
        <AnimatePresence mode="wait">
          <motion.p
            key={phase}
            className="text-lg tracking-widest font-display"
            style={{
              background: 'linear-gradient(90deg, rgba(253,224,71,0.9), rgba(216,180,254,0.9), rgba(253,224,71,0.9))',
              backgroundClip: 'text',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 0 6px rgba(251,191,36,0.3))',
            }}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.4 }}
          >
            {phases[phase]}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  )
}
