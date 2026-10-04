'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import CardDeck from '@/components/CardDeck'
import ShareModal from '@/components/ShareModal'
import InterpretationMarkdown from '@/components/InterpretationMarkdown'
import { drawCards, buildStarInput, type DrawnCard } from '@/lib/cards-data'
import { divinationApi } from '@/api'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Sparkles, Loader2, AlertCircle, CreditCard, Share2 } from 'lucide-react'
import { CREDITS_PER_DIVINATION, cn } from '@/lib/utils'
import { clearDivinationDraft, pauseDivinationDraft, readDivinationDraft, saveDivinationDraft, setDivinationDraftPending } from '@/lib/divination-draft'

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
  const { user, profile, profileStatus, loading: authLoading, signInWithOAuth, refreshProfile } = useAuth()
  const { language, t } = useLanguage()

  const [state, setState] = useState<DivinationState>('input')
  const [drawnCards, setDrawnCards] = useState<DrawnCard[]>([])
  const [result, setResult] = useState<DivinationResult | null>(null)
  const [question, setQuestion] = useState('')
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [oauthLoading, setOauthLoading] = useState(false)
  const [draftRestored, setDraftRestored] = useState(false)
  const [resumePending, setResumePending] = useState(false)
  const [hasUnfinishedDraw, setHasUnfinishedDraw] = useState(false)
  const drawFlowStartedRef = useRef(false)
  const requestStartedRef = useRef(false)
  const requestIdRef = useRef<string | null>(null)
  const authNavigationRef = useRef(false)

  const { register, handleSubmit, setValue, reset, formState: { errors }, watch } = useForm<{ question: string }>()
  const questionValue = watch('question', '')
  const questionField = register('question', { required: true, minLength: 5, maxLength: 500 })

  useEffect(() => {
    const draft = readDivinationDraft()
    if (draft?.question) {
      setValue('question', draft.question)
      setResumePending(draft.pendingAuth)
      setHasUnfinishedDraw(Boolean(draft.requestId && draft.cards?.length === 3))
    }
    setDraftRestored(true)
  }, [setValue])

  useEffect(() => {
    if (!draftRestored || authLoading || !user) return
    const draft = readDivinationDraft()
    if (draft?.ownerUserId && draft.ownerUserId !== user.id) {
      clearDivinationDraft()
      reset({ question: '' })
      setResumePending(false)
      setHasUnfinishedDraw(false)
    }
  }, [draftRestored, authLoading, user, reset])

  const beginDraw = useCallback(async (nextQuestion: string, fresh = false) => {
    if (!user || drawFlowStartedRef.current) return
    const draft = readDivinationDraft()
    const canReuse = !fresh && draft?.question === nextQuestion && (!draft.ownerUserId || draft.ownerUserId === user.id)
    const cards = canReuse && draft?.cards?.length === 3 ? draft.cards : drawCards()
    const requestId = canReuse && draft?.requestId ? draft.requestId : crypto.randomUUID()

    if (!saveDivinationDraft({ question: nextQuestion, pendingAuth: false, requestId, cards, ownerUserId: user.id })) {
      toast.error(language === 'zh' ? '浏览器无法保存本次占卜，请检查存储设置后重试。' : 'Your browser could not save this reading. Check storage settings and retry.')
      return
    }
    drawFlowStartedRef.current = true
    requestStartedRef.current = false
    requestIdRef.current = requestId
    setResumePending(false)
    setHasUnfinishedDraw(false)
    setQuestion(nextQuestion)
    setResult(null)
    setDrawnCards(cards)
    setState('drawing')

    await new Promise((resolve) => setTimeout(resolve, 2500))
    setState('revealing')
  }, [user, language])

  useEffect(() => {
    if (!draftRestored || !resumePending || !user || profileStatus !== 'ready' || profile?.id !== user.id) return
    const draft = readDivinationDraft()
    if (!draft?.pendingAuth || !draft.question) return
    if (draft.ownerUserId && draft.ownerUserId !== user.id) {
      clearDivinationDraft()
      reset({ question: '' })
      setResumePending(false)
      return
    }
    if (!user.email_confirmed_at) return
    const canRecover = Boolean(draft.requestId && draft.cards?.length === 3 && draft.ownerUserId === user.id)
    if (profile.credits < CREDITS_PER_DIVINATION && !canRecover) {
      setDivinationDraftPending(draft.question, false)
      setResumePending(false)
      toast.error(language === 'zh' ? '问题已保存，充值后返回占卜页继续。' : 'Your question is saved. Return after adding credits.')
      router.push('/recharge')
      return
    }
    void beginDraw(draft.question)
  }, [draftRestored, resumePending, user, profileStatus, profile, router, beginDraw, reset])

  const onSubmit = async (data: { question: string }) => {
    if (drawFlowStartedRef.current || authLoading) return
    if (!user) {
      if (!setDivinationDraftPending(data.question, false)) {
        toast.error(language === 'zh' ? '浏览器无法保存问题，请检查存储设置后重试。' : 'Your browser could not save your question. Check storage settings and retry.')
        return
      }
      setAuthOpen(true)
      return
    }
    if (profileStatus === 'error') return
    if (profileStatus !== 'ready' || profile?.id !== user.id) {
      if (!setDivinationDraftPending(data.question, true)) {
        toast.error(language === 'zh' ? '浏览器无法保存问题，请检查存储设置后重试。' : 'Your browser could not save your question. Check storage settings and retry.')
        return
      }
      setResumePending(true)
      return
    }
    if (!user.email_confirmed_at) {
      if (!setDivinationDraftPending(data.question, true)) {
        toast.error(language === 'zh' ? '浏览器无法保存问题，请检查存储设置后重试。' : 'Your browser could not save your question. Check storage settings and retry.')
        return
      }
      setResumePending(true)
      return
    }
    const draft = readDivinationDraft()
    const canRecover = Boolean(draft?.question === data.question && draft.requestId && draft.cards?.length === 3 && draft.ownerUserId === user.id)
    if (profile.credits < CREDITS_PER_DIVINATION && !canRecover) {
      setDivinationDraftPending(data.question, false)
      toast.error(language === 'zh' ? '积分不足。问题已保存，充值后返回占卜页继续。' : 'Not enough credits. Your question is saved for later.')
      router.push('/recharge')
      return
    }
    await beginDraw(data.question)
  }

  const handleDrawComplete = async () => {
    if (!user || !question || requestStartedRef.current) return
    requestStartedRef.current = true

    setState('interpreting')

    try {
      const star = buildStarInput(drawnCards)

      const { data, error } = await divinationApi.drawDivination(question, star, requestIdRef.current || undefined)

      if (error?.status === 402) {
        toast.error(t('divination.insufficientCredits'))
        drawFlowStartedRef.current = false
        requestStartedRef.current = false
        setHasUnfinishedDraw(true)
        setState('input')
        router.push('/recharge')
        return
      }
      if (error || !data) throw new Error(error?.message || 'Divination failed')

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
      clearDivinationDraft()
      setHasUnfinishedDraw(false)
      toast.success(t('toast.divinationComplete'))
      try { await refreshProfile() } catch (error) { console.error('Could not refresh credits:', error) }
    } catch (error) {
      console.error('Divination error:', error)
      toast.error(t('toast.divinationFailed'))
      drawFlowStartedRef.current = false
      requestStartedRef.current = false
      setHasUnfinishedDraw(true)
      setDrawnCards([])
      setState('input')
    }
  }

  const resetDivination = () => {
    setState('input')
    setDrawnCards([])
    setResult(null)
    setQuestion('')
    reset({ question: '' })
    clearDivinationDraft()
    setHasUnfinishedDraw(false)
    drawFlowStartedRef.current = false
    requestStartedRef.current = false
    requestIdRef.current = null
  }

  const handleFollowUpQuestion = async (followUpQuestion: string) => {
    if (!profile) return

    if (profile.credits < CREDITS_PER_DIVINATION) {
      toast.error(t('divination.insufficientCredits'))
      router.push('/recharge')
      return
    }

    await beginDraw(followUpQuestion, true)
  }

  const continueWithAuth = async (mode: 'google' | 'login' | 'register') => {
    if (authNavigationRef.current) return
    const draft = readDivinationDraft()
    if (!draft?.question) return
    if (!setDivinationDraftPending(draft.question, true)) {
      toast.error(language === 'zh' ? '浏览器无法保存问题，请检查存储设置后重试。' : 'Your browser could not save your question. Check storage settings and retry.')
      return
    }
    setResumePending(true)
    authNavigationRef.current = true
    if (mode === 'google') {
      setOauthLoading(true)
      try {
        await signInWithOAuth('google', '/divination')
      } catch {
        setDivinationDraftPending(draft.question, false)
        setResumePending(false)
        authNavigationRef.current = false
        setOauthLoading(false)
        toast.error(language === 'zh' ? 'Google 登录未完成，请重试。' : 'Google sign-in did not complete. Please try again.')
      }
      return
    }
    router.push(`/auth?mode=${mode}&redirect=/divination`)
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="container mx-auto max-w-4xl">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="icon"
            aria-label={language === 'zh' ? '返回首页' : 'Back to home'}
            onClick={() => router.push('/')}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold text-white">{t('divination.title')}</h1>
          {user && <div className="ml-auto flex items-center gap-2 px-3 py-1 rounded-full bg-yellow-400/20 border border-yellow-400/30">
            <CreditCard className="h-4 w-4 text-yellow-400" />
            <span className="text-sm font-medium text-yellow-400">
              {profileStatus === 'ready' ? profile?.credits ?? 0 : '…'}
            </span>
          </div>}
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
                        {...questionField}
                        id="divination-question"
                        aria-label={t('divination.selectQuestion')}
                        onChange={(event) => {
                          questionField.onChange(event)
                          const current = readDivinationDraft()
                          if (event.target.value !== current?.question) {
                            saveDivinationDraft({ question: event.target.value, pendingAuth: false })
                            setResumePending(false)
                            setHasUnfinishedDraw(false)
                          }
                        }}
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
                          {language === 'zh' ? '请输入 5 到 500 个字符的问题。' : 'Enter a question between 5 and 500 characters.'}
                        </p>
                      )}
                      <p className="text-gray-400 text-sm mt-2">
                        {t('divination.inputHint')}
                      </p>
                      <p className="text-gray-500 text-xs mt-1">
                        {questionValue?.length || 0} / 500
                      </p>
                    </div>

                    <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm text-gray-400">
                        {t('divination.costHint')}
                      </p>
                      <Button type="submit" variant="accent" size="lg" className="w-full sm:w-auto" disabled={authLoading || profileStatus === 'error' || drawFlowStartedRef.current}>
                        <Sparkles className="h-5 w-5 mr-2" />
                        {hasUnfinishedDraw ? (language === 'zh' ? '继续上次占卜' : 'Resume reading') : t('divination.drawButton')}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              {hasUnfinishedDraw && <p role="status" className="text-sm text-yellow-200">
                {language === 'zh' ? '上次占卜尚未确认结果。继续会使用同一次请求，不会重复扣费。' : 'Your last result is still being checked. Resuming uses the same request without another charge.'}
              </p>}

              {user && profileStatus === 'loading' && (
                <p role="status" className="text-sm text-gray-300">
                  {language === 'zh' ? '正在确认账号和积分，请稍候…' : 'Checking your account and credits…'}
                </p>
              )}
              {user && profileStatus === 'error' && (
                <Card className="bg-red-900/20 border-red-500/30">
                  <CardContent className="p-4 flex items-center justify-between gap-4">
                    <p className="text-sm text-red-200">{language === 'zh' ? '暂时无法确认账号积分，请重试。你的问题已保留。' : 'We could not check your credits. Your question is saved.'}</p>
                    <Button type="button" variant="outline" onClick={() => window.location.reload()}>{language === 'zh' ? '重试' : 'Retry'}</Button>
                  </CardContent>
                </Card>
              )}
              {user && !user.email_confirmed_at && (
                <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-yellow-200">
                  <span>{language === 'zh' ? '请先完成邮箱验证，验证后即可领取首次占卜积分。' : 'Verify your email to receive your first reading credits.'}</span>
                  {user.email && <Button type="button" variant="outline" onClick={() => router.push('/auth?mode=register&redirect=/divination')}>{language === 'zh' ? '输入或重发验证码' : 'Enter or resend code'}</Button>}
                </div>
              )}
              {user && !hasUnfinishedDraw && profileStatus === 'ready' && profile?.id === user.id && profile.credits < CREDITS_PER_DIVINATION && (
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
      <Dialog open={authOpen} onOpenChange={(open) => {
        setAuthOpen(open)
        if (!open && !authNavigationRef.current) {
          pauseDivinationDraft()
          setResumePending(false)
        }
      }}>
        <DialogContent
          closeLabel={language === 'zh' ? '关闭' : 'Close'}
          closeButtonClassName="flex h-11 w-11 items-center justify-center text-[#A7B4C9] hover:text-white"
          className="mx-4 w-[calc(100%-2rem)] max-w-[420px] overflow-hidden gap-0 border-[#D4AF37]/25"
          style={{ padding: 0, borderRadius: 20, background: 'radial-gradient(ellipse at 20% 0%, #1A2B48 0%, #0E182B 58%)', boxShadow: '0 28px 80px rgba(0, 0, 0, .55)' }}
        >
          <div className="border-b border-white/10 px-6 pb-5 pt-7 sm:px-8">
            <div className="mb-4 flex items-center gap-2 text-xs font-medium tracking-[0.16em] text-[#E2BD75]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {language === 'zh' ? '继续你的占卜' : 'CONTINUE YOUR READING'}
            </div>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-[26px] font-semibold leading-tight text-[#F7F2E8]">
                {language === 'zh' ? '你的问题已保存' : 'Your question is saved'}
              </DialogTitle>
              <DialogDescription className="mt-2 text-sm leading-6 text-[#AEBBD0]">
                {language === 'zh' ? '登录后，接着完成这次占卜。' : 'Sign in to continue your reading.'}
              </DialogDescription>
            </DialogHeader>
            <p className="mt-4 border-l-2 border-[#D4AF37]/70 pl-3 text-xs leading-5 text-[#C9D3E1]">
              {language === 'zh' ? '新用户验证邮箱后可领 10 积分，足够占卜一次。' : 'New members get 10 credits after email verification — enough for one reading.'}
            </p>
          </div>
          <div className="grid gap-3 px-6 pb-5 pt-5 sm:px-8">
            <Button type="button" variant="outline" className="h-12 w-full gap-3 rounded-xl border-white bg-white text-sm font-semibold text-[#14233B] shadow-none hover:bg-[#E9EDF4]" disabled={oauthLoading} onClick={() => void continueWithAuth('google')}>
              {oauthLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : (
                <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
              )}
              {language === 'zh' ? '使用 Google 继续' : 'Continue with Google'}
            </Button>
            <Button type="button" variant="outline" className="h-12 w-full rounded-xl border-[#56647D] bg-[#14233B] text-sm font-medium text-[#F7F2E8] hover:bg-[#1D3151]" disabled={oauthLoading} onClick={() => void continueWithAuth('register')}>
              {language === 'zh' ? '使用邮箱注册' : 'Sign up with email'}
            </Button>
          </div>
          <div className="flex min-h-14 items-center justify-center gap-1 border-t border-white/10 px-6 text-sm text-[#AEBBD0]">
            <span>{language === 'zh' ? '已有账号？' : 'Already have an account?'}</span>
            <button type="button" className="min-h-11 rounded px-2 font-medium text-[#E2BD75] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E2BD75]" disabled={oauthLoading} onClick={() => void continueWithAuth('login')}>
              {language === 'zh' ? '登录' : 'Sign in'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <ShareModal open={shareModalOpen} onOpenChange={setShareModalOpen} result={result ? {
        id: result.id, question: result.question, interpretation: result.interpretation,
        cards: result.drawnCards.map(drawn => `${drawn.card.id}:${drawn.isReversed ? 'reversed' : 'upright'}`),
      } : null} />
    </div>
  )
}
