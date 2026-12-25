// Disposable fictional identities; fixed independent Staging only.
const fs=require('node:fs'),os=require('node:os'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process')
const {createClient}=require('../nextjs/node_modules/@supabase/supabase-js')
const c=JSON.parse(fs.readFileSync(os.homedir()+'/.config/ziwei/staging.json'))
assert.equal(c.project_ref,'nxugldclbeeuhkwoyewg');assert.equal(c.url,'https://nxugldclbeeuhkwoyewg.supabase.co')
const key=fs.readFileSync('/tmp/ziwei-stage-pilot-events.env','utf8').trim().split('=').slice(1).join('=')
const db=createClient(c.url,c.service_role,{auth:{persistSession:false,autoRefreshToken:false}})
const ok=async p=>{const r=await p;if(r.error)throw r.error;return r.data}
function sql(source){const p='/tmp/ziwei-pilot-http-fixture.sql';fs.writeFileSync(p,source,{mode:0o600});execFileSync('supabase',['db','query','--linked','--project-ref',c.project_ref,'--workdir','/tmp/ziwei-receipts-stage','--file',p,'--agent','no'],{stdio:'pipe'})}
async function main(){
 const tag=crypto.randomUUID(),password=crypto.randomBytes(24).toString('base64url')
 async function user(kind){const email=`pilot-http-${kind}-${tag}@example.invalid`;return{...(await ok(db.auth.admin.createUser({email,password,email_confirm:true}))).user,email}}
 const admin=await user('admin'),customer=await user('customer');await ok(db.from('profiles').update({role:'admin'}).eq('id',admin.id))
 const token=(await ok(createClient(c.url,c.anon).auth.signInWithPassword({email:admin.email,password}))).session.access_token
 const partner=crypto.randomUUID(),payment=crypto.randomUUID(),time=new Date(Date.now()-40*86400000).toISOString()
 await ok(db.from('affiliate_partners').insert({id:partner,user_id:admin.id,code:'PILOT_'+tag.slice(0,8).toUpperCase(),status:'active'}))
 await ok(db.from('affiliate_attributions').insert({user_id:customer.id,partner_id:partner,code_snapshot:'PILOT_'+tag.slice(0,8).toUpperCase(),source:'manual'}))
 await ok(db.from('payment_logs').insert({id:payment,user_id:customer.id,package_id:'pilot-simulation',amount:100,credits:0,provider:'dodo',environment:'test_mode',currency:'USD',status:'pending',fulfillment_status:'pending',provider_payment_id:'pilot_sim_'+payment}))
 const before=await ok(db.from('profiles').select('id,credits').in('id',[admin.id,customer.id]).order('id'))
 sql(`BEGIN; INSERT INTO private.affiliate_pilot_members(user_id) VALUES('${admin.id}'),('${customer.id}') ON CONFLICT(user_id) DO UPDATE SET enabled=true; COMMIT;`)
 const body={action:'succeeded',payment_id:payment,amount_minor:10000,currency:'USD',occurred_at:time}, raw=JSON.stringify(body),id='pilot_sim_http_'+tag,timestamp=String(Math.floor(Date.now()/1000))
 const signature=crypto.createHmac('sha256',Buffer.from(key.replace(/^whsec_/,''),'base64')).update(`${id}.${timestamp}.${raw}`).digest('base64')
 const headers={apikey:c.anon,authorization:'Bearer '+token,'content-type':'application/json','webhook-id':id,'webhook-timestamp':timestamp,'webhook-signature':'v1,'+signature}
 sql('UPDATE private.affiliate_pilot_settings SET restricted=true WHERE id;')
 try{
  let r=await fetch(c.url+'/functions/v1/affiliate-pilot-events',{method:'POST',headers:{...headers,'webhook-signature':'v1,invalid'},body:raw});assert.equal(r.status,401)
  r=await fetch(c.url+'/functions/v1/affiliate-pilot-events',{method:'POST',headers,body:raw});assert.equal(r.status,200);assert.equal((await r.json()).credits_granted,false)
  r=await fetch(c.url+'/functions/v1/affiliate-pilot-events',{method:'POST',headers,body:raw});assert.equal(r.status,200);assert.equal((await r.json()).duplicate,true)
  assert.deepEqual(await ok(db.from('profiles').select('id,credits').in('id',[admin.id,customer.id]).order('id')),before)
  assert.equal((await ok(db.from('payment_logs').select('credited_at').eq('id',payment).single())).credited_at,null)
  const call=async body=>{const r=await fetch(c.url+'/functions/v1/affiliate',{method:'POST',headers:{apikey:c.anon,authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});const data=await r.json();assert.equal(r.status,200,JSON.stringify(data));return data}
  const scenarioRequest={action:'pilot_scenario',requestId:crypto.randomUUID(),payload:{partner_id:partner}}
  const firstScenario=await call(scenarioRequest),scenario=firstScenario.data
  assert.equal(firstScenario.category,'applied')
  const replayedScenario=await call(scenarioRequest)
  assert.equal(replayedScenario.category,'replayed')
  assert.deepEqual(replayedScenario.data,scenario)
  const event={action:'pilot_event',requestId:crypto.randomUUID(),payload:{event_action:'succeeded',payment_id:scenario.payment_id,amount_minor:10000,occurred_at:scenario.occurred_at}}
  assert.equal((await call(event)).data.credits_granted,false)
  assert.equal((await call(event)).category,'replayed')
  assert.equal((await ok(db.from('affiliate_commissions').select('state').eq('payment_id',scenario.payment_id).single())).state,'pending_net')
  console.log('ok: scenario retry and UI-to-signed-ingress success/replay, current-time commission')
  console.log('ok: invalid signature rejected, signed success accepted, replay idempotent, zero credit mutation')
 }finally{sql('UPDATE private.affiliate_pilot_settings SET restricted=false WHERE id;')}
}
main().catch(e=>{console.error(e.message);process.exit(1)})
