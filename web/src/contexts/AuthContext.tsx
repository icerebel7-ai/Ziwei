import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { getRefCookie, clearRefCookie } from '@/lib/referral'
import { useLanguage } from '@/contexts/LanguageContext'
import { onAuthError, referralApi } from '@/api'

interface Profile {
  id: string
  email: string
  full_name: string | null
  credits: number
  language: 'zh' | 'en'
  role: 'user' | 'admin'
  daily_fortune_claimed_at: string | null
  invite_code: string | null
  invited_by: string | null
  created_at: string
}

interface AuthContextType {
  user: User | null
  session: Session | null
  profile: Profile | null
  loading: boolean
  isAdmin: boolean
  signUp: (email: string, password: string, fullName?: string) => Promise<{ needsVerification: boolean }>
  signIn: (email: string, password: string) => Promise<void>
  signInWithOAuth: (provider: 'google' | 'apple' | 'facebook') => Promise<void>
  signOut: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  verifyOtp: (email: string, token: string) => Promise<void>
  resendOtp: (email: string) => Promise<void>
  updateProfile: (updates: Partial<Profile>) => Promise<void>
  refreshProfile: () => Promise<void>
  deductCredits: (amount: number) => Promise<boolean>
  addCredits: (amount: number) => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const { t } = useLanguage()

  const fetchProfile = async (userId: string): Promise<Profile | null> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Error fetching profile:', error)
        return null
      }

      return data as Profile
    } catch (error) {
      console.error('Error fetching profile:', error)
      return null
    }
  }

  const createProfile = async (user: User): Promise<Profile | null> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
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

      return data as Profile
    } catch (error) {
      console.error('Error creating profile:', error)
      return null
    }
  }

  const refreshProfile = async () => {
    if (!user) return
    
    const newProfile = await fetchProfile(user.id)
    if (newProfile) {
      setProfile(newProfile)
    }
  }

  useEffect(() => {
    let profileFetchId = 0

    const handleSession = async (session: Session | null) => {
      setSession(session)
      setUser(session?.user || null)
      setLoading(false)

      if (session?.user) {
        const currentFetchId = ++profileFetchId
        let userProfile = await fetchProfile(session.user.id)

        if (!userProfile) {
          userProfile = await createProfile(session.user)
        }

        if (currentFetchId === profileFetchId) {
          setProfile(userProfile)

          // Bind referral for first-time users: trigger creates the profile at signUp
          // time so createProfile is bypassed; we handle binding here on first session.
          if (userProfile && !userProfile.invited_by) {
            const refCode = getRefCookie()
            if (refCode) {
              referralApi.completeReferral(refCode).then(() => clearRefCookie()).catch(() => {})
            }
          }
        }
      } else {
        setProfile(null)
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      handleSession(session)
    }).catch(() => {
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    return onAuthError(() => {
      signOut()
    })
  }, [])

  const signUp = async (email: string, password: string, fullName?: string): Promise<{ needsVerification: boolean }> => {

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          },
        },
      })

      if (error) {
        toast.error(error.message)
        throw error
      }

      if (data.user && !data.session) {
        // Email confirmation is enabled - user needs to verify OTP
        toast.success(t('toast.otpSent'))
        return { needsVerification: true }
      }

      if (data.user && data.session) {
        // Email confirmation is disabled - user is auto-logged in
        toast.success(t('toast.registrationSuccess'))
      }
      return { needsVerification: false }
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

  const signInWithOAuth = async (provider: 'google' | 'apple' | 'facebook') => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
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
    // Clear local state immediately for instant UI feedback
    setUser(null)
    setSession(null)
    setProfile(null)

    // Clear persisted session from localStorage to prevent restore on refresh
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
        localStorage.removeItem(key)
      }
    })
    localStorage.removeItem('language')

    toast.success(t('toast.logoutSuccess'))

    try {
      await supabase.auth.signOut()
    } catch (error) {
      console.error('Sign out error:', error)
    }
  }

  const resetPassword = async (email: string) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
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

  const updateProfile = async (updates: Partial<Profile>) => {
    if (!user) return

    try {
      const { error } = await supabase
        .from('profiles')
        .update(updates)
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

  const deductCredits = async (amount: number): Promise<boolean> => {
    if (!profile || profile.credits < amount) {
      toast.error(t('toast.insufficientCredits'))
      return false
    }

    try {
      const { error } = await supabase
        .from('profiles')
        .update({ credits: profile.credits - amount })
        .eq('id', user!.id)

      if (error) {
        toast.error(error.message)
        return false
      }

      setProfile({ ...profile, credits: profile.credits - amount })
      return true
    } catch (error) {
      console.error('Deduct credits error:', error)
      return false
    }
  }

  const addCredits = async (amount: number) => {
    if (!user || !profile) return

    try {
      const { error } = await supabase
        .from('profiles')
        .update({ credits: profile.credits + amount })
        .eq('id', user.id)

      if (error) {
        toast.error(error.message)
        throw error
      }

      setProfile({ ...profile, credits: profile.credits + amount })
      toast.success(`+${amount} ${t('toast.creditsAdded')}`)
    } catch (error) {
      console.error('Add credits error:', error)
      throw error
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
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
        refreshProfile,
        deductCredits,
        addCredits,
      }}
    >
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
