'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import ShareModal from '@/components/ShareModal'
import InterpretationMarkdown from '@/components/InterpretationMarkdown'
import { Card, CardContent } from '@/components/ui/card'
import { parseStoredDrawnCard } from '@/lib/cards-data'
import { divinationApi } from '@/api'
import { formatDateTime } from '@/lib/utils'
import { ArrowLeft, Sparkles, Eye, Loader2, Share2 } from 'lucide-react'

interface DivinationRecord {
  id: string
  question: string
  cards: string[]
  interpretation: string
  created_at: string
}

export default function DivinationHistory() {
  const router = useRouter()
  const { user } = useAuth()
  const { language, t } = useLanguage()

  const [records, setRecords] = useState<DivinationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedRecord, setSelectedRecord] = useState<DivinationRecord | null>(null)
  const [shareRecord, setShareRecord] = useState<DivinationRecord | null>(null)

  useEffect(() => {
    if (!user) {
      router.push('/auth?mode=login&redirect=/history')
      return
    }

    fetchHistory()
  }, [user])

  const fetchHistory = async () => {
    if (!user) return

    try {
      const { data, error } = await divinationApi.getHistory(user.id)

      if (error) throw new Error(error.message)
      setRecords(data || [])
    } catch (error) {
      console.error('Error fetching history:', error)
    } finally {
      setLoading(false)
    }
  }

  if (!user) {
    return null
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="container mx-auto max-w-4xl">
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push('/profile')}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold text-white">{t('history.title')}</h1>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 text-primary-500 animate-spin" />
          </div>
        ) : records.length === 0 ? (
          <Card className="bg-gray-900/80 border-purple-500/20">
            <CardContent className="p-12 text-center">
              <Sparkles className="h-12 w-12 text-gray-600 mx-auto mb-4" />
              <p className="text-gray-400">{t('history.noRecords')}</p>
              <Button
                variant="accent"
                className="mt-6"
                onClick={() => router.push('/divination')}
              >
                <Sparkles className="h-4 w-4 mr-2" />
                {language === 'zh' ? '开始占卜' : 'Start Divination'}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <motion.div
            initial="hidden"
            animate="visible"
            variants={{
              hidden: { opacity: 0 },
              visible: {
                opacity: 1,
                transition: { staggerChildren: 0.05 },
              },
            }}
            className="space-y-4"
          >
            {records.map((record) => {
              const cards = record.cards
                .map(parseStoredDrawnCard)
                .filter((drawnCard) => drawnCard !== undefined)

              return (
                <motion.div
                  key={record.id}
                  variants={{
                    hidden: { opacity: 0, y: 20 },
                    visible: { opacity: 1, y: 0 },
                  }}
                >
                  <Card
                    className="bg-gray-900/80 border-purple-500/20 hover:border-purple-500/40 transition-all cursor-pointer"
                    onClick={() => setSelectedRecord(record)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-gray-500 mb-1">
                            {formatDateTime(record.created_at, language)}
                          </p>
                          <p className="text-white font-medium line-clamp-2">
                            {record.question}
                          </p>
                          <div className="flex items-center gap-2 mt-3">
                            {cards.slice(0, 3).map(({ card }) => (
                              <span
                                key={card.id}
                                className="px-2 py-1 text-xs rounded-full bg-white/5 text-gray-300"
                              >
                                {language === 'zh' ? card.nameZh : card.nameEn}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="flex flex-col items-center gap-2">
                          <div className="p-2 rounded-full bg-purple-500/20">
                            <Sparkles className="h-5 w-5 text-purple-400" />
                          </div>
                          <Eye className="h-4 w-4 text-gray-500" />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </motion.div>
        )}

        {selectedRecord && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setSelectedRecord(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full max-w-2xl max-h-[80vh] overflow-y-auto bg-gray-900 border border-purple-500/20 rounded-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 bg-gray-900/95 backdrop-blur-sm p-4 border-b border-white/10 flex items-center justify-between">
                <h2 className="text-lg font-semibold text-white">
                  {t('history.title')}
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setSelectedRecord(null)}
                >
                  ✕
                </Button>
              </div>
              <div className="p-6 space-y-6">
                <div>
                  <p className="text-sm text-gray-500">
                    {formatDateTime(selectedRecord.created_at, language)}
                  </p>
                </div>
                <div>
                  <h3 className="text-sm text-gray-400 mb-2">
                    {language === 'zh' ? '您的问题' : 'Your Question'}
                  </h3>
                  <p className="text-white text-lg">
                    {selectedRecord.question}
                  </p>
                </div>
                <div>
                  <h3 className="text-sm text-gray-400 mb-3">
                    {language === 'zh' ? '抽取的卡牌' : 'Drawn Cards'}
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    {selectedRecord.cards.map((raw, index) => {
                      const drawnCard = parseStoredDrawnCard(raw)
                      if (!drawnCard) return null
                      const { card, isReversed } = drawnCard
                      return (
                        <div
                          key={`${raw}-${index}`}
                          className="relative rounded-xl overflow-hidden border border-yellow-400/20 shadow-lg"
                        >
                          <div className="relative aspect-[9/16] overflow-hidden">
                            <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient}`} />
                            <img
                              src={card.image}
                              alt=""
                              className="absolute inset-0 w-full h-full object-cover opacity-80"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                            <div className="absolute inset-0 flex flex-col items-center justify-end pb-3 px-2">
                              <p className="text-sm font-bold text-white drop-shadow-lg">
                                {language === 'zh' ? card.nameZh : card.nameEn}
                              </p>
                              <span className={`mt-1 px-2 py-0.5 text-[10px] font-medium rounded-full ${
                                isReversed
                                  ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              }`}>
                                {isReversed
                                  ? (language === 'zh' ? '逆位' : 'Reversed')
                                  : (language === 'zh' ? '正位' : 'Upright')}
                              </span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div>
                  <h3 className="text-sm text-gray-400 mb-2">
                    {language === 'zh' ? 'AI解读' : 'AI Interpretation'}
                  </h3>
                  <div className="rounded-xl border border-[#D4AF37]/10 bg-[#0A1628] p-4">
                    <InterpretationMarkdown content={selectedRecord.interpretation} />
                  </div>
                </div>
                <Button variant="accent" className="min-h-12 w-full" onClick={() => { setShareRecord(selectedRecord); setSelectedRecord(null) }}><Share2 className="mr-2 h-4 w-4" aria-hidden="true" />{language === 'zh' ? '分享这次结果' : 'Share this reading'}</Button>
              </div>
            </motion.div>
          </div>
        )}
      </div>
      <ShareModal open={Boolean(shareRecord)} onOpenChange={open => { if (!open) setShareRecord(null) }} result={shareRecord} />
    </div>
  )
}
