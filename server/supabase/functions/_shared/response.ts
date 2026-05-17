import { corsHeaders } from './cors.ts'

const jsonHeaders = { ...corsHeaders, 'Content-Type': 'application/json' }

export function jsonOk(data: unknown): Response {
  return new Response(JSON.stringify(data), { headers: jsonHeaders })
}

export function jsonError(message: string, status = 500): Response {
  return new Response(
    JSON.stringify({ error: message }),
    { status, headers: jsonHeaders },
  )
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: jsonHeaders })
}
