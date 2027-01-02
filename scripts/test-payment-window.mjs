// Node 24+, NODE_PATH pointing at an isolated install of @electric-sql/pglite@0.6.4.
import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire, registerHooks } from 'node:module'
import { once } from 'node:events'

const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite')
const pg = process.env.REFUND_PG_BIN && await import('./test-refund-race.mjs')
const db = pg ? await pg.isolatedPostgres(process.env.REFUND_PG_BIN) : new PGlite()
const root = new URL('../server/supabase/', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create table auth.users(id uuid primary key, created_at timestamptz, raw_user_meta_data jsonb,email text);
  create table profiles(id uuid primary key, credits int default 0, updated_at timestamptz, role text default 'user', invite_code text, invited_by uuid, full_name text, language text, daily_fortune_claimed_at timestamptz, email text, created_at timestamptz);
  create table ai_configs(key text primary key, value text);
  ${read('schema.sql').match(/CREATE TABLE IF NOT EXISTS public.payment_logs [^;]+;/)[0].replace('uuid_generate_v4','gen_random_uuid')}
  ${read('migrations/20260901_credit_ledger.sql').split('CREATE OR REPLACE FUNCTION')[0]}
`)
async function migrate(upgrade) {
  for (const file of readdirSync(new URL('migrations/', root)).sort()) {
    if ((file>='20261229110000')!==upgrade) continue
    if (/^(20260901153148|20260902042017|20261[012].*affiliate|20261229090000|20261229130000|20261229140000|20261230030000)/.test(file)) {
      try { await db.exec(read('migrations/' + file)) }
      catch (e) { throw Error(file + ': ' + e.message) }
    }
  }
}
await migrate(false)
if (process.argv.includes("--restricted-only")) {
  assert.ok(!pg)
  await migrate(true)
  await import("./test-restricted-signup.mjs").then(m=>m.exercise(db))
  await db.close()
  process.exit(0)
}
const query = async (sql, args=[]) => (await db.query(sql,args)).rows[0]
const owner = randomUUID()
await db.exec(`
 update private.affiliate_pilot_settings set restricted=false;
 insert into profiles(id) values ('${owner}');
 insert into affiliate_partners(id,user_id,code,status) values ('${owner}','${owner}','TEST','active');
 insert into affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by)
 values ('${owner}',4000,4000,'lifetime','2024-01-01','${owner}');
