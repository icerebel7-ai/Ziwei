import type { Session, User } from '@supabase/supabase-js'

// Supabase's default storage key is scoped to the configured project's hostname.
// A localhost staging app must never bootstrap from another project's cached login.
export function readCachedSession(): { user: User; session: Session } | null {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    if (!url || typeof window === 'undefined') return null
    const project = new URL(url).hostname.split('.')[0]
    const raw = window.localStorage.getItem(`sb-${project}-auth-token`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    const session = parsed?.currentSession ?? parsed
    if (!session?.access_token || !session?.user) return null
    if (session.expires_at && session.expires_at * 1000 < Date.now()) return null
    return { user: session.user as User, session: session as Session }
  } catch {
    return null
  }
}
