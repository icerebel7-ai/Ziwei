'use client'
import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { safeAuthRedirect } from '@/lib/referral'
import { createClient } from '@/lib/supabase/client'
import { pauseDivinationDraft } from '@/lib/divination-draft'

function AuthCallbackContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()

  useEffect(() => {
    const redirectTo = safeAuthRedirect(searchParams.get('redirect'))
    const oauthFailed = Boolean(searchParams.get('error'))
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user || oauthFailed) pauseDivinationDraft()
      router.replace(user && !oauthFailed ? redirectTo : `/auth?mode=login&redirect=${encodeURIComponent(redirectTo)}${oauthFailed ? '&error=oauth_failed' : ''}`)
    }).catch(() => {
      pauseDivinationDraft()
      router.replace(`/auth?mode=login&redirect=${encodeURIComponent(redirectTo)}&error=oauth_failed`)
    })
  }, [])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent" />
    </div>
  )
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent" />
      </div>
    }>
      <AuthCallbackContent />
    </Suspense>
  )
}
