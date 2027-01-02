import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

const staging = 'https://zctxvxmrscfmghtwbcpv.supabase.co'

function stagingKey(type: 'secret' | 'publishable'): string {
  const key = JSON.parse(Deno.env.get('SUPABASE_' + type.toUpperCase() + '_KEYS') || '{}').default
  if (!key?.startsWith('sb_' + type + '_')) throw Error('Missing staging API key')
  return key
}

export function pilotApiKey(): string {
  return Deno.env.get('SUPABASE_URL') === staging ? stagingKey('publishable') : Deno.env.get('SUPABASE_ANON_KEY') || ''
}

export function createServiceClient(): SupabaseClient {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const supabaseServiceKey = supabaseUrl === staging ? stagingKey('secret') : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  return createClient(supabaseUrl, supabaseServiceKey, supabaseUrl === staging ? {
    global: { fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }) },
  } : undefined)
}
