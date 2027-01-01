'use client'

import { affiliateText } from '@/i18n'
import { useRef, useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { toast } from 'sonner'
import { ArrowLeft, CreditCard, Sparkles, Check, Loader2, RefreshCw, TriangleAlert, Zap } from 'lucide-react'
import { offerVersion } from '@/lib/checkoutTerms'
import { RECHARGE_PACKAGES } from '@/lib/utils'
import RefundOrders from './RefundOrders'
import CreditUsage from './CreditUsage'
import { paymentApi } from '@/api'
import { usePaymentReconciliation } from '@/hooks/usePaymentReconciliation'
import { recordAnalyticsEvent } from '@/lib/analytics/events'

export default function RechargePage() {
  const router = useRouter()
  const { user, profile, loading: authLoading, refreshProfile, updateProfileLocal } = useAuth()
  const { language, t } = useLanguage()

  const [loadingPackageId, setLoadingPackageId] = useState<string | null>(null)
  const [accepted, setAccepted] = useState<string | null>(null)
  const [termsChanged, setTermsChanged] = useState(false)
  const confirmationKey = (pkg: typeof RECHARGE_PACKAGES[0]) => `${user?.id}/${offerVersion(pkg)}`
  const checkoutAttempt = useRef<{ packageId: string; id: string } | null>(null)

  useEffect(() => {
    if (authLoading) return
    if (!user) {
      router.replace('/auth?mode=login&redirect=/recharge')
      return
    }

    refreshProfile()
  }, [user, authLoading])

  useEffect(() => {
    if (user) void recordAnalyticsEvent('recharge_view', '/recharge')
  }, [user?.id])

  const reconciliation = usePaymentReconciliation({
    userId: user?.id || '',
    language,
    updateProfileLocal,
  })

  const handleCheckout = async (pkg: typeof RECHARGE_PACKAGES[0]) => {
    if (!user) {
      toast.error(t('toast.paymentNotReady'))
      return
    }

    if (accepted !== confirmationKey(pkg)) return
    setLoadingPackageId(pkg.id)

    try {
      if (!checkoutAttempt.current || checkoutAttempt.current.packageId !== pkg.id) {
        checkoutAttempt.current = { packageId: pkg.id, id: crypto.randomUUID() }
      }
      const { data, error } = await paymentApi.createCheckout(pkg.id, checkoutAttempt.current.id, offerVersion(pkg))
      if (error?.code === 'TERMS_CHANGED') {
        checkoutAttempt.current = null
        setAccepted(null)
        setTermsChanged(true)
        setLoadingPackageId(null)
        return
      }
      if (error || !data?.checkoutUrl) throw new Error(error?.message || 'Failed to create checkout')
      window.location.assign(data.checkoutUrl)
    } catch (error) {
      console.error('Checkout error:', error)
      toast.error(error instanceof Error ? error.message : t('toast.paymentFailed'))
      setLoadingPackageId(null)
    }
  }

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4" role="status" aria-live="polite">
        <div className="flex items-center gap-3 rounded-xl border border-purple-500/20 bg-gray-900/80 px-5 py-4 text-gray-300">
          <Loader2 className="h-5 w-5 animate-spin text-purple-400" aria-hidden="true" />
          <span>{affiliateText(language === 'zh', 'restoringYourAccount')}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="container mx-auto max-w-6xl">
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.push('/profile')}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold text-white">{t('recharge.title')}</h1>
          <div className="ml-auto flex items-center gap-2 px-3 py-1 rounded-full bg-yellow-400/20 border border-yellow-400/30">
            <CreditCard className="h-4 w-4 text-yellow-400" />
            <span className="text-sm font-medium text-yellow-400">
              {profile?.credits ?? 0}
            </span>
          </div>
        </div>

        <p className="text-center text-gray-400 mb-8">
          {affiliateText(language === 'zh', 'eachFullReadingUses10Credits')}
        </p>

        <RefundOrders key={'refund-' + user.id} zh={language === 'zh'} refreshProfile={refreshProfile} />
        <CreditUsage key={user.id} userId={user.id} zh={language === 'zh'} />

        {reconciliation.state !== 'idle' && (
          <div
            className="mb-8 flex flex-col gap-3 rounded-xl border border-yellow-400/30 bg-yellow-400/10 p-4 text-sm text-yellow-100 sm:flex-row sm:items-center sm:justify-between"
            role="status"
            aria-atomic="true"
          >
            <div className="flex items-start gap-3">
              {reconciliation.state === 'checking' || reconciliation.state === 'paid_syncing' ? (
                <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin" />
              ) : (
                <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
              )}
              <div>
                <p className="font-medium">
                  {reconciliation.state === 'checking'
                    ? affiliateText(language === 'zh', 'confirmingPayment')
                    : reconciliation.state === 'paid_syncing'
                      ? affiliateText(language === 'zh', 'paymentReceivedAddingCredits')
                    : reconciliation.state === 'failed'
                      ? affiliateText(language === 'zh', 'thisPaymentWasNotCompleted')
                      : affiliateText(language === 'zh', 'paymentConfirmationIsTakingLonger')}
                </p>
                <p className="mt-1 text-yellow-100/70">
                  {reconciliation.offline
                    ? affiliateText(language === 'zh', 'youAreOfflineConfirmationWillResume')
                    : reconciliation.state === 'delayed'
                    ? affiliateText(language === 'zh', 'confirmationIsTakingLongerDoNot')
                    : affiliateText(language === 'zh', 'youCanContinueUsingThisPage')}
                </p>
              </div>
            </div>
            {reconciliation.paymentId && reconciliation.state === 'delayed' && (
              <Button variant="secondary" className="min-h-11 shrink-0" onClick={reconciliation.retry}>
                <RefreshCw className="mr-2 h-4 w-4" />
                {affiliateText(language === 'zh', 'checkAgain')}
              </Button>
            )}
          </div>
        )}

        {termsChanged && (
          <p role="alert" className="mb-6 text-center text-yellow-300">
            {affiliateText(language === 'zh', 'theOfferOrTermsChangedPlease')}
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
          {RECHARGE_PACKAGES.map((pkg, index) => (
            <motion.div
              key={pkg.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
            >
              <Card
                className={`relative h-full transition-all md:hover:scale-[1.02] ${
                  pkg.popular
                    ? 'bg-gradient-to-br from-yellow-50 to-orange-50 border-yellow-400/50 ring-2 ring-yellow-400/50'
                    : 'bg-gray-900/80 border-purple-500/20 hover:border-purple-500/40'
                }`}
              >
                {pkg.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="px-3 py-1 text-xs font-medium rounded-full bg-gradient-to-r from-yellow-400 to-orange-500 text-black">
                      {t('recharge.popular')}
                    </span>
                  </div>
                )}
                <CardContent className="p-6 text-center">
                  <h3 className={`text-xl font-bold mb-2 ${
                    pkg.popular ? 'text-gray-900' : 'text-white'
                  }`}>
                    {pkg.label[language === 'zh' ? 'zh' : 'en']}
                  </h3>

                  <div className="my-6">
                    <span className={`text-4xl font-bold ${
                      pkg.popular ? 'text-gray-900' : 'text-yellow-400'
                    }`}>
                      ${pkg.price}
                    </span>
                  </div>

                  <div className={`text-3xl font-bold mb-2 ${
                    pkg.popular ? 'text-gray-900' : 'text-white'
                  }`}>
                    {pkg.credits / 10}
                    <span className="text-sm font-normal ml-1">
                      {affiliateText(language === 'zh', 'readings')}
                    </span>
                  </div>

                  <p className={`text-sm ${pkg.popular ? 'text-gray-600' : 'text-gray-400'}`}>
                    {affiliateText(language === 'zh', 'about')} ${(pkg.price / (pkg.credits / 10)).toFixed(2)}
                  </p>

                  <div className={`mt-4 text-left text-sm ${pkg.popular ? 'text-gray-800' : 'text-gray-200'}`}>
                    <p>
                      <a className="underline" href="/terms" target="_blank" rel="noopener">{affiliateText(language === 'zh', 'termsOfService')}</a>
                      {' · '}
                      <a className="underline" href="/refund" target="_blank" rel="noopener">{affiliateText(language === 'zh', 'refundPolicy')}</a>
                    </p>
                    <label className="flex min-h-11 items-center gap-2 py-2">
                      <input type="checkbox" className="size-5 shrink-0"
                        disabled={loadingPackageId !== null}
                        checked={accepted === confirmationKey(pkg)}
                        onChange={event => {
                          setAccepted(event.target.checked ? confirmationKey(pkg) : null)
                          checkoutAttempt.current = null
                        }}
                      />
                      {affiliateText(language === 'zh', 'confirmCreditPurchase', pkg.credits)}
                    </label>
                  </div>

                  <Button
                    variant={pkg.popular ? 'accent' : 'secondary'}
                    className="w-full mt-4"
                    onClick={() => handleCheckout(pkg)}
                    disabled={accepted !== confirmationKey(pkg) || loadingPackageId !== null || reconciliation.paymentId !== null}
                    aria-busy={loadingPackageId === pkg.id}
                  >
                    {loadingPackageId === pkg.id ? (
                      <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{affiliateText(language === 'zh', 'openingCheckout')}</>
                    ) : (
                      <>
                        <CreditCard className="h-4 w-4 mr-2" />
                        {t('recharge.checkout')}
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="text-center">
            <div className="inline-flex p-3 rounded-full bg-purple-500/20 mb-3">
              <Sparkles className="h-6 w-6 text-purple-400" />
            </div>
            <h4 className="text-white font-medium mb-1">
              {affiliateText(language === 'zh', 'instantCredit')}
            </h4>
            <p className="text-gray-400 text-sm">
              {affiliateText(language === 'zh', 'creditsAreAddedAfterPaymentConfirmation')}
            </p>
          </div>
          <div className="text-center">
            <div className="inline-flex p-3 rounded-full bg-yellow-500/20 mb-3">
              <Check className="h-6 w-6 text-yellow-400" />
            </div>
            <h4 className="text-white font-medium mb-1">
              {affiliateText(language === 'zh', 'securePayment')}
            </h4>
            <p className="text-gray-400 text-sm">
              {affiliateText(language === 'zh', 'hostedSecurelyByDodoPayments')}
            </p>
          </div>
          <div className="text-center">
            <div className="inline-flex p-3 rounded-full bg-green-500/20 mb-3">
              <Zap className="h-6 w-6 text-green-400" />
            </div>
            <h4 className="text-white font-medium mb-1">
              {affiliateText(language === 'zh', 'permanentCredits')}
            </h4>
            <p className="text-gray-400 text-sm">
              {affiliateText(language === 'zh', 'creditsNeverExpireUseAnytime')}
            </p>
          </div>
        </div>

        <p className="text-center text-gray-500 text-sm mt-8">
          {affiliateText(language === 'zh', 'paymentIssuesContactWhatsfateYeahNet')}
        </p>

      </div>
    </div>
  )
}
