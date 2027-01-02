import {createClient as createSupabase} from '@supabase/supabase-js'
import target from './affiliate-target.cjs'

// Keep business credentials out of deployment cookies and URL callbacks.
const client=createSupabase(target.origin,window.wf27Publishable,{
  auth:{storage:sessionStorage,detectSessionInUrl:false}
})
export const createClient=()=>client
