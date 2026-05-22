import { supabase, invokeFunction, queryTable } from './client'
import type { ApiResponse } from './types'

export interface ReferralRecord {
  id: string
  invitee_id: string
  credits_awarded: number
  created_at: string
}

export async function completeReferral(
  inviteCode: string,
): Promise<ApiResponse<any>> {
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

export async function getInviteCodeFromProfile(
  userId: string,
): Promise<ApiResponse<{ invite_code: string | null }>> {
  return queryTable(() =>
    supabase.from('profiles').select('invite_code').eq('id', userId).single(),
  )
}

export async function getReferralHistory(
  userId: string,
): Promise<ApiResponse<ReferralRecord[]>> {
  return queryTable(() =>
    supabase
      .from('referrals')
      .select('id, invitee_id, credits_awarded, created_at')
      .eq('inviter_id', userId)
      .order('created_at', { ascending: false }),
  )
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
