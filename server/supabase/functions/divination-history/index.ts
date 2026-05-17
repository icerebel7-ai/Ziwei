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

    const url = new URL(req.url)
    const limit = parseInt(url.searchParams.get('limit') || '20')
    const offset = parseInt(url.searchParams.get('offset') || '0')

    const { data: divinations, error } = await supabase
      .from('divinations')
      .select('*')
      .eq('user_id', user!.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    if (error) throw error

    const { count } = await supabase
      .from('divinations')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user!.id)

    return jsonOk({
      data: divinations,
      total: count || 0,
      limit,
      offset,
    })
  } catch (error) {
    console.error('Error:', error)
    return jsonError((error as Error).message)
  }
})
