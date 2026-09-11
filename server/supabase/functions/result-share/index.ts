import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { handleCORS, corsHeaders } from '../_shared/cors.ts'
import { createServiceClient } from '../_shared/client.ts'
import { getAuthenticatedUser } from '../_shared/auth.ts'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: {
  ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer',
} })
serve(async (req) => {
  const cors = handleCORS(req)
  if (cors) return cors
  try {
    const supabase = createServiceClient()
    if (req.method === 'GET') {
      const token = new URL(req.url).searchParams.get('token') || ''
      if (!uuid.test(token)) return reply({ error: 'Share not found' }, 404)
      const { data, error } = await supabase.from('result_shares')
        .select('token,snapshot,invite_code').eq('token', token).is('revoked_at', null).maybeSingle()
      if (error) throw error
      return data ? reply(data) : reply({ error: 'Share not found' }, 404)
    }
    if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405)
    const { user, errorResponse } = await getAuthenticatedUser(req, supabase)
    if (errorResponse || !user) return reply({ error: 'Unauthorized' }, 401)
    let body: Record<string, unknown>
    try { body = await req.json() } catch { return reply({ error: 'Invalid JSON' }, 400) }
    if (!body || typeof body !== 'object') return reply({ error: 'Invalid request' }, 400)
    if (body.action === 'revoke') {
      if (typeof body.token !== 'string' || !uuid.test(body.token)) return reply({ error: 'Invalid token' }, 400)
      const { data, error } = await supabase.from('result_shares').update({ revoked_at: new Date().toISOString() })
        .eq('token', body.token).eq('owner_id', user.id).select('token').maybeSingle()
      if (error) throw error
      return data ? reply({ success: true }) : reply({ error: 'Share not found' }, 404)
    }
    if (typeof body.divination_id !== 'string' || !uuid.test(body.divination_id)) return reply({ error: 'Invalid result ID' }, 400)
    if (body.action === 'list') {
      const { data, error } = await supabase.from('result_shares')
        .select('token,show_question,created_at,revoked_at,snapshot,invite_code')
        .eq('owner_id', user.id).eq('divination_id', body.divination_id).order('created_at', { ascending: false }).limit(50)
      if (error) throw error
      return reply({ shares: data || [] })
    }
    if (body.action === 'create') {
      if (typeof body.show_question !== 'boolean' || !['zh', 'en'].includes(String(body.locale))) return reply({ error: 'Invalid share settings' }, 400)
      const { data, error } = await supabase.rpc('create_result_share', {
        p_user_id: user.id, p_divination_id: body.divination_id, p_show_question: body.show_question, p_locale: body.locale,
      })
      if (error?.code === 'P0002') return reply({ error: 'Result not found' }, 404)
      if (error?.code === '22023') return reply({ error: 'Result is not completed' }, 409)
      if (error) throw error
      return reply(data)
    }
    return reply({ error: 'Invalid action' }, 400)
  } catch (error) {
    console.error('Result share failed', error)
    return reply({ error: 'Could not process share' }, 500)
  }
})
