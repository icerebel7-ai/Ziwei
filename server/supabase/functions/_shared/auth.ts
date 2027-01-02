import { SupabaseClient, User } from 'https://esm.sh/@supabase/supabase-js@2'
import { jsonError } from './response.ts'

interface AuthResult {
  user: User | null
  errorResponse: Response | null
}

export async function getAuthenticatedUser(
  req: Request,
  supabase: SupabaseClient,
): Promise<AuthResult> {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) {
    return { user: null, errorResponse: jsonError('No authorization header', 401) }
  }

  const token = authHeader.replace('Bearer ', '')
  if (Deno.env.get('SUPABASE_URL') === 'https://zctxvxmrscfmghtwbcpv.supabase.co') {
    try {
      const decode = (value: string) => JSON.parse(atob(value.replaceAll('-', '+').replaceAll('_', '/')))
      const [header, payload] = token.split('.')
      const claims = decode(payload)
      if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authHeader) || decode(header).alg !== 'ES256' ||
          claims.iss !== 'https://zctxvxmrscfmghtwbcpv.supabase.co/auth/v1' || claims.aud !== 'authenticated' ||
          !(claims.exp > Date.now() / 1000)) throw Error()
    } catch {
      return { user: null, errorResponse: jsonError('Invalid token', 401) }
    }
  }
  const { data: { user }, error: authError } = await supabase.auth.getUser(token)

  if (authError || !user) {
    return { user: null, errorResponse: jsonError('Invalid token', 401) }
  }

  return { user, errorResponse: null }
}
