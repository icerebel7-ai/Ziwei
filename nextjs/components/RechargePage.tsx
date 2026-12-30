'use client'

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
          <span>{language === 'zh' ? '正在恢复账户状态…' : 'Restoring your account…'}</span>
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
          {language === 'zh'
            ? '每次完整占卜消耗 10 积分，积分永久有效'
            : 'Each full reading uses 10 credits. Credits never expire.'}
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
                    ? (language === 'zh' ? '正在确认支付结果' : 'Confirming payment')
                    : reconciliation.state === 'paid_syncing'
                      ? (language === 'zh' ? '付款成功，积分正在入账' : 'Payment received, adding credits')
                    : reconciliation.state === 'failed'
                      ? (language === 'zh' ? '这笔支付未完成' : 'This payment was not completed')
                      : (language === 'zh' ? '支付确认时间较长' : 'Payment confirmation is taking longer')}
                </p>
                <p className="mt-1 text-yellow-100/70">
                  {reconciliation.offline
                    ? (language === 'zh' ? '当前网络不可用，联网后会自动继续确认。' : 'You are offline. Confirmation will resume automatically.')
                    : reconciliation.state === 'delayed'
                    ? (language === 'zh' ? '确认时间较长，无需重复付款；系统仍会自动更新。' : 'Confirmation is taking longer. Do not pay again; updates will continue automatically.')
                    : (language === 'zh' ? '你可以继续浏览当前页面。' : 'You can continue using this page.')}
                </p>
              </div>
            </div>
            {reconciliation.paymentId && reconciliation.state === 'delayed' && (
              <Button variant="secondary" className="min-h-11 shrink-0" onClick={reconciliation.retry}>
                <RefreshCw className="mr-2 h-4 w-4" />
                {language === 'zh' ? '再次检查' : 'Check again'}
              </Button>
            )}
          </div>
        )}

        {termsChanged && (
          <p role="alert" className="mb-6 text-center text-yellow-300">
            {language === 'zh' ? '套餐或条款已更新，请刷新页面并重新确认。' : 'The offer or terms changed. Please refresh and confirm again.'}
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
                      {language === 'zh' ? '次占卜' : 'readings'}
                    </span>
                  </div>

                  <p className={`text-sm ${pkg.popular ? 'text-gray-600' : 'text-gray-400'}`}>
                    {language === 'zh' ? '每次约' : 'About'} ${(pkg.price / (pkg.credits / 10)).toFixed(2)}
                  </p>

                  <div className={`mt-4 text-left text-sm ${pkg.popular ? 'text-gray-800' : 'text-gray-200'}`}>
                    <p>
                      <a className="underline" href="/terms" target="_blank" rel="noopener">{language === 'zh' ? '服务条款' : 'Terms of Service'}</a>
                      {' · '}
                      <a className="underline" href="/refund" target="_blank" rel="noopener">{language === 'zh' ? '退款政策' : 'Refund Policy'}</a>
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
                      {language === 'zh'
                        ? `我确认购买 ${pkg.credits} 积分并同意以上条款和退款政策。`
                        : `I confirm this ${pkg.credits}-credit purchase and agree to the terms and refund policy.`}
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
                      <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{language === 'zh' ? '正在跳转支付' : 'Opening checkout'}</>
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
              {language === 'zh' ? '即时到账' : 'Instant Credit'}
            </h4>
            <p className="text-gray-400 text-sm">
              {language === 'zh'
                ? '支付成功并确认后积分自动到账'
                : 'Credits are added after payment confirmation'}
            </p>
          </div>
          <div className="text-center">
            <div className="inline-flex p-3 rounded-full bg-yellow-500/20 mb-3">
              <Check className="h-6 w-6 text-yellow-400" />
            </div>
            <h4 className="text-white font-medium mb-1">
              {language === 'zh' ? '安全支付' : 'Secure Payment'}
            </h4>
            <p className="text-gray-400 text-sm">
              {language === 'zh'
                ? '由 Dodo Payments 提供托管支付服务'
                : 'Hosted securely by Dodo Payments'}
            </p>
          </div>
          <div className="text-center">
            <div className="inline-flex p-3 rounded-full bg-green-500/20 mb-3">
              <Zap className="h-6 w-6 text-green-400" />
            </div>
            <h4 className="text-white font-medium mb-1">
              {language === 'zh' ? '永久有效' : 'Permanent Credits'}
            </h4>
            <p className="text-gray-400 text-sm">
              {language === 'zh'
                ? '积分永不过期，可随时使用'
                : 'Credits never expire, use anytime'}
            </p>
          </div>
        </div>

        <p className="text-center text-gray-500 text-sm mt-8">
          {language === 'zh'
            ? '支付问题？请联系 whatsfate@yeah.net'
            : 'Payment issues? Contact whatsfate@yeah.net'}
        </p>

      </div>
    </div>
  )
}
