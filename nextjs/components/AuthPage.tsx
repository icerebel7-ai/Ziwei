'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Sparkles, Mail, Lock, User, Eye, EyeOff, X, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { captureReferralFromUrl, normalizeInviteCode, safeAuthRedirect, setRefCookie } from '@/lib/referral'
import { referralApi } from '@/api'
import { pauseDivinationDraft } from '@/lib/divination-draft'
import { toast } from 'sonner'
import { affiliateAttributionEnabled } from '@/lib/affiliate-referral'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
})

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  confirmPassword: z.string().min(6),
  fullName: z.string().optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})

const forgotPasswordSchema = z.object({
  email: z.string().email(),
})

type LoginFormData = z.infer<typeof loginSchema>
type RegisterFormData = z.infer<typeof registerSchema>
type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>
const VERIFY_EMAIL_KEY = 'whatsfate-pending-verification-email'

export default function AuthPage() {
  const searchParams = useSearchParams()
  const mode = searchParams.get('mode') || 'login'
  const redirectTo = safeAuthRedirect(searchParams.get('redirect'))
  const router = useRouter()
  const { user, signIn, signUp, signInWithOAuth, resetPassword, verifyOtp, resendOtp } = useAuth()
  const { t, language } = useLanguage()
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null)
  const [otpCode, setOtpCode] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [resetEmailSent, setResetEmailSent] = useState(false)
  const [affiliateCode, setAffiliateCode] = useState('')
  const [hydrated, setHydrated] = useState(false)

  // Native submission must not run while React handlers are still loading.
  useEffect(() => { setHydrated(true) }, [])

  const isLogin = mode === 'login'

  useEffect(() => {
    if (mode !== 'register') return
    try {
      const email = sessionStorage.getItem(VERIFY_EMAIL_KEY)
      if (email) setPendingVerificationEmail(email)
    } catch { /* storage may be unavailable */ }
  }, [mode])

  useEffect(() => {
    if (!user) captureReferralFromUrl()
  }, [searchParams, user])

  useEffect(() => {
    const candidate = normalizeInviteCode(searchParams.get('ref'))
    if (!candidate || user) return
    let live = true
    referralApi.getInviterByCode(candidate).then(result => {
      if (live && result.data) setRefCookie(candidate)
    })
    return () => { live = false }
  }, [searchParams, user])

  // If returned from a failed OAuth flow, the URL may contain a `code` param
  // that Supabase SDK picks up and tries to exchange repeatedly. Strip it.
  useEffect(() => {
    if (searchParams.get('code') || searchParams.get('error')) {
      if (searchParams.get('error')) {
        pauseDivinationDraft()
        toast.error(language === 'zh' ? '登录未完成，请重试。占卜问题已保留。' : 'Sign-in did not complete. Your question is saved.')
      }
      const params = new URLSearchParams(searchParams.toString())
      params.delete('code')
      params.delete('error')
      params.delete('error_description')
      const clean = params.toString()
      router.replace(`/auth${clean ? `?${clean}` : ''}`)
    }
  }, [searchParams, router])

  const loginForm = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  })

  const registerForm = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      password: '',
      confirmPassword: '',
      fullName: '',
    },
  })

  const forgotPasswordForm = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  useEffect(() => {
    if (user && !user.email_confirmed_at && user.email) {
      setPendingVerificationEmail(user.email)
      return
    }
    if (user?.email_confirmed_at) {
      try { sessionStorage.removeItem(VERIFY_EMAIL_KEY) } catch { /* ignore */ }
      router.replace(redirectTo)
    }
  }, [user, router, redirectTo])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  const onLoginSubmit = async (data: LoginFormData) => {
    setIsLoading(true)
    try {
      await signIn(data.email, data.password)
      // Navigation is handled by the useEffect watching user state
    } catch (error) {
      console.error('Login error:', error)
      setIsLoading(false)
    }
  }

  const onRegisterSubmit = async (data: RegisterFormData) => {
    setIsLoading(true)
    try {
      const result = await signUp(data.email, data.password, data.fullName, affiliateCode)
      if (result.needsVerification) {
        setPendingVerificationEmail(data.email)
        try { sessionStorage.setItem(VERIFY_EMAIL_KEY, data.email) } catch { /* ignore */ }
        setResendCooldown(60)
      }
      setIsLoading(false)
    } catch (error) {
      console.error('Register error:', error)
      setIsLoading(false)
    }
  }

  const onForgotPasswordSubmit = async (data: ForgotPasswordFormData) => {
    setIsLoading(true)
    try {
      await resetPassword(data.email)
      setResetEmailSent(true)
    } catch (error) {
      console.error('Forgot password error:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerifyOtp = useCallback(async () => {
    if (!pendingVerificationEmail || !otpCode) return
    setIsLoading(true)
    try {
      await verifyOtp(pendingVerificationEmail, otpCode)
      try { sessionStorage.removeItem(VERIFY_EMAIL_KEY) } catch { /* ignore */ }
      // Navigation is handled by the useEffect watching user state
    } catch (error) {
      console.error('Verify error:', error)
      setIsLoading(false)
    }
  }, [pendingVerificationEmail, otpCode, verifyOtp])

  const handleResendOtp = useCallback(async () => {
    if (!pendingVerificationEmail || resendCooldown > 0) return
    try {
      await resendOtp(pendingVerificationEmail)
      setResendCooldown(60)
    } catch (error) {
      console.error('Resend error:', error)
    }
  }, [pendingVerificationEmail, resendCooldown, resendOtp])

  const handleOAuthLogin = async (provider: 'google' | 'apple' | 'facebook' | 'x') => {
    setIsLoading(true)
    try {
      await signInWithOAuth(provider, redirectTo, affiliateCode)
    } catch (error) {
      console.error('OAuth error:', error)
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-200px)] flex items-center justify-center py-12 px-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="p-4 rounded-full bg-gradient-to-br from-purple-600/20 to-indigo-600/20">
              <Sparkles className="h-12 w-12 text-yellow-400" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">
            {isLogin ? t('auth.login') : t('auth.register')}
          </h1>
          <p className="text-gray-400">
            {isLogin
              ? language === 'zh'
                ? '欢迎回来，开始探索命运'
                : 'Welcome back, start exploring destiny'
              : language === 'zh'
              ? '创建账号，开启占卜之旅'
              : 'Create account, start your divination journey'}
          </p>
        </div>

        {/* Card */}
        <Card className="bg-gray-900/80 border-purple-500/20">
          <CardContent className="pt-6">
            {/* Verification Code Step */}
            {showForgotPassword ? (
              <div className="space-y-6">
                <div className="text-center">
                  <h2 className="text-lg font-semibold text-white mb-2">
                    {t('auth.resetPassword')}
                  </h2>
                  <p className="text-sm text-gray-400">
                    {resetEmailSent ? t('auth.resetPasswordSent') : t('auth.resetPasswordDescription')}
                  </p>
                </div>

                {!resetEmailSent && (
                  <form method="post" onSubmit={forgotPasswordForm.handleSubmit(onForgotPasswordSubmit)} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="reset-email">{t('auth.email')}</Label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                        <Input
                          id="reset-email"
                          type="email"
                          autoComplete="email"
                          placeholder={t('auth.emailPlaceholder')}
                          className="pl-10"
                          {...forgotPasswordForm.register('email')}
                        />
                      </div>
                      {forgotPasswordForm.formState.errors.email && (
                        <p className="text-red-500 text-sm">
                          {forgotPasswordForm.formState.errors.email.message}
                        </p>
                      )}
                    </div>
                    <Button type="submit" className="w-full" disabled={!hydrated || isLoading}>
                      {isLoading ? t('common.loading') : t('auth.sendResetLink')}
                    </Button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPassword(false)
                    setResetEmailSent(false)
                  }}
                  className="w-full text-sm text-primary-400 hover:text-primary-300"
                >
                  {t('auth.backToLogin')}
                </button>
              </div>
            ) : pendingVerificationEmail ? (
              <div className="space-y-6">
                <div className="text-center">
                  <div className="flex justify-center mb-3">
                    <ShieldCheck className="h-10 w-10 text-green-400" />
                  </div>
                  <h2 className="text-lg font-semibold text-white mb-1">
                    {t('auth.verifyEmail')}
                  </h2>
                  <p className="text-sm text-gray-400">
                    {t('auth.verifyCodeSent')}
                  </p>
                  <p className="text-sm text-purple-300 mt-1">
                    {pendingVerificationEmail}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="otp-code">{t('auth.verifyCode')}</Label>
                  <Input
                    id="otp-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={8}
                    placeholder={t('auth.verifyCodePlaceholder')}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    className="text-center text-lg tracking-widest"
                  />
                </div>

                <Button
                  onClick={handleVerifyOtp}
                  className="w-full"
                  disabled={isLoading || !/^(?:[0-9]{6}|[0-9]{8})$/.test(otpCode)}
                >
                  {isLoading ? t('common.loading') : t('auth.verify')}
                </Button>

                <div className="flex items-center justify-between text-sm">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0}
                    className={cn(
                      'text-primary-400 hover:text-primary-300',
                      resendCooldown > 0 && 'text-gray-500 cursor-not-allowed hover:text-gray-500'
                    )}
                  >
                    {resendCooldown > 0
                      ? `${resendCooldown}${t('auth.resendCodeIn')}`
                      : t('auth.resendCode')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingVerificationEmail(null)
                      try { sessionStorage.removeItem(VERIFY_EMAIL_KEY) } catch { /* ignore */ }
                      setOtpCode('')
                    }}
                    className="text-gray-400 hover:text-white"
                  >
                    {t('auth.backToRegister')}
                  </button>
                </div>
              </div>
            ) : (
            <>
            {/* Tab Switch */}
            <div className="flex mb-6 bg-white/5 rounded-lg p-1">
              <button
                onClick={() => router.push(`/auth?mode=login${redirectTo !== '/' ? `&redirect=${encodeURIComponent(redirectTo)}` : ''}`)}
                className={cn(
                  'flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all',
                  isLogin
                    ? 'bg-white/10 text-white'
                    : 'text-gray-400 hover:text-white'
                )}
              >
                {t('auth.login')}
              </button>
              <button
                onClick={() => router.push(`/auth?mode=register${redirectTo !== '/' ? `&redirect=${encodeURIComponent(redirectTo)}` : ''}`)}
                className={cn(
                  'flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all',
                  !isLogin
                    ? 'bg-white/10 text-white'
                    : 'text-gray-400 hover:text-white'
                )}
              >
                {t('auth.register')}
              </button>
            </div>

            {affiliateAttributionEnabled && !isLogin && (
              <div className="space-y-2 mb-6">
                <Label htmlFor="affiliate-code">{language === 'zh' ? '达人推广码（选填）' : 'Partner code (optional)'}</Label>
                <Input id="affiliate-code" value={affiliateCode} onChange={event => setAffiliateCode(event.target.value)}
                  maxLength={64} autoComplete="off" disabled={!hydrated || isLoading} aria-describedby="affiliate-code-help" />
                <p id="affiliate-code-help" className="text-xs text-gray-400">
                  {language === 'zh' ? '适用于邮箱或社交账号注册；有效推广码优先于推广链接，不附带折扣。' : 'Applies to email or social sign-up. A valid code takes priority over a referral link and does not add a discount.'}
                </p>
              </div>
            )}

            {/* Social Login */}
            <div className="mb-6">
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-white/10" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-gray-900 px-2 text-gray-500">
                    {t('auth.orContinueWith')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-4">
                <Button
                  variant="outline"
                  onClick={() => handleOAuthLogin('google')}
                  disabled={!hydrated || isLoading}
                  className="border-white/20 hover:bg-white/10"
                >
                  <svg className="h-5 w-5 mr-2" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  Google
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleOAuthLogin('x')}
                  disabled={!hydrated || isLoading}
                  className="border-white/20 hover:bg-white/10"
                >
                  <X className="h-5 w-5 mr-2" />
                  X
                </Button>
              </div>
            </div>

            {/* Forms */}
            {isLogin ? (
              <form method="post" onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-email">{t('auth.email')}</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <Input
                      id="login-email"
                      type="email"
                      placeholder={t('auth.emailPlaceholder')}
                      className="pl-10"
                      {...loginForm.register('email')}
                    />
                  </div>
                  {loginForm.formState.errors.email && (
                    <p className="text-red-500 text-sm">
                      {loginForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password">{t('auth.password')}</Label>
                    <button
                      type="button"
                      onClick={() => {
                        forgotPasswordForm.setValue('email', loginForm.getValues('email'))
                        setShowForgotPassword(true)
                      }}
                      className="text-xs text-primary-400 hover:text-primary-300"
                    >
                      {t('auth.forgotPassword')}
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder={t('auth.passwordPlaceholder')}
                      className="pl-10 pr-10"
                      {...loginForm.register('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5" />
                      ) : (
                        <Eye className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="text-red-500 text-sm">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="remember"
                    className="rounded border-white/20 bg-white/5 text-primary-500 focus:ring-primary-500"
                  />
                  <Label htmlFor="remember" className="text-sm text-gray-400">
                    {t('auth.rememberMe')}
                  </Label>
                </div>

                <Button type="submit" className="w-full" disabled={!hydrated || isLoading}>
                  {isLoading ? t('common.loading') : t('auth.login')}
                </Button>
              </form>
            ) : (
              <form method="post" onSubmit={registerForm.handleSubmit(onRegisterSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="register-name">{t('auth.fullName')}</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <Input
                      id="register-name"
                      placeholder={t('auth.fullNamePlaceholder')}
                      className="pl-10"
                      {...registerForm.register('fullName')}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="register-email">{t('auth.email')}</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <Input
                      id="register-email"
                      type="email"
                      placeholder={t('auth.emailPlaceholder')}
                      className="pl-10"
                      {...registerForm.register('email')}
                    />
                  </div>
                  {registerForm.formState.errors.email && (
                    <p className="text-red-500 text-sm">
                      {registerForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="register-password">{t('auth.password')}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <Input
                      id="register-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder={t('auth.passwordRegisterPlaceholder')}
                      className="pl-10 pr-10"
                      {...registerForm.register('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5" />
                      ) : (
                        <Eye className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                  {registerForm.formState.errors.password && (
                    <p className="text-red-500 text-sm">
                      {registerForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="register-confirm">{t('auth.confirmPassword')}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <Input
                      id="register-confirm"
                      type={showPassword ? 'text' : 'password'}
                      placeholder={t('auth.confirmPasswordPlaceholder')}
                      className="pl-10"
                      {...registerForm.register('confirmPassword')}
                    />
                  </div>
                  {registerForm.formState.errors.confirmPassword && (
                    <p className="text-red-500 text-sm">
                      {registerForm.formState.errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={!hydrated || isLoading}>
                  {isLoading ? t('common.loading') : t('auth.register')}
                </Button>
              </form>
            )}
            </>
            )}
          </CardContent>
        </Card>

        {/* Switch Mode */}
        <p className="text-center mt-6 text-gray-400 text-sm">
          {isLogin ? t('auth.noAccount') : t('auth.hasAccount')}{' '}
          <button
            onClick={() => router.push(isLogin ? `/auth?mode=register${redirectTo !== '/' ? `&redirect=${encodeURIComponent(redirectTo)}` : ''}` : `/auth?mode=login${redirectTo !== '/' ? `&redirect=${encodeURIComponent(redirectTo)}` : ''}`)}
            className="text-primary-400 hover:text-primary-300 font-medium"
          >
            {isLogin ? t('auth.register') : t('auth.login')}
          </button>
        </p>
      </div>
    </div>
  )
}
