import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

export async function exercise(db){
  const one=async(sql,args=[])=>(await db.query(sql,args)).rows[0]
  const ids=Array.from({length:5},()=>randomUUID())
  const [admin,partner,buyer,second,reviewer]=ids
  async function signup(id){
    await db.query("insert into auth.users(id,email,created_at) values($1,'wf27-'||$1::uuid||'@example.invalid',clock_timestamp())",[id])
    await db.query("insert into profiles(id,role) values($1,$2)",[id,id===admin?'admin':'user'])
    await db.query("insert into private.affiliate_pilot_members(user_id) values($1)",[id])
  }
  await db.exec('begin')
  assert.equal((await one('select private.affiliate_pilot_restricted() ok')).ok,true)
  for(const id of [admin,partner,reviewer]) await signup(id)
  await db.query("insert into affiliate_partners(id,user_id,code,status) values($1,$1,'SIM_WF27','active')",[partner])
  // Only in a disposable PGlite transaction. Public sharing must stay denied.
  assert.equal((await one("select private.affiliate_can_share(p) ok from affiliate_partners p")).ok,false)
  await db.exec(`create function pg_temp.sim_partner(p public.affiliate_partners) returns boolean language sql as $$
    select private.affiliate_pilot_restricted() and p.simulation_only and p.status='active'
      and p.user_id='${partner}' and private.affiliate_pilot_user(p.user_id)
  $$`)
  for(const signature of ['affiliate_identity_core(uuid,text,jsonb)','consume_affiliate_intent(uuid,text)']){
    const {body}=await one('select pg_get_functiondef($1::regprocedure) body',['private.'+signature])
    assert.match(body,/private\.affiliate_can_share/)
    await db.exec(body.replace('FUNCTION private.','FUNCTION pg_temp.').replaceAll('private.affiliate_can_share','pg_temp.sim_partner'))
  }
  for(const id of [buyer,second]){
    const {token}=await one("select pg_temp.affiliate_identity_core(null,'validate_candidate','{\"code\":\"SIM_WF27\"}')->>'token' token")
    assert.ok(token)
    const {intent}=await one("select pg_temp.affiliate_identity_core(null,'prepare_signup',jsonb_build_object('candidate_token',$1::text))->>'intent_token' intent",[token])
    await signup(id)
    const bind=()=>one("select pg_temp.consume_affiliate_intent($1,$2)->>'reason' reason",[id,intent])
    assert.equal((await bind()).reason,'bound')
    assert.equal((await bind()).reason,'already_bound')
  }
  await db.query("insert into affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by) values($1,4000,4000,'lifetime',now()-interval '1 day',$2)",[partner,admin])
  const payment=randomUUID()
  await db.query("insert into payment_logs(id,user_id,package_id,amount,credits,provider,environment,currency,status,fulfillment_status,provider_payment_id) values($1,$2,'pilot-simulation',100,0,'dodo','test_mode','USD','pending','pending',$3)",[payment,buyer,'pilot_sim_'+payment])
  const {consumerTrace}=await import('./affiliate-access.mjs')
  const plan={ids:[admin,second,buyer,partner,reviewer],payment}
  await assert.rejects(consumerTrace(db,{...plan,ids:[admin,buyer,second,partner,reviewer]},false))
  assert.equal((await consumerTrace(db,plan,false)).payment,payment)
  await assert.rejects(consumerTrace(db,plan,true))
  await db.exec('savepoint http_replay')
  await import('./test-restricted-http.mjs').then(m=>m.exercise(db,[admin,second,buyer,partner,reviewer],payment))
  await db.exec('rollback to http_replay')
  const body={payment_id:payment,webhook_id:'pilot_sim_'+randomUUID(),body_sha256:'a'.repeat(64),amount_minor:10000,currency:'USD',occurred_at:new Date().toISOString()}
  const pay=()=>one("select affiliate_pilot_simulate_v2($1,'succeeded',$2) result",[admin,body])
  await db.exec('savepoint interruption')
  assert.equal((await pay()).result.credits_granted,false)
  await db.exec('rollback to interruption')
  assert.equal((await pay()).result.credits_granted,false)
  assert.equal((await pay()).result.duplicate,true)
  assert.deepEqual(await one("select count(*)::int users,sum(credits)::int credits,private.affiliate_pilot_restricted() restricted from profiles"),{users:5,credits:0,restricted:true})
  assert.equal((await one('select count(*)::int n from affiliate_commissions where payment_id=$1',[payment])).n,1)
  await db.query("select affiliate_pilot_simulate_v2($1,'refund',$2)",[admin,{...body,event_type:'refund.succeeded',provider_event_id:'pilot_sim_'+randomUUID(),webhook_id:'pilot_sim_'+randomUUID(),body_sha256:'b'.repeat(64)}])
  assert.equal((await consumerTrace(db,plan,true)).payment,payment)
  await db.exec('rollback')
  console.log('Restricted five-user signup, interrupted simulation and replay passed')
}
