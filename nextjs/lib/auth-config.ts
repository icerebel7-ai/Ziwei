import type { AppProfile } from '@/types/profile'
import { captureReferralFromUrl, clearRefCookie } from '@/lib/referral'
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
    if (profile.invited_by) {
      clearRefCookie()
      return
    }
    const refCode = captureReferralFromUrl()
    if (!refCode) return
    const result = await referralApi.completeReferral(refCode)
    // Keep the candidate after a transport/server error so a later login/focus can retry.
    if (!result.error && result.data && (result.data.success || [
      'already_invited', 'invalid_code', 'self_referral', 'not_new_user',
      'already_participated', 'missing_code',
    ].includes(result.data.reason || ''))) clearRefCookie()
  },
}
