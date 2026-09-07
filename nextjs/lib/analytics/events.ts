import { createClient } from '@/lib/supabase/client'

export type AnalyticsEventType = 'page_view' | 'recharge_view'

const VISITOR_KEY = 'analytics:visitor-id'
const SESSION_KEY = 'analytics:session-id'
const lastEventAt = new Map<string, number>()
const TRACKED_PATHS = new Set([
  '/', '/auth', '/daily-fortune', '/divination', '/history', '/knowledge',
  '/privacy', '/profile', '/recharge', '/refund', '/terms',
])

export function analyticsPath(pathname: string): string | null {
  if (pathname === '/auth' || pathname.startsWith('/auth/')) return '/auth'
  if (pathname === '/knowledge' || pathname.startsWith('/knowledge/')) return '/knowledge'
  if (pathname === '/recharge' || pathname.startsWith('/recharge/')) return '/recharge'
  return TRACKED_PATHS.has(pathname) ? pathname : null
}

function storedUuid(storage: Storage, key: string): string {
  const existing = storage.getItem(key)
  if (existing && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)) {
    return existing
  }
  const value = crypto.randomUUID()
  storage.setItem(key, value)
  return value
}

export async function recordAnalyticsEvent(eventType: AnalyticsEventType, path: string): Promise<void> {
  if (typeof window === 'undefined' || path.startsWith('/admin')) return
  const normalizedPath = analyticsPath(path)
  if (!normalizedPath) return

  const dedupeKey = `${eventType}:${path}`
  const now = Date.now()
  if (now - (lastEventAt.get(dedupeKey) ?? 0) < 1000) return
  lastEventAt.set(dedupeKey, now)

  try {
    const visitorId = storedUuid(localStorage, VISITOR_KEY)
    const sessionId = storedUuid(sessionStorage, SESSION_KEY)
    const supabase = createClient()
    const analyticsClient = supabase as unknown as {
      rpc: (name: string, args: Record<string, string>) => Promise<{ error: { message: string } | null }>
    }
    const { error } = await analyticsClient.rpc('record_analytics_event', {
      p_event_id: crypto.randomUUID(),
      p_visitor_id: visitorId,
      p_session_id: sessionId,
      p_event_type: eventType,
      p_path: normalizedPath,
    })
    if (error) console.warn('Analytics event could not be recorded.')
  } catch {
    console.warn('Analytics event could not be recorded.')
  }
}
