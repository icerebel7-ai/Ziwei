'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import CardDeck from '@/components/CardDeck'
import ShareModal from '@/components/ShareModal'
import InterpretationMarkdown from '@/components/InterpretationMarkdown'
import { drawCards, buildStarInput, type DrawnCard } from '@/lib/cards-data'
import { divinationApi } from '@/api'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Sparkles, Loader2, AlertCircle, CreditCard, Share2 } from 'lucide-react'
import { CREDITS_PER_DIVINATION, cn } from '@/lib/utils'

type DivinationState = 'input' | 'drawing' | 'revealing' | 'interpreting' | 'result'

interface DivinationResult {
  id: string
  question: string
  drawnCards: DrawnCard[]
  interpretation: string
  followUp: {
    intro: string
    questions: string[]
    actionLabel: string
    creditsRequired: number
  }
}

export default function DivinationPage() {
  const router = useRouter()
  const { user, profile, refreshProfile } = useAuth()
  const { language, t } = useLanguage()

  const [state, setState] = useState<DivinationState>('input')
  const [drawnCards, setDrawnCards] = useState<DrawnCard[]>([])
  const [result, setResult] = useState<DivinationResult | null>(null)
  const [question, setQuestion] = useState('')
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const drawFlowStartedRef = useRef(false)

  const { register, handleSubmit, formState: { errors }, watch } = useForm<{ question: string }>()
  const questionValue = watch('question', '')

  useEffect(() => {
    if (!user) {
      router.push('/auth?mode=login&redirect=/divination')
    }
  }, [user, router])

  const onSubmit = async (data: { question: string }) => {
    if (!user || !profile) return

    if (profile.credits < CREDITS_PER_DIVINATION) {
      toast.error(t('divination.insufficientCredits'))
      router.push('/recharge')
      return
    }

    if (drawFlowStartedRef.current) return
    drawFlowStartedRef.current = true

    setQuestion(data.question)
    const cards = drawCards()
    setDrawnCards(cards)
    setState('drawing')

    await new Promise((resolve) => setTimeout(resolve, 2500))

    setState('revealing')
  }

  const handleDrawComplete = async () => {
    if (!user || !question) return

    setState('interpreting')

    try {
      const star = buildStarInput(drawnCards)

      const { data, error } = await divinationApi.drawDivination(question, star)

      if (error || !data) throw new Error(error?.message || 'Divination failed')

      await refreshProfile()

      setResult({
        id: data.id,
        question,
        drawnCards,
        interpretation: data.interpretation,
        followUp: {
          intro: data.follow_up.intro,
          questions: data.follow_up.questions,
          actionLabel: data.follow_up.action_label,
          creditsRequired: data.follow_up.credits_required,
        },
      })

      setState('result')
      toast.success(t('toast.divinationComplete'))
    } catch (error) {
      console.error('Divination error:', error)
      toast.error(t('toast.divinationFailed'))
      drawFlowStartedRef.current = false
      setDrawnCards([])
      setState('input')
    }
  }

  const resetDivination = () => {
    setState('input')
    setDrawnCards([])
    setResult(null)
    setQuestion('')
    drawFlowStartedRef.current = false
  }

  const handleFollowUpQuestion = async (followUpQuestion: string) => {
    if (!profile) return

    if (profile.credits < CREDITS_PER_DIVINATION) {
      toast.error(t('divination.insufficientCredits'))
      router.push('/recharge')
      return
    }

    drawFlowStartedRef.current = true
    setQuestion(followUpQuestion)
    setResult(null)
    setDrawnCards(drawCards())
    setState('drawing')

    await new Promise((resolve) => setTimeout(resolve, 2500))
    setState('revealing')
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
            onClick={() => router.push('/')}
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
                      onClick={() => router.push('/recharge')}
                    >
                      {t('divination.goToRecharge')}
                    </Button>
                  </CardContent>
                </Card>
              )}
            </motion.div>
          )}

          {(state === 'drawing' || state === 'revealing' || state === 'interpreting' || state === 'result') && (
            <motion.div
              key="divination-flow"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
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

              <motion.div layout>
                {state !== 'result' ? (
                  <CardDeck
                    drawnCards={drawnCards}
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
                        <InterpretationMarkdown content={result.interpretation} />
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#0D1E3C] border border-[#D4AF37]/20 shadow-lg overflow-hidden">
                      <div className="px-6 pt-5 pb-4 border-b border-white/10">
                        <h3 className="text-lg font-bold text-[#F5ECC8] tracking-wide">
                          {result.followUp.actionLabel}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-white/70">
                          {result.followUp.intro}
                        </p>
                      </div>
                      <div className="p-4 md:p-6 space-y-3">
                        {result.followUp.questions.map((followUpQuestion) => (
                          <Button
                            key={followUpQuestion}
                            type="button"
                            variant="outline"
                            className="min-h-12 h-auto w-full justify-between gap-4 whitespace-normal px-4 py-3 text-left leading-relaxed"
                            onClick={() => handleFollowUpQuestion(followUpQuestion)}
                          >
                            <span>{followUpQuestion}</span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" />
                          </Button>
                        ))}
                        <p className="pt-1 text-center text-xs text-white/50">
                          {language === 'zh'
                            ? `选择一个问题将重新抽牌并消耗${result.followUp.creditsRequired}积分`
                            : `Choose a question to draw again for ${result.followUp.creditsRequired} credits`}
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-center gap-4">
                      <Button variant="secondary" onClick={() => router.push('/')}>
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
      <ShareModal open={shareModalOpen} onOpenChange={setShareModalOpen} result={result ? {
        id: result.id, question: result.question, interpretation: result.interpretation,
        cards: result.drawnCards.map(drawn => `${drawn.card.id}:${drawn.isReversed ? 'reversed' : 'upright'}`),
      } : null} />
    </div>
  )
}
