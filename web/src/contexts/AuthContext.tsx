import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

interface Profile {
  id: string
  email: string
  full_name: string | null
  credits: number
  language: 'zh' | 'en'
  role: 'user' | 'admin'
  daily_fortune_claimed_at: string | null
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
          credits: 100, // Welcome bonus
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
    const initAuth = async () => {
      try {
        const { data: { session: currentSession } } = await supabase.auth.getSession()

        if (currentSession?.user) {
          setSession(currentSession)
          setUser(currentSession.user)
          // Unblock rendering immediately after session is known
          setLoading(false)

          // Load profile in the background
          let userProfile = await fetchProfile(currentSession.user.id)

          // Create profile if doesn't exist (for OAuth users)
          if (!userProfile) {
            userProfile = await createProfile(currentSession.user)
          }

          if (userProfile) {
            setProfile(userProfile)
          }
        } else {
          setLoading(false)
        }
      } catch (error) {
        console.error('Error initializing auth:', error)
        setLoading(false)
      }
    }

    initAuth()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      setSession(session)
      setUser(session?.user || null)
      setLoading(false)

      if (session?.user) {
        let userProfile = await fetchProfile(session.user.id)

        if (!userProfile) {
          userProfile = await createProfile(session.user)
        }

        setProfile(userProfile)
      } else {
        setProfile(null)
      }
    })

    return () => {
      subscription.unsubscribe()
    }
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
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      })

      if (error) {
        toast.error(error.message)
        throw error
      }

      if (data.user && !data.session) {
        // Email confirmation is enabled - user needs to verify OTP
        toast.success('验证码已发送至您的邮箱，请查收。')
        return { needsVerification: true }
      }

      if (data.user && data.session) {
        // Email confirmation is disabled - user is auto-logged in
        await createProfile(data.user)
        toast.success('Registration successful!')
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
        await createProfile(data.user)
        toast.success('邮箱验证成功！')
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

      toast.success('验证码已重新发送，请查收邮箱。')
    } catch (error: any) {
      console.error('Resend OTP error:', error)
      throw error
    }
  }

  const signIn = async (email: string, password: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        toast.error(error.message)
        throw error
      }

      toast.success('Login successful!')
    } catch (error: any) {
      if (error?.message?.includes('Failed to fetch') || error?.message?.includes('fetch')) {
        toast.error('网络连接失败，请检查 Supabase 配置或网络连接')
      }
      console.error('Sign in error:', error)
      throw error
    }
  }

  const signInWithOAuth = async (provider: 'google' | 'apple' | 'facebook') => {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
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
        toast.error('网络连接失败，请检查 Supabase 配置或网络连接')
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

    toast.success('Logged out successfully')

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

      toast.success('Password reset email sent!')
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
      toast.success('Profile updated!')
    } catch (error) {
      console.error('Update profile error:', error)
      throw error
    }
  }

  const deductCredits = async (amount: number): Promise<boolean> => {
    if (!profile || profile.credits < amount) {
      toast.error('Insufficient credits')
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
      toast.success(`+${amount} credits added!`)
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
