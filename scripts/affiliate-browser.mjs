import {checkSession} from './affiliate-session.mjs'
import {createClient as createSupabase} from '@supabase/supabase-js'
import target from './affiliate-target.cjs'

// Keep business credentials out of deployment cookies and URL callbacks.
const client=createSupabase(target.origin,window.wf27Publishable,{
  auth:{storage:sessionStorage,detectSessionInUrl:false,autoRefreshToken:false},
  global:{fetch:(input,init)=>{
    const url=new URL(input instanceof Request?input.url:input)
    if(url.origin!==target.origin||url.pathname==='/auth/v1/token')throw Error('Session renewal disabled')
    if(window.wf27Actor){
      const auth=new Headers(init?.headers??(input instanceof Request?input.headers:{})).get('authorization')
      const {session}=checkSession(window.wf27Publishable,auth?.replace(/^Bearer /,''),window.wf27Actor)
      if(session!==window.wf27Sessions[window.wf27Ids.indexOf(window.wf27Actor)])throw Error('Session mismatch')
    }
    return fetch(input,{...init,redirect:'error'})
  }}
})
export const createClient=()=>client
