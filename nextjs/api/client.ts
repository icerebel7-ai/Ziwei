import { createClient } from '@/lib/supabase/client'
import type { ApiResponse } from './types'

const supabase = createClient()

type AuthErrorListener = () => void
const authErrorListeners: Set<AuthErrorListener> = new Set()

export function onAuthError(listener: AuthErrorListener): () => void {
  authErrorListeners.add(listener)
  return () => { authErrorListeners.delete(listener) }
}

function emitAuthError() {
  authErrorListeners.forEach((fn) => fn())
}

export async function invokeFunction<T>(
  functionName: string,
  body?: Record<string, unknown>,
  session?: { token: string; isCurrent: () => boolean },
): Promise<ApiResponse<T>> {
  try {
    const { data, error } = await supabase.functions.invoke(functionName, {
      body: body ?? {},
      ...(session ? { headers: { Authorization: `Bearer ${session.token}` } } : {}),
    })

    if (error) {
      const context = (error as any)?.context as Response | undefined
      const status = context?.status
      if (status === 401 && (!session || session.isCurrent())) {
        emitAuthError()
      }
      let message = error.message
      let code: string | undefined
      let requestId: string | undefined
      let fieldErrors: Record<string, string> | undefined
      if (context) {
        try {
          const payload = await context.clone().json()
          if (typeof payload?.error === 'string') message = payload.error
          else if (typeof payload?.error?.message === 'string') {
            message = payload.error.message
            if (typeof payload.error.code === 'string') code = payload.error.code
            if (typeof payload.error.requestId === 'string') requestId = payload.error.requestId
            if (payload.error.fieldErrors && typeof payload.error.fieldErrors === 'object' && !Array.isArray(payload.error.fieldErrors)) {
              const fields = Object.fromEntries(Object.entries(payload.error.fieldErrors).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
              if (Object.keys(fields).length > 0) fieldErrors = fields
            }
          }
        } catch {
          // Keep the SDK fallback when the function did not return JSON.
        }
      }
      return { data: null, error: { message, status, code, requestId, fieldErrors } }
    }

    return { data: data as T, error: null }
  } catch (err: any) {
    return { data: null, error: { message: err.message || 'Network error', code: 'NETWORK_ERROR' } }
  }
}

export async function queryTable<T>(
  queryFn: () => PromiseLike<{ data: T | null; error: any; count?: number | null }>,
): Promise<ApiResponse<T>> {
  try {
    const result = await queryFn()

    if (result.error) {
      return { data: null, error: { message: result.error.message, code: result.error.code } }
    }

    return { data: result.data, error: null }
  } catch (err: any) {
    return { data: null, error: { message: err.message || 'Unknown error', code: 'NETWORK_ERROR' } }
  }
}

export { supabase }
