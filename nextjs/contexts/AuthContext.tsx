'use client'

import { createContext, useContext, useState, useEffect, useLayoutEffect, useRef, ReactNode, Suspense } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { User, Session, AuthChangeEvent } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { referralApi } from '@/api'
import { useLanguage } from '@/contexts/LanguageContext'
import { onAuthError } from '@/api'
import { captureReferralFromUrl, clearRefCookie, safeAuthRedirect } from '@/lib/referral'
import { authConfig } from '@/lib/auth-config'
import type { AppProfile } from '@/types/profile'
import { affiliateAttributionEnabled, captureAffiliateFromUrl, prepareAffiliateSignup, bindStoredAffiliate, clearAffiliateRegistration } from '@/lib/affiliate-referral'
import { readCachedSession } from '@/lib/auth-session-cache'

// useLayoutEffect causes a server warning; fall back to useEffect on SSR
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

const PROFILE_CACHE_KEY = (id: string) => `app-profile-${id}`

function readCachedProfile(userId: string): AppProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_KEY(userId))
    return raw ? (JSON.parse(raw) as AppProfile) : null
  } catch { return null }
}

function writeCachedProfile(userId: string, profile: AppProfile): void {
  try {
    localStorage.setItem(PROFILE_CACHE_KEY(userId), JSON.stringify(profile))
  } catch { /* storage full or unavailable */ }
}

function clearCachedProfile(userId: string): void {
  try { localStorage.removeItem(PROFILE_CACHE_KEY(userId)) } catch { /* ignore */ }
}

export type { BaseProfile, AppProfile, Profile } from '@/types/profile'
export type ProfileStatus = 'idle' | 'loading' | 'ready' | 'error'

interface AuthContextType {
  user: User | null
  session: Session | null
  profile: AppProfile | null
  profileStatus: ProfileStatus
  loading: boolean
  isAdmin: boolean
  signUp: (email: string, password: string, fullName?: string, affiliateCode?: string) => Promise<{ needsVerification: boolean }>
  signIn: (email: string, password: string) => Promise<void>
  signInWithOAuth: (provider: string, redirectPath?: string, affiliateCode?: string) => Promise<void>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  verifyOtp: (email: string, token: string) => Promise<void>
  resendOtp: (email: string) => Promise<void>
  updateProfile: (updates: Partial<AppProfile>) => Promise<void>
  updateProfileLocal: (updates: Partial<AppProfile>) => void
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function AffiliateLandingCapture({ userId, loading }: { userId: string | null; loading: boolean }) {
  const params = useSearchParams()
  const pathname = usePathname()
  useEffect(() => {
    if (!loading && !userId) void captureAffiliateFromUrl()
  }, [params, pathname, userId, loading])
  return null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = createClient()
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<AppProfile | null>(null)
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>('idle')
  const [loading, setLoading] = useState(true)
  const { t, language } = useLanguage()
  // Ref tracks current profile value inside async callbacks without stale closures
  const profileRef = useRef<AppProfile | null>(null)
  const profileRequestRef = useRef(0)
  const activeUserIdRef = useRef<string | null>(null)

  // Keep ref in sync with state
  useEffect(() => { profileRef.current = profile }, [profile])

  // Bootstrap from localStorage cache synchronously before first paint,
  // so the user never sees a loading flash when they have a valid session.
  useIsomorphicLayoutEffect(() => {
    const cached = readCachedSession()
    if (!cached) return
    activeUserIdRef.current = cached.user.id
    setProfileStatus('loading')
    setUser(cached.user)
    setSession(cached.session)
    const cachedProfile = readCachedProfile(cached.user.id)
    if (cachedProfile) {
      setProfile(cachedProfile)
      profileRef.current = cachedProfile
    }
    setLoading(false)
  }, [])

  const checkNewReferrals = async (userId: string) => {
    try {
      const cacheKey = `wf_ref_rewarded_count_${userId}`
      const { data, error } = await referralApi.getReferralStats()
      if (error || !data) return
      const currentCount = data.completed_referrals
      if (activeUserIdRef.current !== userId) return
      const cachedStr = localStorage.getItem(cacheKey)

      if (cachedStr === null) {
        // First login: cache current count without toasting
        localStorage.setItem(cacheKey, String(currentCount))
        return
      }

      const cachedCount = parseInt(cachedStr, 10)
      if (currentCount > cachedCount) {
        toast.success(t('referral.friendJoined'))
        localStorage.setItem(cacheKey, String(currentCount))
      }
    } catch {
      // Non-critical: silently ignore
    }
  }

  const fetchProfile = async (userId: string): Promise<AppProfile | null> => {
    try {
      const { data, error } = await supabase
        .from(authConfig.profileTable as 'profiles')
        .select(authConfig.profileFields)
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Error fetching profile:', error)
        return null
      }

      return data as unknown as AppProfile
    } catch (error) {
      console.error('Error fetching profile:', error)
      return null
    }
  }

