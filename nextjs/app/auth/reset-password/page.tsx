'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, Lock, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLanguage } from '@/contexts/LanguageContext'
import { createClient } from '@/lib/supabase/client'

export default function ResetPasswordPage() {
  const router = useRouter()
  const { t } = useLanguage()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isChecking, setIsChecking] = useState(true)
  const [isValidSession, setIsValidSession] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    let active = true

    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (active) {
        setIsValidSession(Boolean(session))
        setIsChecking(false)
      }
    }

    checkSession()
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) {
        setIsValidSession(true)
        setIsChecking(false)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (password.length < 6) {
      toast.error(t('auth.passwordMinLength'))
      return
    }
    if (password !== confirmPassword) {
      toast.error(t('auth.passwordsDoNotMatch'))
      return
    }

    setIsLoading(true)
    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({ password })

    if (error) {
      setIsLoading(false)
      toast.error(error.message)
      return
    }

    const { error: signOutError } = await supabase.auth.signOut({ scope: 'global' })
    if (signOutError) {
      // The password is already updated. At minimum, remove the recovery
      // session from this browser so it cannot bypass the next login attempt.
      await supabase.auth.signOut({ scope: 'local' })
    }

    setIsLoading(false)
    toast.success(t('auth.passwordUpdated'))
    router.replace('/auth?mode=login')
  }

  return (
    <div className="min-h-[calc(100vh-200px)] flex items-center justify-center py-12 px-4">
      <Card className="w-full max-w-md bg-gray-900/80 border-purple-500/20">
        <CardContent className="pt-6 space-y-6">
          <div className="text-center">
            <Sparkles className="h-10 w-10 text-yellow-400 mx-auto mb-3" />
            <h1 className="text-2xl font-bold text-white">{t('auth.setNewPassword')}</h1>
          </div>

          {isChecking ? (
            <p className="text-center text-gray-400">{t('common.loading')}</p>
          ) : !isValidSession ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-gray-400">{t('auth.invalidResetLink')}</p>
              <Button className="w-full" onClick={() => router.replace('/auth?mode=login')}>
                {t('auth.backToLogin')}
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">{t('auth.password')}</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                  <Input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-new-password">{t('auth.confirmPassword')}</Label>
                <Input
                  id="confirm-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>

              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? t('common.loading') : t('auth.updatePassword')}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
