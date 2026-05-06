import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { ArrowLeft, CreditCard, Sparkles, Check, Loader2, Zap } from 'lucide-react'
import { RECHARGE_PACKAGES } from '@/lib/utils'

declare global {
  interface Window {
    Paddle?: {
      Initialize: (config: { token: string; environment?: string }) => void
      Checkout: {
        open: (config: {
          transactionId: string
          settings: {
            displayMode: string
            theme: string
            locale: string
            successUrl: string
          }
        }) => void
      }
    }
  }
}

export default function RechargePage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user, profile, refreshProfile } = useAuth()
  const { language, t } = useLanguage()

  const [loading, setLoading] = useState(false)
  const [paddleLoaded, setPaddleLoaded] = useState(false)
  const success = searchParams.get('success') === 'true'

  useEffect(() => {
    if (!user) {
      navigate('/auth?mode=login')
      return
    }

    // Load Paddle.js
    loadPaddle()

    // Refresh profile to get latest credits
    refreshProfile()

    // Handle success
    if (success) {
      toast.success(
        language === 'zh' ? '支付成功！' : 'Payment successful!'
      )
      navigate('/recharge', { replace: true })
    }
  }, [user, success])

  const loadPaddle = async () => {
    try {
      // Get Paddle client token from backend
      const { data, error } = await supabase.functions.invoke('payment-checkout', {
        body: { action: 'getToken' },
      })

      if (error || !data?.clientToken) {
        console.error('Failed to get Paddle token:', error)
        return
      }

      // Load Paddle.js script
      const script = document.createElement('script')
      script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js'
      script.async = true
      script.onload = () => {
        if (window.Paddle) {
          window.Paddle.Initialize({
            token: data.clientToken,
            environment: import.meta.env.PROD ? 'production' : 'sandbox',
          })
          setPaddleLoaded(true)
        }
      }
      document.body.appendChild(script)
    } catch (error) {
      console.error('Error loading Paddle:', error)
    }
  }

  const handleCheckout = async (pkg: typeof RECHARGE_PACKAGES[0]) => {
    if (!user || !window.Paddle) {
      toast.error('Payment system not ready')
      return
    }

    setLoading(true)

    try {
      // Create checkout session
      const { data, error } = await supabase.functions.invoke('payment-checkout', {
        body: {
          action: 'createCheckout',
          packageId: pkg.id,
          userId: user.id,
        },
      })

      if (error || !data?.transactionId) {
        throw new Error(error?.message || 'Failed to create checkout')
      }

      // Open Paddle checkout
      window.Paddle.Checkout.open({
        transactionId: data.transactionId,
        settings: {
          displayMode: 'overlay',
          theme: 'dark',
          locale: language === 'zh' ? 'zh-Hans' : 'en',
          successUrl: `${window.location.origin}/recharge?success=true`,
        },
      })
    } catch (error) {
      console.error('Checkout error:', error)
      toast.error(
        language === 'zh' ? '支付发起失败' : 'Failed to initiate payment'
      )
    } finally {
      setLoading(false)
    }
  }

  if (!user) {
    return null
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="container mx-auto max-w-5xl">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/profile')}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold text-white">{t('recharge.title')}</h1>
          <div className="ml-auto flex items-center gap-2 px-3 py-1 rounded-full bg-yellow-400/20 border border-yellow-400/30">
            <CreditCard className="h-4 w-4 text-yellow-400" />
            <span className="text-sm font-medium text-yellow-400">
              {profile?.credits || 0}
            </span>
          </div>
        </div>

        {/* Subtitle */}
        <p className="text-center text-gray-400 mb-8">
          {t('recharge.subtitle')}
        </p>

        {/* Packages */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {RECHARGE_PACKAGES.map((pkg, index) => (
            <motion.div
              key={pkg.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
            >
              <Card
                className={`relative h-full transition-all hover:scale-105 ${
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
                    <span className="text-gray-500 text-sm">
                      {t('recharge.perMonth')}
                    </span>
                  </div>

                  <div className={`text-3xl font-bold mb-2 ${
                    pkg.popular ? 'text-gray-900' : 'text-white'
                  }`}>
                    {pkg.credits}
                    <span className="text-sm font-normal ml-1">
                      {t('recharge.credits')}
                    </span>
                  </div>

                  {pkg.bonus > 0 && (
                    <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-green-100 text-green-700 text-sm font-medium mb-4">
                      <Zap className="h-3 w-3" />
                      +{pkg.bonus} {t('recharge.bonus')}
                    </div>
                  )}

                  <Button
                    variant={pkg.popular ? 'accent' : 'secondary'}
                    className="w-full mt-4"
                    onClick={() => handleCheckout(pkg)}
                    disabled={loading || !paddleLoaded}
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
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

        {/* Features */}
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
                ? '支付完成后积分立即到账'
                : 'Credits added immediately after payment'}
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
                ? '由Paddle提供安全的支付服务'
                : 'Powered by Paddle for secure payments'}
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

        {/* Support */}
        <p className="text-center text-gray-500 text-sm mt-8">
          {language === 'zh'
            ? '支付问题？请联系 support@ziwei-divination.com'
            : 'Payment issues? Contact support@ziwei-divination.com'}
        </p>
      </div>
    </div>
  )
}