  const createProfile = async (user: User): Promise<AppProfile | null> => {
    try {
      const { data, error } = await supabase
        .from(authConfig.profileTable as 'profiles')
        .insert({
          id: user.id,
          email: user.email || '',
          full_name: user.user_metadata?.full_name || user.user_metadata?.name || null,
          credits: 0,
          language: 'zh',
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating profile:', error)
        return null
      }

      return data as unknown as AppProfile
    } catch (error) {
      console.error('Error creating profile:', error)
      return null
    }
  }

  const refreshProfile = async () => {
    const userId = user?.id
    if (!userId) return

    const requestId = ++profileRequestRef.current
    const newProfile = await fetchProfile(userId)
    if (newProfile && requestId === profileRequestRef.current && activeUserIdRef.current === userId && userId === newProfile.id) {
      setProfile(newProfile)
      profileRef.current = newProfile
      writeCachedProfile(userId, newProfile)
    }
  }

  useEffect(() => {
    let profileFetchId = 0

    // Loads profile in the background — called without await so setUser flushes
    // immediately and navigation triggers before the DB round-trip completes.
    const loadProfile = async (user: User, accessToken: string) => {
      const currentFetchId = ++profileFetchId
      setProfileStatus('loading')
      let userProfile = await fetchProfile(user.id)
      if (activeUserIdRef.current !== user.id) return
      if (!userProfile) userProfile = await createProfile(user)
      if (activeUserIdRef.current !== user.id) return
      let profileError = !userProfile
      if (user.email_confirmed_at && userProfile) {
        // Failure is non-critical; the server rejects existing-account attribution.
        await bindStoredAffiliate(accessToken)
        if (activeUserIdRef.current !== user.id) return
        try {
          await authConfig.onNewUser?.(user.id, userProfile)
        } catch (error) {
          console.error('Error binding referral:', error)
          profileError = true
        }
        if (activeUserIdRef.current !== user.id) return
        const { error: trialError } = await supabase.rpc('claim_signup_trial')
        if (activeUserIdRef.current !== user.id) return
        if (trialError && !trialError.message.includes('Verified account required')) {
          console.error('Error claiming signup trial:', trialError)
          profileError = true
        }
        if (!trialError) {
          const refreshedProfile = await fetchProfile(user.id)
          if (refreshedProfile) userProfile = refreshedProfile
          else profileError = true
        }
      }
      if (currentFetchId === profileFetchId && activeUserIdRef.current === user.id) {
        setProfile(userProfile)
        setProfileStatus(profileError ? 'error' : 'ready')
        profileRef.current = userProfile
        if (userProfile) {
          writeCachedProfile(user.id, userProfile)
          checkNewReferrals(user.id)
        }
      }
    }

    // Synchronous — setUser/setLoading flush in their own batch so the
    // AuthPage useEffect fires (and navigates) before profile loading finishes.
    const handleSession = (session: Session | null, event?: AuthChangeEvent) => {
      const nextUserId = session?.user.id || null
      if (activeUserIdRef.current !== nextUserId) {
        activeUserIdRef.current = nextUserId
        profileRequestRef.current++
        profileFetchId++
      }
      setSession(session)
      setUser(session?.user || null)
      setLoading(false)

      if (session?.user) {
        // Token refresh — skip re-fetching if we already have this user's profile.
        if (event === 'TOKEN_REFRESHED' && profileRef.current?.id === session.user.id) {
          return
        }
        loadProfile(session.user, session.access_token)
      } else {
        setProfile(null)
        profileRef.current = null
        setProfileStatus('idle')
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      handleSession(session)
    }).catch(() => {
      setLoading(false)
      setProfileStatus('error')
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      handleSession(session, event)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!user?.id) return
    const onFocus = async () => {
      if (affiliateAttributionEnabled) {
        try {
          const { data: { session: currentSession } } = await supabase.auth.getSession()
          if (currentSession?.user.id === user.id) await bindStoredAffiliate(currentSession.access_token)
        } catch { /* Attribution retries must not block existing profile/referral refresh. */ }
      }
      if (profileRef.current?.id === user.id) {
        try { await authConfig.onNewUser?.(user.id, profileRef.current) }
        catch (error) { console.error('Error binding referral:', error) }
      }
      await refreshProfile()
      await checkNewReferrals(user.id)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [user?.id])

  useEffect(() => {
    return onAuthError(() => {
      signOut()
    })
  }, [])

  const signUp = async (email: string, password: string, fullName?: string, affiliateCode?: string): Promise<{ needsVerification: boolean }> => {
    try {
      const affiliateIntent = await prepareAffiliateSignup(affiliateCode, language)
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            invite_code: captureReferralFromUrl() || undefined,
            affiliate_intent: affiliateIntent || undefined,
          },
        },
      })

      if (error) {
        toast.error(error.message)
        throw error
      }

      if (data.user && !data.session) {
        toast.success(t('toast.otpSent'))
        return { needsVerification: true }
      }

      if (data.user && data.session) {
        toast.success(t('toast.registrationSuccess'))
        return { needsVerification: false }
      }
      // data.user is null — Supabase hides whether the email exists (enumeration protection).
      // Show the OTP screen regardless; if no email arrives the user can go back and sign in.
      toast.success(t('toast.otpSent'))
      return { needsVerification: true }
    } catch (error: any) {
      console.error('Sign up error:', error)
      throw error
    }
  }

