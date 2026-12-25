import { supabase } from './client'

let actorId: string | null = null
if (typeof window !== 'undefined') {
  supabase.auth.onAuthStateChange((_event, session) => {
    actorId = session?.user.id ?? null
  })
}

export async function requestAffiliateRehearsal<T>(
  userId: string,
  body: Record<string, unknown>,
  isMounted: () => boolean,
) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!isMounted() || actorId !== userId || session?.user.id !== userId) return null
  const { data, error } = await supabase.functions.invoke<{ data: T }>('affiliate-rehearsal', {
    body,
    headers: { Authorization: `Bearer ${session.access_token}` },
  })
  if (!isMounted() || actorId !== userId) return null
  if (!error) return { data, error: null }
  const response: unknown = 'context' in error ? error.context : undefined
  if (!(response instanceof Response)) return { data: null, error: {} }
  const payload = await response.clone().json().catch(() => null)
  return { data: null, error: { status: response.status, code: payload?.error?.code as string | undefined } }
}
