import type { AppProfile } from '@/types/profile'
import { getRefCookie, clearRefCookie } from '@/lib/referral'
import { referralApi } from '@/api'

export interface AuthConfig {
  profileTable: string
  profileFields: string
  oauthProviders: readonly string[]
  onNewUser?: (userId: string, profile: AppProfile) => Promise<void>
}

export const authConfig: AuthConfig = {
  profileTable: 'profiles',
  profileFields: '*',
  oauthProviders: ['google', 'apple', 'facebook'],
  onNewUser: async (_userId, profile) => {
    if (!profile.invited_by) {
      const refCode = getRefCookie()
      if (refCode) {
        try {
          await referralApi.completeReferral(refCode)
          clearRefCookie()
        } catch {
          // Referral binding is best-effort
        }
      }
    }
  },
}
