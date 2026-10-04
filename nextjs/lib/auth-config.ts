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
    // Do not start a first reading until a valid invitation has been attributed.
    // The server rejects attribution after the invitee has already divinated.
    if (result.error || !result.data) throw new Error('Could not confirm invitation')
    if (result.data.success || [
      'already_invited', 'invalid_code', 'self_referral', 'not_new_user',
      'already_participated', 'missing_code',
    ].includes(result.data.reason || '')) clearRefCookie()
    else throw new Error('Could not confirm invitation')
  },
}
