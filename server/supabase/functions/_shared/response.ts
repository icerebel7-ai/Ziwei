import { corsHeaders } from './cors.ts'

const jsonHeaders = { ...corsHeaders, 'Content-Type': 'application/json' }

export function jsonOk(data: unknown): Response {
  return new Response(JSON.stringify(data), { headers: jsonHeaders })
}

export function jsonError(message: string, status = 500, code?: string, requestId?: string, details?: Record<string, unknown>): Response {
  const error = code
    ? { message, code, ...(requestId ? { requestId } : {}), ...(details || {}) }
    : message
  return new Response(
    JSON.stringify({ error }),
    { status, headers: jsonHeaders },
  )
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: jsonHeaders })
}
