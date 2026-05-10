import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import  CardDeck  from '@/components/CardDeck'
import { getRandomCards, type Card as CardType } from '@/lib/cards-data'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { ArrowLeft, Sparkles, Loader2, AlertCircle, CreditCard } from 'lucide-react'
import { CREDITS_PER_DIVINATION } from '@/lib/utils'

type DivinationState = 'input' | 'drawing' | 'interpreting' | 'result'

interface DivinationResult {
  id: string
  question: string
  cards: CardType[]
  interpretation: string
}

export default function DivinationPage() {
  const navigate = useNavigate()
  const { user, profile, deductCredits, refreshProfile } = useAuth()
  const { language, t } = useLanguage()

  const [state, setState] = useState<DivinationState>('input')
  const [drawnCards, setDrawnCards] = useState<CardType[]>([])
  const [result, setResult] = useState<DivinationResult | null>(null)
  const [question, setQuestion] = useState('')

  const { register, handleSubmit, formState: { errors }, watch } = useForm<{ question: string }>()
  const questionValue = watch('question', '')

  // Redirect if not logged in
  useEffect(() => {
    if (!user) {
      navigate('/auth?mode=login')
    }
  }, [user, navigate])

  const onSubmit = async (data: { question: string }) => {
    if (!user || !profile) return

    // Check credits
    if (profile.credits < CREDITS_PER_DIVINATION) {
      toast.error(t('divination.insufficientCredits'))
      navigate('/recharge')
      return
    }

    setQuestion(data.question)
    setState('drawing')

    // Simulate drawing animation
    await new Promise((resolve) => setTimeout(resolve, 2500))

    // Draw cards
    const cards = getRandomCards(3)
    setDrawnCards(cards)
  }

  const handleDrawComplete = async () => {
    if (!user || !question) return

    setState('interpreting')

    try {
      // Call the divination API
      const { data, error } = await supabase.functions.invoke('divination-draw', {
        body: {
          question,
          cardIds: drawnCards.map((c) => c.id),
        },
      })

      if (error) throw error

      // Deduct credits
      const success = await deductCredits(CREDITS_PER_DIVINATION)
      if (!success) {
        toast.error('Failed to deduct credits')
        return
      }

      // Save to history
      await supabase.from('divinations').insert({
        user_id: user.id,
        question,
        cards: drawnCards.map((c) => c.id),
        interpretation: data.interpretation,
      })

      // Refresh profile
      await refreshProfile()

      setResult({
        id: data.id || Date.now().toString(),
        question,
        cards: drawnCards,
        interpretation: data.interpretation,
      })

      setState('result')
      toast.success(language === 'zh' ? '占卜完成' : 'Divination complete')
    } catch (error) {
      console.error('Divination error:', error)
      toast.error(language === 'zh' ? '解读失败，请重试' : 'Interpretation failed, please try again')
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

          {/* Drawing State */}
          {(state === 'drawing' || state === 'interpreting') && (
            <motion.div
              key="drawing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Question Display */}
              <Card className="bg-gray-900/80 border-purple-500/20">
                <CardContent className="p-4">
                  <p className="text-gray-400 text-sm">{t('divination.yourQuestion')}</p>
                  <p className="text-white text-lg mt-1">{question}</p>
                </CardContent>
              </Card>

              {/* Card Deck */}
              <CardDeck
                cards={drawnCards.length > 0 ? drawnCards : getRandomCards(3)}
                isDrawing={state === 'drawing'}
                onDrawComplete={handleDrawComplete}
              />

              {/* Interpreting State */}
              {state === 'interpreting' && (
                <div className="flex flex-col items-center gap-4 py-8">
                  <Loader2 className="h-12 w-12 text-yellow-400 animate-spin" />
                  <p className="text-white text-lg">
                    {t('divination.interpreting')}
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {/* Result State */}
          {state === 'result' && result && (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Question & Cards */}
              <div className="grid md:grid-cols-2 gap-6">
                {/* Question */}
                <Card className="bg-gray-900/80 border-purple-500/20">
                  <CardHeader>
                    <CardTitle className="text-white text-lg">
                      {t('divination.yourQuestion')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-gray-300">{result.question}</p>
                  </CardContent>
                </Card>

                {/* Cards Summary */}
                <Card className="bg-gradient-to-br from-yellow-50 to-orange-50 border-yellow-400/30">
                  <CardHeader>
                    <CardTitle className="text-gray-900 text-lg">
                      {t('divination.drawnCards')}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex gap-2">
                      {result.cards.map((card) => (
                        <div
                          key={card.id}
                          className="flex-1 text-center p-2 rounded-lg bg-white/50"
                        >
                          <span className="text-2xl mb-1 block">
                            {card.element === 'fire' ? '🔥' :
                             card.element === 'earth' ? '🏔️' :
                             card.element === 'metal' ? '⚔️' :
                             card.element === 'water' ? '💧' : '🌳'}
                          </span>
                          <p className="text-sm font-medium text-gray-900">
                            {language === 'zh' ? card.nameZh : card.nameEn}
                          </p>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Interpretation */}
              <Card className="bg-gradient-to-br from-yellow-50 to-orange-50 border-yellow-400/30">
                <CardHeader>
                  <CardTitle className="text-gray-900 flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-yellow-500" />
                    {t('divination.interpretation')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="prose prose-invert max-w-none">
                    <p className="text-gray-800 whitespace-pre-wrap leading-relaxed">
                      {result.interpretation}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* Actions */}
              <div className="flex justify-center gap-4">
                <Button variant="secondary" onClick={() => navigate('/')}>
                  {t('nav.back')}
                </Button>
                <Button variant="accent" onClick={resetDivination}>
                  <Sparkles className="h-5 w-5 mr-2" />
                  {t('divination.drawAgain')}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
