import { createClient } from 'npm:@supabase/supabase-js@2.106.0'
import { corsHeaders, handleCORS } from '../_shared/cors.ts'
import { isAdminAnalyticsResponse, parseAnalyticsDays } from './logic.ts'

const responseHeaders = {
  ...corsHeaders,
  'Cache-Control': 'private, no-store',
  'Content-Type': 'application/json',
}

function errorResponse(code: string, message: string, requestId: string, status: number): Response {
  return new Response(JSON.stringify({ error: { code, message, requestId } }), {
    status,
    headers: responseHeaders,
  })
}

async function userHash(userId: string): Promise<string> {
  const bytes = new TextEncoder().encode(userId)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest).slice(0, 8))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
}

export async function handler(req: Request): Promise<Response> {
  const corsResponse = handleCORS(req)
  if (corsResponse) return corsResponse

  const requestId = crypto.randomUUID()
  const startedAt = performance.now()
  if (req.method !== 'POST') {
    return errorResponse('METHOD_NOT_ALLOWED', 'Method not allowed.', requestId, 405)
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return errorResponse('INVALID_RANGE', 'days must be 7, 30, or 90.', requestId, 400)
  }

  const days = typeof body === 'object' && body !== null
    ? parseAnalyticsDays((body as Record<string, unknown>).days)
    : null
  if (!days) return errorResponse('INVALID_RANGE', 'days must be 7, 30, or 90.', requestId, 400)

  const authorization = req.headers.get('Authorization')
  const tokenMatch = authorization?.match(/^Bearer\s+(.+)$/i)
  if (!tokenMatch) {
    return errorResponse('UNAUTHENTICATED', 'Authentication required.', requestId, 401)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error('admin-analytics configuration missing', {
      requestId,
      missing: [
        !supabaseUrl && 'SUPABASE_URL',
        !anonKey && 'SUPABASE_ANON_KEY',
        !serviceRoleKey && 'SUPABASE_SERVICE_ROLE_KEY',
      ].filter(Boolean),
    })
    return errorResponse('INTERNAL_ERROR', 'Analytics is temporarily unavailable.', requestId, 500)
  }

  const token = tokenMatch[1]
  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: authData, error: authError } = await authClient.auth.getUser(token)
  if (authError || !authData.user) {
    return errorResponse('UNAUTHENTICATED', 'Authentication required.', requestId, 401)
  }

  const scopedClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: profile, error: profileError } = await scopedClient
    .from('profiles')
    .select('role')
    .eq('id', authData.user.id)
    .maybeSingle()
  if (profileError) {
    console.error('admin-analytics profile lookup failed', {
      requestId,
      userHash: await userHash(authData.user.id),
      days,
      stage: 'authorization',
      durationMs: Math.round(performance.now() - startedAt),
      code: profileError.code,
    })
    return errorResponse('INTERNAL_ERROR', 'Analytics is temporarily unavailable.', requestId, 500)
  }
  if (profile?.role !== 'admin') {
    return errorResponse('FORBIDDEN', 'You do not have permission to view analytics.', requestId, 403)
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await adminClient.rpc('get_admin_analytics_v3', {
    p_requester_id: authData.user.id,
    p_days: days,
  })
  if (error || !isAdminAnalyticsResponse(data, days)) {
    console.error('admin-analytics aggregation failed', {
      requestId,
      userHash: await userHash(authData.user.id),
      days,
      stage: error ? 'rpc' : 'response-validation',
      durationMs: Math.round(performance.now() - startedAt),
      code: error?.code,
    })
    return errorResponse('INTERNAL_ERROR', 'Analytics is temporarily unavailable.', requestId, 500)
  }

  return new Response(JSON.stringify(data), { status: 200, headers: responseHeaders })
}

Deno.serve(handler)