`)
await db.exec(read('tests/affiliate_signup_source.test.sql'))
console.log('A05 signup source and A18 fixed registration passed')
// Replace only Deno's listener and Supabase transport. Execute the actual Edge handler and SQL.
const secret = btoa(randomUUID())
globalThis.Deno = {env:{get:key=>({DODO_PAYMENTS_WEBHOOK_KEY:secret,AFFILIATE_ENABLED:'true'})[key]}}
const logins=new Map()
function login(user) {
  logins.clear()
  const token=randomUUID()
  logins.set(token,user)
  return token
}
globalThis.localDb = {
  auth:{getUser:async id=>({data:{user:{id:logins.get(id)??id}}})},
  from(table) {
    assert.equal(table,'payment_logs')
    const filters={}
    return {
      update(values){ this.values=values; return this },
      eq(key,value){ filters[key]=value; return this },
      async in(key,states){
        assert.equal(key,'status')
        await db.query('update payment_logs set status=$1,provider_webhook_id=$2 where id=$3 and provider=$4 and environment=$5 and status=any($6)',
          [this.values.status,this.values.provider_webhook_id,filters.id,filters.provider,filters.environment,states])
        return {}
      }
    }
  },
  async rpc(name, params) {
    if(name==='affiliate_identity') return query('select affiliate_identity($1,$2,$3) data',Object.values(params))
    if(name==='affiliate_bind_signup_command') return query('select affiliate_bind_signup_command($1,$2,$3) data',Object.values(params))
    if(name==='affiliate_statement') {
      try { return await query('select affiliate_statement($1,$2,$3) data',Object.values(params)) }
      catch(error) { return {error} }
    }
    if(name==='affiliate_finance') {
      try { return await query('select affiliate_finance($1,$2,$3) data',Object.values(params)) }
      catch(error) { return {error} }
    }
    if(name==='record_affiliate_provider_event_v2') return query('select record_affiliate_provider_event_v2($1,$2,$3,$4,$5,$6,$7,$8) data',Object.values(params))
    assert.equal(name,'record_affiliate_payment_fact')
    return query('select record_affiliate_payment_fact($1,$2,$3,$4) data', Object.values(params))
  }
}
registerHooks({resolve(url, context, next) {
  const source = url.startsWith('https://deno.land/') ? 'export const serve=h=>globalThis.handler=h'
    : url.startsWith('https://esm.sh/') ? 'export const createClient=()=>globalThis.localDb; export class SupabaseClient {}; export class User {}'
    : url.endsWith('/_shared/affiliate-pilot.ts') ? 'export const affiliatePilotAllowed=()=>true' : null
  return source ? {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(source)} : next(url,context)
}})
await import(new URL('functions/payment-webhook/index.ts', root))
const webhook=handler
await import(new URL('functions/affiliate/index.ts',root))
const affiliate=handler
await import(new URL('functions/affiliate-commands/index.ts?statement',root))
const commands=handler
globalThis.handler=webhook
const server = createServer(async (req,res)=>{
  let body=''
  for await (const chunk of req) body+=chunk
  const response=await (req.url==='/affiliate'?affiliate:req.url==='/commands'?commands:webhook)(new Request('http://localhost/',{method:'POST',headers:req.headers,body}))
  res.writeHead(response.status).end(await response.text())
}).listen(0,'127.0.0.1')
await once(server,'listening')
async function order(timestamp, linkSignup, existing, partner=owner, href='/?partner=TEST') {
  const id=randomUUID(), user=existing ?? randomUUID()
  const registered = linkSignup ?? '2025-01-01'
  if (linkSignup) {
    const {bound} = await query(`
      with visit as (select affiliate_identity(null,'validate_candidate',jsonb_build_object('code',$1::text)) as click),
      signup as (select affiliate_identity(null,'prepare_signup',jsonb_build_object('candidate_token',click->>'token')) as intent from visit)
      select intent->>'intent_token' as bound from signup`,[new URL(href,'https://example.invalid').searchParams.get('partner')])
    assert.ok(bound)
    await db.exec(`insert into auth.users values ('${user}',clock_timestamp(),'{}'); insert into profiles(id) values ('${user}')`)
    const result = await query(`select affiliate_identity($1,'bind_signup',jsonb_build_object('intent_token',$2::text)) as signup`,[user,bound])
    assert.equal(result.signup.bound,true)
    // Move the synthetic Auth clock only after the real intent has been consumed.
    await db.query('update auth.users set created_at=$1 where id=$2',[registered,user])
  } else if (!existing) {
    await db.exec(`
      insert into auth.users values ('${user}','2025-01-01','{}');
      insert into profiles(id) values ('${user}');
      insert into affiliate_attributions(user_id,partner_id,code_snapshot,source) values ('${user}','${partner}','TEST','link');`)
  }
  await db.exec(`
    insert into payment_logs(id,user_id,package_id,amount,credits,provider,environment,provider_product_id,provider_checkout_session_id,created_at)
    values ('${id}','${user}','basic',100,10,'dodo','test_mode','prod','cs_${id}','${registered}');
  `)
  async function send(key=id, changes={},type='payment.succeeded',occurred=timestamp) {
    const body=JSON.stringify({type,timestamp:occurred,data:{payload_type:'Payment',status:'succeeded',payment_id:'pay_'+id,
      total_amount:10000,currency:'USD',checkout_session_id:'cs_'+id,product_cart:[{product_id:'prod',quantity:1}],
      metadata:{payment_id:id,user_id:user,package_id:'basic'},...changes}})
    const time=String(Math.floor(Date.now()/1000))
    const sig=createHmac('sha256',atob(secret)).update(key+'.'+time+'.'+body).digest('base64')
    const res=await fetch('http://127.0.0.1:'+server.address().port,{method:'POST',body,headers:{
      'webhook-id':key,'webhook-timestamp':time,'webhook-signature':'v1,'+sig}})
    return [res.status,await res.text()]
  }
  async function check(count,credits=10,paid=timestamp) {
    const row=await query(`select credits,
      (select count(*)::int from affiliate_commissions where payment_id=$1) commissions,
      (select count(*)::int from credit_ledger where reference_id=$1::uuid::text) grants,
      (select provider_paid_at from payment_logs where id=$1) paid
      from profiles where id=$2`,[id,user])
    assert.deepEqual(row,{credits,commissions:count,grants:credits?1:0,paid:paid?new Date(paid):null})
  }
  return {send,check,id,user,href}
}
try {
  await db.query("update affiliate_partners set created_at='2024-10-01' where id=$1",[owner])
  // Settle through the old client before installing registration defaults.
  const legacy=randomUUID(), admin=randomUUID(), reviewer=randomUUID()
  await db.exec(`insert into profiles(id,role) values ('${legacy}','user'),('${admin}','admin'),('${reviewer}','admin');
    insert into affiliate_partners(id,user_id,code,status,created_at)
    values ('${legacy}','${legacy}','LEGACY','active','2024-01-01');
    update affiliate_rules set effective_at='2024-01-01' where partner_id is null and created_by is null`)
  const statement=async actor=>(await query("select affiliate_finance($1,'partner_overview') data",[actor])).data
  async function settle(partner,reference,basis={}) {
    await query("select affiliate_finance($1,'create_batch',$2)",[admin,{
      partner_id:partner,currency:'USD',min_amount:0,simulation:true,...basis}])
    const batchId=(await statement(partner)).batches[0].id
    const view=(await query("select affiliate_finance($1,'admin_overview') data",[reviewer])).data
    const expected_digest=view.batches.find(row=>row.id===batchId).review_digest
    for(const status of ['approved','submitted','paid_simulated']) {
      if(expected_digest && status==='paid_simulated')
        await assert.rejects(query("select affiliate_finance($1,'batch_status',$2)",[reviewer,{
          batch_id:batchId,status,receipt_reference:reference}]),/lookup/i)
      await query("select affiliate_finance($1,'batch_status',$2)",[reviewer,{
        batch_id:batchId,status,expected_digest,receipt_reference:reference,
        lookup:expected_digest && status==='paid_simulated' ? {reference:batchId,version:0,result:'success',currency:'USD',amount_minor:15200} : undefined}])
    }
    return statement(partner)
  }
  const original=await order('2025-01-01T00:00:00Z',null,null,legacy)
  assert.deepEqual(await original.send(),[200,'Payment recorded'])
  await query("select affiliate_finance($1,'verify_net',$2)",[admin,{
    payment_id:original.id,currency:'USD',gross_minor:10000,tax_minor:0,payment_fee_minor:500,
    fx_fee_minor:0,evidence:'SIMULATION: fees',simulation:true}])
  const historical=await settle(legacy,'SIMULATED-A24')
  assert.equal(historical.commissions[0].rule_snapshot.mode,'first_only')
  assert.equal(historical.batches[0].receipt_reference,'SIMULATED-A24')
  await migrate(true)
  await (await import("./test-rehearsal.mjs")).default(db,admin,reviewer)
  const upgraded=await statement(legacy)
  assert.deepEqual(upgraded.batches,historical.batches)
  assert.deepEqual(upgraded.commissions,historical.commissions)
  const repeat=await order('2025-01-30T23:59:59Z',null,original.user,legacy)
  assert.deepEqual(await repeat.send(),[200,'Payment recorded'])
  const mixed=await statement(legacy)
  const current=mixed.commissions.find(c=>c.payment_id===repeat.id)
  assert.equal(current.rule_snapshot.first_order,false)
  assert.equal(current.rule_snapshot.mode,'registration')
  assert.equal(current.rule_snapshot.rate_bps,4000)
  const recent = async () => {
    const sale=await order(new Date(Date.now()-60000).toISOString(),new Date(Date.now()-120000).toISOString())
    assert.equal((await sale.send())[0],200)
    await sale.check(1)
    return sale
  }
  await db.exec(`create or replace function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;`)
  if (pg) await pg.race(db,recent)
  const staff=randomUUID(), mail=await recent()
  const support=async(id,action='lookup',proof='',email='buyer@example.test')=>
    (await query('select support_order_refund($1,$2,$3,$4) result',[id,action,proof,email])).result
  await db.exec(`insert into profiles(id,role) values ('${staff}','admin');
    update auth.users set email='buyer@example.test' where id='${mail.user}';
    set test.uid='${staff}'; set role authenticated`)
  assert.equal((await support(mail.id)).provider_id,'pay_'+mail.id)
  await assert.rejects(support(mail.id,'email','ticket','wrong@example.test'),/Mismatch/)
  await assert.rejects(support(mail.id,'email','  '),/Evidence/)
  const opened=await support(mail.id,'email','mail-123')
  assert.equal(opened.balance,0)
  assert.equal(opened.source,'email')
  assert.equal(opened.intake,'mail-123')
  assert.ok(opened.accepted_at)
  assert.deepEqual(await support(mail.id,'email','second ticket'),opened)
  await db.exec(`set test.uid='${mail.user}'`)
  await assert.rejects(support(mail.id),/Admin required/)
  assert.equal((await query('select request_order_refund($1) s',[mail.id])).s,'pending')
  await db.exec('reset role')
  const reconcile=async(id,total,net,policy='proportional',proof='ticket-16')=>
    (await query('select reconcile_order_loss($1,$2,$3,$4,$5) result',[id,total,net,policy,proof])).result
  if(process.env.SUPPORT_UI) await createRequire(import.meta.url)('./test-support-refund-ui.cjs')(support,async()=>{
    const ui=await recent()
    await db.query("update auth.users set email='buyer@example.test' where id=$1",[ui.user])
    await db.exec(`set role authenticated; set test.uid='${ui.user}'`)
    return {id:ui.id, reconcile, loss:async()=>{
      await db.exec('reset role')
      assert.equal(await verify(ui),'applied')
      assert.equal((await ui.send(randomUUID(),{refund_id:randomUUID(),amount:5000},'refund.succeeded'))[0],200)
      await db.exec('set role authenticated')
    }, login:()=>db.exec(`set test.uid='${staff}'`), finish:()=>db.exec('reset role')}

  })
  const sale=await recent()
  await db.exec(`set test.uid='${sale.user}'; set role authenticated`)
  const request=id=>query('select request_order_refund($1) result',[id])
  await db.exec('reset role; set role anon')
  await assert.rejects(request(sale.id),/permission denied/)
  await assert.rejects(support(null,'pending'),/permission denied/)
  await assert.rejects(db.query('select * from my_refund_orders()'),/permission denied/)
  await db.exec(`reset role;
    create function reject_hold() returns trigger language plpgsql as $$
      begin raise exception 'hold interrupted'; end $$;
    create trigger reject_hold before update on affiliate_commissions for each row execute function reject_hold();
    set role authenticated`)
  await assert.rejects(request(sale.id),/hold interrupted/)
  await db.exec('reset role; drop trigger reject_hold on affiliate_commissions')
  await sale.check(1)
  assert.equal((await query('select status from credit_lots where payment_id=$1',[sale.id])).status,'active')
  await db.exec('set role authenticated')
  assert.deepEqual(await request(sale.id),{result:'pending'})
  assert.deepEqual(await request(sale.id),{result:'pending'})
  await db.exec('reset role')
  assert.deepEqual(await query('select p.credits,c.state,l.status from profiles p join credit_lots l on l.user_id=p.id join affiliate_commissions c on c.payment_id=l.payment_id where l.payment_id=$1',[sale.id]),{credits:0,state:'held',status:'refund_pending'})
  const close=(id,status)=>query("select close_order_refund($1,$2,'synthetic review') result",[id,status])
  await db.exec(`set role authenticated; set test.uid='${owner}'`)
  await assert.rejects(request(sale.id),/Order unavailable/)
  await assert.rejects(close(sale.id,'rejected'),/permission denied/)
  await db.exec('reset role')
  await assert.rejects(query("select consume_credits($1,1,'blocked')",[sale.user]),/Insufficient credits/)
  const other=await order(new Date().toISOString(),null,sale.user)
  assert.equal((await other.send())[0],200)
  await db.exec("update private.order_refunds set accepted_at=now()-interval '40 days'")
  assert.equal((await query("select consume_credits($1,10,'other') balance",[sale.user])).balance,0)
  await db.exec(`set test.uid='${sale.user}'`)
  await assert.rejects(request(other.id),/Order ineligible/)
  await db.exec("set role service_role")
  await close(sale.id,'rejected')
  await close(sale.id,'rejected')
  await db.exec('reset role')
  assert.equal((await query('select credits from profiles where id=$1',[sale.user])).credits,10)
  const refund={refund_id:randomUUID(),amount:10000}
  const partial=await recent()
  await db.exec(`set test.uid='${partial.user}'`)
  await request(partial.id)
  assert.equal((await partial.send(randomUUID(),{refund_id:randomUUID(),amount:2500},'refund.succeeded'))[0],200)
  await db.exec(`set test.uid='${staff}'; set role authenticated`)
  for (const action of ['refunded','rejected']) await assert.rejects(support(partial.id,action,'partial'),/Reconciliation required/)
  const held=await support(partial.id)
  assert.equal(held.status,'pending')
  assert.equal(held.closed_by,null)
  assert.equal(held.events[0].amount_minor,2500)
  await db.exec('reset role')
  assert.equal(await verify(partial),'applied')
  await db.exec('set role authenticated')
  await assert.rejects(reconcile(partial.id,2500,7000),/Mismatch/)
  const resolved=await reconcile(partial.id,2500,7125)
  assert.equal(resolved.balance,7)
  assert.equal(resolved.status,'partial')
  assert.equal(resolved.reversed_minor,950)
  assert.deepEqual(await reconcile(partial.id,2500,7125),resolved)
  await db.exec('reset role')
  assert.equal((await partial.send(randomUUID(),{refund_id:randomUUID(),amount:2500},'refund.succeeded'))[0],200)
  await db.exec('set role authenticated')
  await assert.rejects(reconcile(partial.id,2500,7125),/Mismatch/)
  const second=await reconcile(partial.id,5000,4750)
  assert.equal(second.balance,5)
  assert.equal(second.reversed_minor,1900)
  await db.exec('reset role')
  const noShare=await order(new Date().toISOString())
  assert.equal((await noShare.send())[0],200)
  await noShare.check(0)
  await db.exec(`set test.uid='${noShare.user}'`)
  await request(noShare.id)
  await assert.rejects(close(noShare.id,'refunded'),/Reconciliation required/)
  assert.deepEqual(await noShare.send(randomUUID(),refund,'refund.succeeded'),[200,'Recorded for reconciliation'])
  await close(noShare.id,'refunded')
  await close(noShare.id,'refunded')
  assert.equal((await query('select credits from profiles where id=$1',[noShare.user])).credits,0)
  const early=await order(new Date(Date.now()-10000).toISOString(),new Date(Date.now()-20000).toISOString())
  const key=randomUUID(), fact={...refund,refund_id:randomUUID()}
  for(let i=0;i<2;i++) assert.equal((await early.send(key,fact,'refund.succeeded'))[0],200)
  assert.equal((await early.send())[0],200)
  await db.exec(`set test.uid='${early.user}'`)
  await assert.rejects(request(early.id),/Order ineligible/)
  const dispute={dispute_id:randomUUID(),amount:10000}
  for(const type of ['dispute.lost','dispute.opened']) assert.equal((await early.send(randomUUID(),dispute,type))[0],200)
  assert.deepEqual(await query('select state,reversed_minor::int from affiliate_commissions where payment_id=$1',[early.id]),{state:'held',reversed_minor:0})
  assert.equal(await verify(early),'applied')
  await db.exec(`set test.uid='${staff}'; set role authenticated`)
  const earlyLoss=await reconcile(early.id,10000,0)
  assert.equal(earlyLoss.balance,0)
  assert.equal(earlyLoss.reversed_minor,3800)
  assert.deepEqual(await reconcile(early.id,10000,0),earlyLoss)
  await db.exec('reset role')
  assert.equal((await early.send(randomUUID()))[0],200)
  await db.exec('set role authenticated')
  assert.deepEqual(await reconcile(early.id,10000,0),earlyLoss)
  await db.exec('reset role')
  const list=async()=> (await db.query('select * from my_refund_orders()')).rows
  for(const [seconds,eligible] of [[336*3600,false],[336*3600-1,true]]) {
    const boundary=await order(new Date(Date.now()-seconds*1000).toISOString())
    assert.equal((await boundary.send())[0],200)
    await db.exec(`set test.uid='${boundary.user}'; set role authenticated`)
    const rows=await list()
    assert.equal(rows.length,1)
    assert.equal(rows[0].eligible,eligible)
    if(eligible) {
      await request(boundary.id)
      assert.equal((await list())[0].refund_status,'pending')
    } else await assert.rejects(request(boundary.id),/Order ineligible/)
    await db.exec('reset role')
  }
  const full=await recent()
  await db.exec(`set test.uid='${full.user}'`)
  await query("select affiliate_finance($1,'verify_net',$2)",[admin,JSON.stringify({
    payment_id:full.id,currency:'USD',gross_minor:10000,tax_minor:0,payment_fee_minor:500,fx_fee_minor:0,evidence:'SIMULATION: fees',simulation:true
  })])
  await request(full.id)
  const webhook=randomUUID()
  assert.equal((await full.send(webhook,{...refund,refund_id:randomUUID()},'refund.succeeded'))[0],200)
  await assert.rejects(close(full.id,'rejected'),/Reconciliation required/)
  const review=(event)=>query("select affiliate_finance($1,'review_event',$2)",[admin,JSON.stringify({
    event_id:event.id,simulation:true,evidence:'SIMULATED REFUND',cumulative_refunded_gross_minor:10000
  })])
  const event=await query('select id from affiliate_provider_events where webhook_id=$1',[webhook])
  await review(event)
  await review(event)
  await db.exec(`set test.uid='${staff}'; set role authenticated`)
  assert.ok((await support(null,'pending')).includes(full.id))
  assert.equal((await support(full.id)).source,'site')
  assert.ok((await support(full.id)).events.some(e=>e.type==='refund.succeeded'))
  for(let i=0;i<2;i++){
    const done=await support(full.id,'refunded','synthetic review')
    assert.equal(done.balance,0)
    assert.equal(done.closed_by,staff)
    assert.equal(done.status,'refunded')
    assert.equal((await support(mail.id,'rejected','declined')).balance,10)
  }
  assert.ok(!(await support(null,'pending')).includes(full.id))
  await assert.rejects(support(mail.id,'refunded','changed'),/Decision conflict/)
  await db.exec(`set test.uid='${mail.user}'`)
  assert.equal((await list())[0].refund_status,'rejected')
  await db.exec(`set test.uid='${full.user}'`)
  assert.equal((await list())[0].refund_status,'refunded')
  await db.exec('reset role')
  await close(full.id,'refunded')
  await close(full.id,'refunded')
  console.log('Support email, site, evidence, replay and balance passed')
  assert.equal((await query('select credits from profiles where id=$1',[full.user])).credits,0)
  const loss=randomUUID()
  assert.equal((await full.send(loss,{...dispute,dispute_id:randomUUID()},'dispute.lost'))[0],200)
  await assert.rejects(review(await query('select id from affiliate_provider_events where webhook_id=$1',[loss])),/overlap|reconciliation|conflict/i)
  assert.deepEqual(await query('select c.reversed_minor::int,sum(l.delta_minor)::int net from affiliate_commissions c join affiliate_ledger l on l.commission_id=c.id where c.payment_id=$1 group by c.id',[full.id]),{reversed_minor:3800,net:0})
  console.log('A08 boundary, hold, release, full refund and A09 provider replay passed')
  const referred=new Set()
  const issued=await query("select '/?partner='||code href,'2024-11-15T00:00:00Z'::timestamptz issued_at from affiliate_partners where id=$1 and status='active'",[owner])
  assert.equal(issued.href,'/?partner=TEST')
  console.log('A17 synthetic issuance',issued.href,issued.issued_at.toISOString())
  for (const [registered,count,cutoff] of [['2025-01-01',0,'2025-01-31'],['2025-02-02',1,'2025-03-04']]) {
    const linked=await order('2025-02-03T00:00:00Z',registered,undefined,owner,issued.href)
    assert.deepEqual(await linked.send(),[200,'Payment recorded'])
    await linked.check(count)
    referred.add(linked.user)
    assert.equal(linked.href,issued.href)
    const source=await query(`select a.code_snapshot code, a.partner_id partner,
      (u.created_at+interval '720 hours')::date::text cutoff,
      (u.created_at>$2::timestamptz+interval '720 hours') old
      from affiliate_attributions a join auth.users u on a.user_id=u.id
      where u.id=$1 and a.source='link'`,[linked.user,issued.issued_at])
    assert.deepEqual(source,{code:'TEST',partner:owner,cutoff,old:true})
    console.log('A17 registered',registered,'exclusive UTC cutoff',source.cutoff)
    if (process.env.ORDER_UI && count===1) await createRequire(import.meta.url)("./test-affiliate-devices.cjs")("http://127.0.0.1:"+server.address().port,linked.user,query,login)
  }
  assert.equal(referred.size,2)
  console.log('A17 same link, separate registration windows passed')
  const outside=await order('2025-01-31T00:00:00Z')
  assert.deepEqual(await outside.send(),[200,'Payment recorded'])
  await outside.check(0)
  const missing=await order()
  assert.deepEqual(await missing.send(),[200,'Payment recorded; commission requires evidence'])
  await missing.check(0)
  for(const registration of [null,'infinity']) {
    const unknown=await order('2025-01-04T00:00:00Z')
    await db.query('update auth.users set created_at=$2 where id=$1',[unknown.user,registration])
    assert.deepEqual(await unknown.send(),[200,'Payment recorded; commission requires evidence'])
    await unknown.check(0)
  }
  const inside=await order('2025-01-30T23:59:59.999Z')
  const ok=[200,'Payment recorded']
  assert.equal((await inside.send(randomUUID(),{},'payment.failed'))[0],200)
  await db.exec(`create function interrupt() returns trigger language plpgsql as $$
    begin raise exception 'grant interrupted'; end $$;
    create trigger interrupt before insert on credit_ledger for each row execute function interrupt()`)
  assert.equal((await inside.send())[0],500)
  await inside.check(0,0)
  await db.exec('drop trigger interrupt on credit_ledger')
  assert.deepEqual(await Promise.all([inside.send(),inside.send()]),[ok,ok])
  assert.equal((await inside.send(randomUUID(),{},'payment.cancelled'))[0],200)
  assert.deepEqual(await inside.send(randomUUID()),ok)
  await inside.check(1)
  assert.equal((await inside.send(undefined,{total_amount:999}))[0],409)
  await inside.check(1)
  console.log('A06 recovery, replay, conflict and A21 window passed')
  const start=await order('2025-01-01T00:00:00Z')
  assert.deepEqual(await start.send(),ok)
  await start.check(1)
  const mismatch=await order('2025-01-02T00:00:00Z')
  assert.equal((await mismatch.send(undefined,{total_amount:1}))[0],409)
  await mismatch.check(0,0,null)
  console.log('Amount mismatch rejected before grant')
  // Replay the installed global default before any scoped policy takes effect.
  const creator=randomUUID()
  await db.exec(`insert into profiles(id) values ('${creator}');
    insert into affiliate_partners(id,user_id,code,status,created_at)
    values ('${creator}','${creator}','${'W'.repeat(64)}','active','2024-01-01')`)
  const financeView=async action=>(await query('select affiliate_finance($1,$2) data',[reviewer,action])).data
  const missingRegistration=(await financeView('admin_overview')).payment_fact_issues.filter(i=>i.reason_code==='registration_time_required')
  assert.equal(missingRegistration.length,2)
  const empty=await statement(creator)
  assert.deepEqual(empty.payment_fact_issues,[])
  const restored=missingRegistration[0].payment_id
  await db.query("update auth.users set created_at='2025-01-01' where id=(select user_id from payment_logs where id=$1)",[restored])
  await financeView('sync_payments')
  assert.ok((await statement(owner)).commissions.some(c=>c.payment_id===restored))
  assert.ok(!(await financeView('admin_overview')).payment_fact_issues.some(i=>i.payment_id===restored))
  const purchases=[]
  for(const time of ['01T00:00:00','08T00:00:00','15T00:00:00','30T23:59:59','31T00:00:00','31T00:00:01']) {
    const payment=await order('2025-01-'+time+'Z',null,purchases[0]?.user,creator)
    purchases.push(payment)
    assert.deepEqual(await payment.send(),ok)
    await payment.check(purchases.length<=4?1:0,purchases.length*10)
  }
  async function verify(payment, fee=500) {
    const {result}=await query('select affiliate_verify_net_command($1,$2,$3) result',[reviewer,randomUUID(),{
      payment_id:payment.id,currency:'USD',gross_minor:10000,tax_minor:0,payment_fee_minor:fee,
      fx_fee_minor:0,evidence:'private-cost',simulation:true}])
    return result.category
  }
  for(const payment of purchases.slice(0,4)) assert.equal(await verify(payment),'applied')
  const late=await order('2025-02-01T00:00:00Z',null,null,creator)
  assert.deepEqual(await late.send(),ok)
  await late.check(0)
  const visitor=randomUUID()
  for(const visitor_id of [visitor,visitor,randomUUID()]) {
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/affiliate',{
      method:'POST',body:JSON.stringify({action:'validate_candidate',code:'W'.repeat(64),visitor_id})})
    assert.ok((await response.json()).token)
  }
  const bill=await statement(creator)
  const overview=(actor,action='partner_overview')=>fetch('http://127.0.0.1:'+server.address().port+(action.endsWith('_statement')?'/commands':'/affiliate'),{
    method:'POST', headers:actor?{Authorization:'Bearer '+actor}:{},
    body:JSON.stringify({action,partner_id:owner})
  })
  assert.equal((await overview()).status,401)
  assert.equal((await overview(late.user)).status,403)
  const online=await (await overview(creator)).json()
  assert.deepEqual(online.traffic,{clicks:3,visitors:2,registrations:2})
  assert.deepEqual(online,bill)
  const download=await overview(creator,'partner_statement')
  assert.equal(download.status,200)
  const file=await download.json()
  assert.deepEqual(file.balances,[{currency:'USD',ledger_minor:'15200',paid_minor:'0',closing_minor:'15200'}])
  assert.equal(file.entries.length,4)
  assert.equal(file.timezone,'UTC')
  assert.equal(file.entries[0].window_hours,720)
  assert.doesNotMatch(JSON.stringify(file),/[a-f0-9]{8}-[a-f0-9]{4}-|@|receipt|evidence|partner_id/)
  assert.equal((await overview(late.user,'partner_statement')).status,403)
  assert.deepEqual(await statement(creator),bill)
  await db.query('delete from private.affiliate_candidates where partner_id=$1',[creator])
  assert.deepEqual((await statement(creator)).traffic,online.traffic)
  assert.equal(online.membership?.code,'W'.repeat(64))
  assert.equal(online.membership.can_share,true)
  assert.equal(bill.registration_count,2)
  assert.equal(bill.verified_buyers,1)
  assert.deepEqual(bill.current_policy,{rate_bps:4000,window_hours:720,freeze_hours:720})
  assert.equal(bill.commissions.filter(c=>c.rule_snapshot.first_order).length,1)
  assert.equal(bill.commissions.find(c=>c.rule_snapshot.first_order).payment_id,purchases[0].id)
  assert.equal(bill.commissions.length,4)
  assert.equal(bill.summary[0].verified_minor,15200)
  for(const row of bill.commissions) {
    assert.equal(row.commission_minor,3800)
    assert.equal(row.rule_snapshot.mode,'registration')
    assert.equal(row.rule_snapshot.window_hours,720)
    assert.equal(Date.parse(row.mature_at)-Date.parse(row.paid_at),2592000000)
  }
  assert.equal(JSON.stringify(bill).includes('private-cost'),false)
  assert.ok((await statement(owner)).commissions.every(c=>c.partner_id===owner))
  console.log('A19 four purchases, one customer and A20 inclusive start, exclusive cutoff passed')
  async function reverse(payment,partner,amount) {
    const row=async()=>(await statement(partner)).commissions.find(c=>c.payment_id===payment.id)
    const before=await row()
    const key=randomUUID(), data={...refund,refund_id:randomUUID()}
    for(let i=0;i<2;i++) assert.deepEqual(await payment.send(key,data,'refund.succeeded','2025-02-02T00:00:00Z'),[200,'Recorded for reconciliation'])
    const event=(await financeView('admin_overview')).events.find(e=>e.webhook_id===key)
    await review(event)
    await review(event)
    if(partner===creator) {
      await db.exec(`set test.uid='${staff}'; set role authenticated`)
      const loss=await reconcile(payment.id,10000,0)
      assert.equal(loss.balance,payment===purchases[3]?50:0)
      assert.equal(loss.reversed_minor,amount)
      assert.deepEqual(await reconcile(payment.id,10000,0),loss)
      await db.exec('reset role')
    }
    const after=await row()
    assert.equal(after.paid_at,before.paid_at)
    assert.equal(after.reversed_minor,amount)
    assert.equal(after.mature_at,before.mature_at)
    assert.deepEqual(after.rule_snapshot,before.rule_snapshot)
  }
  const campaign=randomUUID()
  await db.exec(`insert into profiles(id) values ('${campaign}');
    insert into affiliate_partners(id,user_id,code,status,created_at)
    values ('${campaign}','${campaign}','EIGHT','active','2024-01-01')`)
  const first=await order('2025-01-02T00:00:00Z',null,null,campaign)
  const campaignRepeat=await order('2025-01-03T00:00:00Z',null,first.user,campaign)
  const campaignSecond=await order('2025-01-04T00:00:00Z',null,null,campaign)
  for(let i=0;i<6;i++) await order('2025-01-05T00:00:00Z',null,null,campaign)
  for(const payment of [first,campaignRepeat,campaignSecond]) {
    assert.deepEqual(await payment.send(),ok)
    assert.equal(await verify(payment,payment===campaignSecond?1500:500),'applied')
  }
  async function conversion(buyers,orders,net_minor,commission_minor) {
    const view=await statement(campaign)
    assert.equal(view.traffic.registrations,8)
    assert.deepEqual(view.conversions,[{currency:'USD',buyers,orders,net_minor,commission_minor}])
    const adminView=await financeView('admin_overview')
    return adminView.conversions.find(row=>row.currency==='USD')
  }
  assert.equal((await overview(campaign,'admin_overview')).status,403)
  const adminReport=await (await overview(admin,'admin_overview')).json()
  assert.deepEqual(adminReport.conversions,(await financeView('admin_overview')).conversions)
  await db.exec('begin')
  await db.query("update affiliate_commissions set currency='EUR' where payment_id=$1",[campaignSecond.id])
  assert.deepEqual((await statement(campaign)).conversions,[
    {currency:'EUR',buyers:1,orders:1,net_minor:8500,commission_minor:3400},
    {currency:'USD',buyers:1,orders:2,net_minor:19000,commission_minor:7600}])
  await db.exec('rollback')
  const beforeRefund=await conversion(2,3,27500,11000)
  await reverse(campaignRepeat,campaign,3800)
  const afterRefund=await conversion(2,2,18000,7200)
  assert.deepEqual(afterRefund,{...beforeRefund,orders:beforeRefund.orders-1,
    net_minor:beforeRefund.net_minor-9500,commission_minor:beforeRefund.commission_minor-3800})
  await reverse(first,campaign,3800)
  await conversion(1,1,8500,3400)
  console.log('A23 eight registrations, 2/3/275/110 → 2/2/180/72 → 1/1/85/34 passed')
  await reverse(original,legacy,3800)
  assert.deepEqual((await statement(legacy)).batches,historical.batches)
  console.log('A24 pre-upgrade paid batch, legacy refund and registration repeat passed')
  const paidBill=await settle(creator,'SIMULATED-A22',{cutoff_at:new Date().toISOString(),arrival_evidence:'Synthetic deposit'})
  assert.equal(paidBill.batches[0].amount_minor,15200)
  await reverse(purchases[3],creator,3800)
  const afterPaid=await statement(creator)
  assert.equal((await overview(creator,'audit_statement')).status,403)
  await db.exec('begin read only')
  const adjusted=await (await overview(creator,'partner_statement')).json()
  assert.deepEqual(adjusted.balances,[{currency:'USD',ledger_minor:'11400',paid_minor:'15200',closing_minor:'-3800'}])
  const audit=await (await overview(admin,'audit_statement')).json()
  const paid=audit.batches.find(row=>row.receipt_reference==='SIMULATED-A22')
  assert.equal(paid.approved_by,reviewer)
  assert.equal(paid.created_by,admin)
  assert.equal(paid.lookup_result,'success')
  assert.equal(paid.ledger_ids.length,4)
  assert.ok(audit.history.some(row=>row.details.batch_id===paid.id && row.details.lookup?.result==='success'))
  const entries=audit.entries.filter(row=>row.partner_id===creator)
  assert.equal(entries.length,5)
  assert.ok(entries.every(row=>row.rule_id))
  assert.equal(entries.reduce((sum,row)=>sum+BigInt(row.delta_minor),0n)-BigInt(paid.amount_minor),-3800n)
  for(const balance of audit.balances) {
    const sum=audit.entries.filter(e=>e.currency===balance.currency).reduce((n,e)=>n+BigInt(e.delta_minor),0n)
    const paidSum=audit.batches.filter(b=>b.currency===balance.currency && b.status==='paid_simulated').reduce((n,b)=>n+BigInt(b.amount_minor),0n)
    assert.equal(sum-paidSum,BigInt(balance.closing_minor))
  }
  await db.exec('rollback')
  console.log('A16 masked statement and audit trace, USD 11400 - 15200 = -3800 passed')
  assert.deepEqual(afterPaid.batches,paidBill.batches)
  assert.equal(afterPaid.summary[0].eligible_minor,-3800)
  await db.query("update affiliate_partners set status='suspended' where id=$1",[creator])
  const paused=await (await overview(creator)).json()
  assert.deepEqual(paused.membership,{id:creator,status:'suspended',can_share:false,code:null})
  assert.equal(paused.summary[0].eligible_minor,-3800)
  await db.query("update affiliate_partners set status='active' where id=$1",[creator])
  if (process.env.ORDER_UI) await createRequire(import.meta.url)('./test-registration-orders-ui.cjs')(online,creator,legacy,mixed,paused,empty,afterPaid,purchases[3].id,overview)
  const unpaid=await order('2025-01-30T23:59:59Z',null,null,creator)
  assert.deepEqual(await unpaid.send(),ok)
  assert.equal(await verify(unpaid),'applied')
  assert.equal((await statement(creator)).summary[0].eligible_minor,0)
  await reverse(unpaid,creator,3800)
  const cutoffAfterRefund=await order('2025-01-31T00:00:00Z',null,unpaid.user,creator)
  assert.deepEqual(await cutoffAfterRefund.send(),ok)
  await cutoffAfterRefund.check(0,10)
  assert.equal((await statement(creator)).summary[0].eligible_minor,-3800)
  // Exactly at cutoff there is no commission. A late opening still belongs to the reviewed ticket.
  const outsideTicket={dispute_id:randomUUID(),amount:10000}
  assert.equal((await cutoffAfterRefund.send(randomUUID(),outsideTicket,'dispute.lost','2025-02-04T00:00:00Z'))[0],200)
  await db.exec(`set test.uid='${staff}'; set role authenticated`)
  const outsideLoss=await reconcile(cutoffAfterRefund.id,10000,0)
  assert.equal(outsideLoss.balance,0)
  await db.exec('reset role')
  assert.equal((await cutoffAfterRefund.send(randomUUID(),outsideTicket,'dispute.opened','2025-02-03T00:00:00Z'))[0],200)
  await db.exec('set role authenticated')
  assert.ok((await support(cutoffAfterRefund.id)).events.every(e=>e.resolved))
  const outsideReplay=await reconcile(cutoffAfterRefund.id,10000,0)
  assert.ok(outsideReplay.events.every(e=>e.resolved))
  assert.equal(outsideReplay.balance,0)
  await db.exec('reset role')
  assert.equal((await cutoffAfterRefund.send(randomUUID(),outsideTicket,'dispute.challenged','2025-01-30T23:59:59Z'))[0],200)
  await db.exec('set role authenticated')
  assert.ok((await support(cutoffAfterRefund.id)).events.some(e=>e.type==='dispute.challenged' && !e.resolved))
  await assert.rejects(reconcile(cutoffAfterRefund.id,10000,0),/Reconciliation required/)
  await db.exec('reset role')
  console.log('A22 signed refunds, unpaid reversal and paid carry with original receipt passed')
  for(const [payment,policy,net,reversal] of [[purchases[2],'proportional',4750,1900],[purchases[1],'retained',4500,2000]]) {
    const when='2025-03-01T00:00:00Z'
    const half={refund_id:randomUUID(),amount:5000}
    for(let i=0;i<2;i++) assert.equal((await payment.send(randomUUID(),half,'refund.succeeded',when))[0],200)
    await db.exec(`set test.uid='${payment.user}'; set role authenticated`)
    await assert.rejects(reconcile(payment.id,5000,net,policy),/Admin required/)
    await db.exec(`set test.uid='${staff}'`)
    const part=await reconcile(payment.id,5000,net,policy)
    assert.equal(part.reversed_minor,reversal)
    await db.exec('reset role')
    const ticket={dispute_id:randomUUID(),amount:5000}
    assert.equal((await payment.send(randomUUID(),ticket,'dispute.lost',when))[0],200)
    if(policy==='retained') assert.equal((await payment.send(randomUUID(),ticket,'dispute.opened',when))[0],200)
    await db.exec('set role authenticated')
    const combined=await reconcile(payment.id,5000,net,policy,'same loss')
    assert.equal(combined.status,'chargeback')
    assert.equal(combined.balance,part.balance)
    assert.equal(combined.reversed_minor,reversal)
    await db.exec('reset role')
    // An older notice arrives after the terminal loss was reviewed.
    assert.equal((await payment.send(randomUUID(),ticket,'dispute.opened','2025-02-28T00:00:00Z'))[0],200)
    await db.exec('set role authenticated')
    const replayed=await reconcile(payment.id,5000,net,policy,'same loss')
    assert.ok(replayed.events.every(e=>e.resolved))
    assert.equal(replayed.balance,part.balance)
    assert.equal(replayed.reversed_minor,reversal)
    await db.exec('reset role')
    const updated=await statement(creator)
    assert.deepEqual(updated.batches,paidBill.batches)
    assert.equal(updated.summary[0].eligible_minor,policy==='proportional' ? -5700 : -7700)
    assert.equal(updated.commissions.find(c=>c.payment_id===payment.id).reversed_minor,reversal)
  }
  console.log('D04 separate fee candidates and overlapping disputes passed')
  for(const cutoffFirst of [false,true]) {
    const cutoff=await order('2025-01-31T00:00:00Z',null,null,creator)
    const last=await order('2025-01-30T23:59:59Z',null,cutoff.user,creator)
    const first=await order('2025-01-01T00:00:00Z',null,cutoff.user,creator)
    if(cutoffFirst) assert.deepEqual(await cutoff.send(),ok)
    assert.deepEqual(await last.send(),ok)
    assert.equal(await verify(last),'applied')
    const before=(await statement(creator)).commissions.find(c=>c.payment_id===last.id)
    assert.equal(before.commission_minor,3800)
    assert.equal(before.rule_snapshot.first_order,true)
    const initial=await first.send()
    const replay=await first.send(randomUUID())
    const verified=await verify(first)
    assert.deepEqual({initial,replay,verified},{initial:ok,replay:ok,verified:'applied'})
    if(!cutoffFirst) assert.deepEqual(await cutoff.send(),ok)
    await cutoff.check(0,30)
    await first.check(1,30)
    await last.check(1,30)
    const rows=(await statement(creator)).commissions.filter(c=>[first.id,last.id,cutoff.id].includes(c.payment_id))
    assert.equal(rows.length,2)
    assert.equal(rows.reduce((total,c)=>total+c.commission_minor,0),7600)
    for(const row of rows) {
      assert.equal(row.state,'verified')
      assert.equal(row.commission_minor,3800)
      assert.equal(row.rule_snapshot.first_order,row.payment_id===first.id)
    }
  }
  console.log('A19–21 reversed notifications with cutoff first or last, 30 credits and 7600 cents passed')
  const partner=randomUUID()
  await db.exec(`insert into profiles(id) values ('${partner}');
    insert into affiliate_partners(id,user_id,code,status) values ('${partner}','${partner}','POLICY','active');
    insert into affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by)
    values ('${partner}',2000,0,'first_only','2024-01-01','${partner}')`)
  await (await import('./test-affiliate-policy.mjs')).testPolicy({
    db, query, owner:partner, reverse, order:(time,user)=>order(time,null,user,partner)
  })
  await db.exec(`grant all on payment_logs, profiles, credit_lots, credit_ledger to service_role; alter table auth.users add email_confirmed_at timestamptz;
    create function seed_profile() returns trigger language plpgsql as $$
    begin insert into profiles(id) values(new.id); return new; end $$;
    create trigger seed_profile after insert on auth.users for each row execute function seed_profile()`)
  await db.exec('set role authenticated')
  await assert.rejects(query("select affiliate_statement($1,'audit_statement','{}')",[admin]),{code:'42501'})
  await db.exec('reset role; set role service_role')
  const report=await query("select affiliate_statement($1,'audit_statement','{}') data",[admin])
  assert.ok(report.data.history.length)
  await db.exec('reset role')
  try { await db.exec(read('tests/affiliate_payment_fact_inbox.test.sql')) }
  catch(e) { throw Error(e.message+' '+e.where) }
  console.log('Payment fact SQL passed')
  for (const test of ['admin_settings_command','finance','fee_review','command_verify_net','limited_repeat','maturity']) {
    try { await db.exec(read('tests/affiliate_'+test+'.test.sql')) }
    catch(e) { throw Error(test+' '+e.message+' '+e.where) }
    console.log(test+' SQL passed')
  }
} finally {
  server.close()
  await db.close()
}
