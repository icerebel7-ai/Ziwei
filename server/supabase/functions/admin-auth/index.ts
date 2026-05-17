import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS } from '../_shared/cors.ts'
import { jsonOk, jsonError, jsonResponse } from '../_shared/response.ts'

serve(async (req) => {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse

  try {
    const { password } = await req.json()

    const adminPassword = Deno.env.get('ADMIN_PASSWORD')

    if (!adminPassword) {
      return jsonError('Admin not configured', 500)
    }

    if (password !== adminPassword) {
      return jsonResponse({ success: false, error: 'Invalid password' }, 401)
    }

    return jsonOk({ success: true })
  } catch (error) {
    console.error('Error:', error)
    return jsonError((error as Error).message)
  }
})
