import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { jsonOk, jsonError } from '../_shared/response.ts'

serve(async (req) => {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse

  try {
    const supabase = createServiceClient()

    const url = new URL(req.url)
    const limit = parseInt(url.searchParams.get('limit') || '10')
    const offset = parseInt(url.searchParams.get('offset') || '0')

    const { data: examples, error } = await supabase
      .from('examples')
      .select('*')
      .order('likes', { ascending: false })
      .range(offset, offset + limit - 1)

    if (error) throw error

    return jsonOk({ data: examples })
  } catch (error) {
    console.error('Error:', error)
    return jsonError((error as Error).message)
  }
})
