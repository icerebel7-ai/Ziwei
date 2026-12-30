// Node 24+. Synthetic Auth, PostgREST and provider boundaries only.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
let row
let calls=0
let race=false
const user={id:crypto.randomUUID(),email:'test@example.invalid'}
globalThis.Deno={env:{get:key=>key.startsWith('DODO_PRODUCT_')||key==='DODO_PAYMENTS_API_KEY'?'synthetic':undefined}}
globalThis.fetch=async()=>{
  calls++
  return Response.json({checkout_url:'https://example.invalid/',session_id:'synthetic'})
}
globalThis.client={
  auth:{getUser:async()=>({data:{user}})},
  from(table){
    return {
      select(){return this},eq(){return this},
      maybeSingle(){return {data:table==='payment_logs'&&!race?row:null}},
      insert(values){
        if(race){this.error={code:'23505'};return this}
        row={...values,id:crypto.randomUUID()};return this},
      single(){return {data:row,error:this.error}},
      update(values){Object.assign(row,values);return this}
    }
  }
}
registerHooks({resolve(url,context,next){
  const source=url.startsWith('https://deno.land/')?'export const serve=h=>globalThis.handler=h'
    :url.startsWith('https://esm.sh/')?'export const createClient=()=>globalThis.client; export class SupabaseClient {}; export class User {}':null
  return source?{shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(source)}:next(url,context)
}})
await import('../server/supabase/functions/payment-checkout/index.ts')
const attemptId=crypto.randomUUID()
const send=(consent,packageId='basic',auth=true)=>handler(new Request('http://localhost/',{
  method:'POST',headers:auth?{authorization:'Bearer synthetic'}:{},
  body:JSON.stringify({action:'createCheckout',packageId,attemptId,consent})
}))
const consent={accepted:true,version:'2026-09-01/2026-05-27/basic/USD/3.99/10'}
assert.equal((await send(consent,'basic',false)).status,401)
for(const bad of [undefined,{...consent,accepted:false},{...consent,version:'old'}]){
  assert.equal((await send(bad)).status,409)
}
assert.equal((await send(consent,'standard')).status,409)
assert.equal(calls,0)
const start=Date.now()
assert.equal((await send(consent)).status,200)
assert.equal(row.checkout_terms_version,consent.version)
assert.ok(Date.parse(row.checkout_terms_accepted_at)>=start)
assert.equal((await send(consent)).status,200)
assert.equal((await send({...consent,version:'2026-09-01/2026-05-27/standard/USD/9.99/30'},'standard')).status,409)
row.checkout_terms_version='old'
assert.equal((await send(consent)).status,409)
race=true
assert.equal((await send(consent)).status,409)
row.checkout_terms_version=consent.version
assert.equal((await send(consent)).status,200)
assert.equal(calls,1)
console.log('A14 checkout consent passed')
