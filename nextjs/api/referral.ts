import { supabase, invokeFunction, queryTable } from './client'
import type { ApiResponse } from './types'

export interface ReferralRecord {
  id: string
  credits_awarded: number
  status: 'pending' | 'completed' | 'revoked'
  completed_at: string | null
  created_at: string
}

export async function completeReferral(
  inviteCode: string,
): Promise<ApiResponse<{ success: boolean; reason?: string }>> {
  return invokeFunction('referral', {
    action: 'completeReferral',
    invite_code: inviteCode,
  })
}

export async function generateInviteCode(
  userId: string,
): Promise<ApiResponse<string>> {
  return queryTable<string>(() =>
    supabase.rpc('generate_invite_code', { p_user_id: userId }),
  )
}

export interface ReferralStats {
  invite_code: string | null
  total_referrals: number
  completed_referrals: number
  pending_referrals: number
  total_credits_earned: number
  referrals: ReferralRecord[]
}

export async function getReferralStats(): Promise<ApiResponse<ReferralStats>> {
  return invokeFunction('referral', { action: 'getReferralStats' })
}

export async function getInviterByCode(
  inviteCode: string,
): Promise<ApiResponse<string | null>> {
  try {
    const { data, error } = await supabase.rpc('get_inviter_name', { p_invite_code: inviteCode })
    if (error) return { data: null, error: { message: error.message } }
    return { data: data as string | null, error: null }
  } catch (err: any) {
    return { data: null, error: { message: err.message || 'Unknown error' } }
  }
}
