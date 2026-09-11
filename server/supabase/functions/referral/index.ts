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
        invite_url: `https://www.whatsfate.net/?ref=${data}`,
      })
    }

    if (action === 'completeReferral') {
      if (typeof invite_code !== 'string' || !/^[a-zA-Z0-9]{8,64}$/.test(invite_code)) {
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
      const { data, error } = await supabase.rpc('get_referral_stats', { p_user_id: user!.id })
      if (error) return jsonError('Could not load referral statistics')
      return jsonOk(data)
    }

    return jsonError('Invalid action', 400)
  } catch (error) {
    console.error('Error:', error)
    return jsonError((error as Error).message)
  }
})
