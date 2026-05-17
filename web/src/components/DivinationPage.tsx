import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { useAuth } from '@/contexts/AuthContext'
import { useCredits } from '@/hooks/useCredits'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import CardDeck from '@/components/CardDeck'
import ShareModal from '@/components/ShareModal'
import { drawCards, buildStarInput, type DrawnCard } from '@/lib/cards-data'
import { divinationApi } from '@/api'
import { toast } from 'sonner'
import { ArrowLeft, Sparkles, Loader2, AlertCircle, CreditCard, Share2 } from 'lucide-react'
import { CREDITS_PER_DIVINATION, cn } from '@/lib/utils'

type DivinationState = 'input' | 'drawing' | 'revealing' | 'interpreting' | 'result'

interface DivinationResult {
  id: string
  question: string
  drawnCards: DrawnCard[]
  interpretation: string
}

export default function DivinationPage() {
  const navigate = useNavigate()
  const { user, profile, refreshProfile } = useAuth()
  const { deductCredits } = useCredits()
  const { language, t } = useLanguage()

  const [state, setState] = useState<DivinationState>('input')
  const [drawnCards, setDrawnCards] = useState<DrawnCard[]>([])
  const [result, setResult] = useState<DivinationResult | null>(null)
  const [question, setQuestion] = useState('')
  const [shareModalOpen, setShareModalOpen] = useState(false)

  const { register, handleSubmit, formState: { errors }, watch } = useForm<{ question: string }>()
  const questionValue = watch('question', '')

  useEffect(() => {
    if (!user) {
      navigate('/auth?mode=login&redirect=/divination')
    }
  }, [user, navigate])

  const onSubmit = async (data: { question: string }) => {
    if (!user || !profile) return

    if (profile.credits < CREDITS_PER_DIVINATION) {
      toast.error(t('divination.insufficientCredits'))
      navigate('/recharge')
      return
    }

    setQuestion(data.question)
    setState('drawing')

    await new Promise((resolve) => setTimeout(resolve, 2500))

    const cards = drawCards()
    setDrawnCards(cards)
    setState('revealing')
  }

  const handleDrawComplete = async () => {
    if (!user || !question) return

    setState('interpreting')

    try {
      const star = buildStarInput(drawnCards)

      const { data, error } = await divinationApi.drawDivination(question, star)

      if (error || !data) throw new Error(error?.message || 'Divination failed')

      await divinationApi.saveDivination({
        user_id: user.id,
        question,
        cards: drawnCards.map((d) => `${d.card.id}:${d.isReversed ? 'reversed' : 'upright'}`),
        interpretation: data.interpretation,
      })

      await deductCredits(CREDITS_PER_DIVINATION)
      await refreshProfile()

      setResult({
        id: Date.now().toString(),
        question,
        drawnCards,
        interpretation: data.interpretation,
      })

      setState('result')
      toast.success(t('toast.divinationComplete'))
    } catch (error) {
      console.error('Divination error:', error)
      toast.error(t('toast.divinationFailed'))
      setState('input')
    }
  }

  const resetDivination = () => {
    setState('input')
    setDrawnCards([])
    setResult(null)
    setQuestion('')
  }

  if (!user) {
    return null
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="container mx-auto max-w-4xl">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/')}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold text-white">{t('divination.title')}</h1>
          <div className="ml-auto flex items-center gap-2 px-3 py-1 rounded-full bg-yellow-400/20 border border-yellow-400/30">
            <CreditCard className="h-4 w-4 text-yellow-400" />
            <span className="text-sm font-medium text-yellow-400">
              {profile?.credits || 0}
            </span>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {/* Input State */}
          {state === 'input' && (
            <motion.div
              key="input"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <Card className="bg-gray-900/80 border-purple-500/20">
                <CardHeader>
                  <CardTitle className="text-white flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-yellow-400" />
                    {t('divination.selectQuestion')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    <div>
                      <textarea
                        {...register('question', { required: true, minLength: 5 })}
                        placeholder={t('divination.inputPlaceholder')}
                        className="w-full h-32 px-4 py-3 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            handleSubmit(onSubmit)()
                          }
                        }}
                      />
                      {errors.question && (
                        <p className="text-red-500 text-sm mt-2">
                          {t('divination.selectQuestion')}
                        </p>
                      )}
                      <p className="text-gray-400 text-sm mt-2">
                        {t('divination.inputHint')}
                      </p>
                      <p className="text-gray-500 text-xs mt-1">
                        {questionValue?.length || 0} / 500
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-4">
                      <p className="text-sm text-gray-400">
                        {t('divination.costHint')}
                      </p>
                      <Button type="submit" variant="accent" size="lg">
                        <Sparkles className="h-5 w-5 mr-2" />
                        {t('divination.drawButton')}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              {/* Credits Warning */}
              {(profile?.credits || 0) < CREDITS_PER_DIVINATION && (
                <Card className="bg-red-900/20 border-red-500/30">
                  <CardContent className="p-4 flex items-center gap-4">
                    <AlertCircle className="h-6 w-6 text-red-400" />
                    <div>
                      <p className="text-red-400 font-medium">
                        {t('divination.insufficientCredits')}
                      </p>
                      <p className="text-gray-400 text-sm">
                        {language === 'zh'
                          ? '需要10积分才能进行占卜'
                          : 'Need 10 credits to divinate'}
                      </p>
                    </div>
                    <Button
                      variant="accent"
                      size="sm"
                      className="ml-auto"
                      onClick={() => navigate('/recharge')}
                    >
                      {t('divination.goToRecharge')}
                    </Button>
                  </CardContent>
                </Card>
              )}
            </motion.div>
          )}

          {/* Drawing / Interpreting / Result — unified layout */}
          {(state === 'drawing' || state === 'revealing' || state === 'interpreting' || state === 'result') && (
            <motion.div
              key="divination-flow"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Question */}
              <motion.div layout className="rounded-2xl bg-[#0D1E3C] border border-[#D4AF37]/20 shadow-lg overflow-hidden">
                <div className="px-6 pt-5 pb-4 flex items-center gap-3 border-b border-white/10">
                  <Sparkles className="h-5 w-5 text-[#D4AF37]" />
                  <h3 className="text-lg font-bold text-[#F5ECC8] tracking-wide">
                    {t('divination.yourQuestion')}
                  </h3>
                </div>
                <div className="px-6 py-5">
                  <p className="text-lg text-white/90 leading-relaxed">{question || result?.question}</p>
                </div>
              </motion.div>

              {/* Cards area */}
              <motion.div layout>
                {state !== 'result' ? (
                  <CardDeck
                    drawnCards={drawnCards.length > 0 ? drawnCards : drawCards()}
                    isDrawing={state === 'drawing'}
                    onDrawComplete={handleDrawComplete}
                  />
                ) : result && (
                  <div className="rounded-2xl bg-[#0D1E3C] border border-[#D4AF37]/20 shadow-lg overflow-hidden">
                    <div className="px-6 pt-5 pb-4 flex items-center gap-3 border-b border-white/10">
                      <Sparkles className="h-5 w-5 text-[#D4AF37]" />
                      <h3 className="text-lg font-bold text-[#F5ECC8] tracking-wide">
                        {t('divination.drawnCards')}
                      </h3>
                    </div>
                    <div className="p-4 md:p-6">
                      <div className="flex items-center justify-center gap-4 md:gap-8">
                        {result.drawnCards.map((d) => (
                          <div
                            key={d.card.id}
                            className="relative rounded-2xl overflow-hidden border-2 border-yellow-400/50 shadow-xl w-40 md:w-52 h-80"
                          >
                            <div className={cn('absolute inset-0 bg-gradient-to-br', d.card.gradient)} />
                            <img
                              src={d.card.image}
                              alt=""
                              className="absolute inset-0 w-full h-full object-cover"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                            />
                            <div className="absolute inset-0 bg-black/30" />
                            <div className="absolute inset-0 flex flex-col items-center justify-center p-4">
                              <span className="px-3 py-1 text-xs font-medium rounded-full bg-yellow-400/20 text-yellow-400 mb-4">
                                {{ main: language === 'zh' ? '主星' : 'Main Star', auxiliary: language === 'zh' ? '辅星' : 'Support Star', stage: language === 'zh' ? '十二长生' : 'Life Stage' }[d.card.layer]}
                              </span>
                              <p className="text-2xl font-bold text-white text-center drop-shadow-lg mb-3">
                                {language === 'zh' ? d.card.nameZh : d.card.nameEn}
                              </p>
                              <span className={cn(
                                'px-4 py-1.5 text-sm font-medium rounded-full',
                                d.isReversed
                                  ? 'bg-red-500/20 text-red-400'
                                  : 'bg-emerald-500/20 text-emerald-400'
                              )}>
                                {d.isReversed
                                  ? (language === 'zh' ? '逆位' : 'Reversed')
                                  : (language === 'zh' ? '正位' : 'Upright')}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>

              {/* Interpreting loader */}
              <AnimatePresence>
                {state === 'interpreting' && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="flex flex-col items-center gap-4 py-8"
                  >
                    <Loader2 className="h-12 w-12 text-yellow-400 animate-spin" />
                    <p className="text-white text-lg">
                      {t('divination.interpreting')}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* AI Interpretation — slides in */}
              <AnimatePresence>
                {state === 'result' && result && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5 }}
                    className="space-y-6"
                  >
                    <div className="rounded-2xl bg-[#0D1E3C] border border-[#D4AF37]/20 shadow-lg overflow-hidden">
                      <div className="px-6 pt-5 pb-4 flex items-center gap-3 border-b border-white/10">
                        <Sparkles className="h-5 w-5 text-[#D4AF37] animate-pulse" />
                        <h3 className="text-lg font-bold text-[#F5ECC8] tracking-wide">
                          {t('divination.interpretation')}
                        </h3>
                      </div>
                      <div className="px-6 py-5">
                        <p className="text-gray-200 whitespace-pre-wrap leading-relaxed text-base font-display">
                          {result.interpretation}
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-center gap-4">
                      <Button variant="secondary" onClick={() => navigate('/')}>
                        {t('nav.back')}
                      </Button>
                      <Button variant="secondary" onClick={() => setShareModalOpen(true)}>
                        <Share2 className="h-5 w-5 mr-2" />
                        {t('referral.share')}
                      </Button>
                      <Button variant="accent" onClick={resetDivination}>
                        <Sparkles className="h-5 w-5 mr-2" />
                        {t('divination.drawAgain')}
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <ShareModal open={shareModalOpen} onOpenChange={setShareModalOpen} />
    </div>
  )
}
