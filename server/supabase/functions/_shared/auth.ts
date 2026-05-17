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
  const { data: { user }, error: authError } = await supabase.auth.getUser(token)

  if (authError || !user) {
    return { user: null, errorResponse: jsonError('Invalid token', 401) }
  }

  return { user, errorResponse: null }
}
