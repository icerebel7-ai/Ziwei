import { useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { authConfig } from '@/lib/auth-config'
import { toast } from 'sonner'

export function useCredits() {
  const { user, profile, updateProfileLocal } = useAuth()
  const { t } = useLanguage()

  const deductCredits = useCallback(async (amount: number): Promise<boolean> => {
    if (!profile || profile.credits < amount) {
      toast.error(t('toast.insufficientCredits'))
      return false
    }

    try {
      const { error } = await supabase
        .from(authConfig.profileTable)
        .update({ credits: profile.credits - amount })
        .eq('id', user!.id)

      if (error) {
        toast.error(error.message)
        return false
      }

      updateProfileLocal({ credits: profile.credits - amount })
      return true
    } catch (error) {
      console.error('Deduct credits error:', error)
      return false
    }
  }, [user, profile, updateProfileLocal, t])

  const addCredits = useCallback(async (amount: number): Promise<void> => {
    if (!user || !profile) return

    try {
      const { error } = await supabase
        .from(authConfig.profileTable)
        .update({ credits: profile.credits + amount })
        .eq('id', user.id)

      if (error) {
        toast.error(error.message)
        throw error
      }

      updateProfileLocal({ credits: profile.credits + amount })
      toast.success(`+${amount} ${t('toast.creditsAdded')}`)
    } catch (error) {
      console.error('Add credits error:', error)
      throw error
    }
  }, [user, profile, updateProfileLocal, t])

  return { deductCredits, addCredits, credits: profile?.credits ?? 0 }
}
