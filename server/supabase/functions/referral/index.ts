import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'
import { jsonOk, jsonError } from '../_shared/response.ts'

serve(async (req) => {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse

  try {
    const supabase = createServiceClient()

    const { user, errorResponse } = await getAuthenticatedUser(req, supabase)
    if (errorResponse) return errorResponse

    const { action, invite_code } = await req.json()

    if (action === 'getInviteCode') {
      const { data, error } = await supabase.rpc('generate_invite_code', {
        p_user_id: user!.id,
      })

      if (error) {
        return jsonError(error.message)
      }

      return jsonOk({
        invite_code: data,
        invite_url: `https://whatsfate.net/?ref=${data}`,
      })
    }

    if (action === 'completeReferral') {
      if (!invite_code) {
        return jsonOk({ success: false, reason: 'missing_code' })
      }

      const { data, error } = await supabase.rpc('complete_referral', {
        p_invitee_id: user!.id,
        p_invite_code: invite_code,
      })

      if (error) {
        return jsonOk({ success: false, reason: error.message })
      }

      return jsonOk(data)
    }

    if (action === 'getReferralStats') {
      const { data: profile } = await supabase
        .from('profiles')
        .select('invite_code')
        .eq('id', user!.id)
        .single()

      const { data: referrals, error } = await supabase
        .from('referrals')
        .select('id, invitee_id, credits_awarded, created_at')
        .eq('inviter_id', user!.id)
        .order('created_at', { ascending: false })

      if (error) {
        return jsonError(error.message)
      }

      const totalCredits = (referrals || []).reduce((sum, r) => sum + r.credits_awarded, 0)

      return jsonOk({
        invite_code: profile?.invite_code || null,
        total_referrals: referrals?.length || 0,
        total_credits_earned: totalCredits,
        referrals: referrals || [],
      })
    }

    return jsonError('Invalid action', 400)
  } catch (error) {
    console.error('Error:', error)
    return jsonError((error as Error).message)
  }
})