  const verifyOtp = async (email: string, token: string) => {
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token,
        type: 'signup',
      })

      if (error) {
        toast.error(error.message)
        throw error
      }

      if (data.user && data.session) {
        toast.success(t('toast.verifySuccess'))
      }
    } catch (error: any) {
      console.error('Verify OTP error:', error)
      throw error
    }
  }

  const resendOtp = async (email: string) => {
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
      })

      if (error) {
        toast.error(error.message)
        throw error
      }

      toast.success(t('toast.otpResent'))
    } catch (error: any) {
      console.error('Resend OTP error:', error)
      throw error
    }
  }

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        toast.error(error.message)
        throw error
      }

      toast.success(t('toast.loginSuccess'))
    } catch (error: any) {
      if (error?.message?.includes('Failed to fetch') || error?.message?.includes('fetch')) {
        toast.error(t('toast.networkError'))
      }
      console.error('Sign in error:', error)
      throw error
    }
  }

  const signInWithOAuth = async (provider: string, redirectPath?: string, affiliateCode?: string) => {
    try {
      captureReferralFromUrl()
      await prepareAffiliateSignup(affiliateCode, language)
      redirectPath = safeAuthRedirect(redirectPath)
      const callbackUrl = redirectPath && redirectPath !== '/'
        ? `${window.location.origin}/auth/callback?redirect=${encodeURIComponent(redirectPath)}`
        : `${window.location.origin}/auth/callback`
      const { error } = await supabase.auth.signInWithOAuth({
        provider: provider as 'google' | 'apple' | 'facebook' | 'x',
        options: {
          redirectTo: callbackUrl,
        },
      })

      if (error) {
        toast.error(error.message)
        throw error
      }
    } catch (error: any) {
      if (error?.message?.includes('Failed to fetch') || error?.message?.includes('fetch')) {
        toast.error(t('toast.networkError'))
      }
      console.error('OAuth sign in error:', error)
      throw error
    }
  }

  const signOut = async () => {
    const userId = user?.id
    activeUserIdRef.current = null
    profileRequestRef.current++
    setUser(null)
    setSession(null)
    setProfile(null)
    setProfileStatus('idle')
    profileRef.current = null

    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
        localStorage.removeItem(key)
      }
    })
    if (userId) {
      clearCachedProfile(userId)
      localStorage.removeItem(`wf_ref_rewarded_count_${userId}`)
    }
    clearRefCookie()
    clearAffiliateRegistration()
    localStorage.removeItem('language')

    toast.success(t('toast.logoutSuccess'))

    // Fire-and-forget: local state is already cleared; no need to block on network
    supabase.auth.signOut().catch((error) => {
      console.error('Sign out error:', error)
    })
  }

  const resetPassword = async (email: string) => {
    try {
      const resetPath = '/auth/reset-password'
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?redirect=${encodeURIComponent(resetPath)}`,
      })

      if (error) {
        toast.error(error.message)
        throw error
      }

      toast.success(t('toast.resetPasswordSent'))
    } catch (error) {
      console.error('Reset password error:', error)
      throw error
    }
  }

  const updateProfile = async (updates: Partial<AppProfile>) => {
    if (!user) return

    try {
      const { error } = await supabase
        .from(authConfig.profileTable as 'profiles')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .update(updates as any)
        .eq('id', user.id)

      if (error) {
        toast.error(error.message)
        throw error
      }

      await refreshProfile()
      toast.success(t('toast.profileUpdated'))
    } catch (error) {
      console.error('Update profile error:', error)
      throw error
    }
  }

  const updateProfileLocal = (updates: Partial<AppProfile>) => {
    setProfile(prev => prev ? { ...prev, ...updates } : null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        profileStatus,
        loading,
        isAdmin: profile?.role === 'admin',
        signUp,
        signIn,
        signInWithOAuth,
        signOut,
        resetPassword,
        verifyOtp,
        resendOtp,
        updateProfile,
        updateProfileLocal,
        refreshProfile,
      }}
    >
      {affiliateAttributionEnabled && <Suspense fallback={null}><AffiliateLandingCapture userId={user?.id || null} loading={loading} /></Suspense>}
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
