// Node 24+, NODE_PATH as in test-payment-window.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite')
const db = new PGlite()
const read = name => readFileSync('server/supabase/migrations/'+name+'.sql','utf8')
const old = read('20260901_credit_ledger')
const user = crypto.randomUUID()
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create function auth.uid() returns uuid language sql as $$select current_setting('test.uid',true)::uuid$$;
  create table profiles(id uuid primary key, credits int, updated_at timestamptz);
  create table payment_logs(id uuid primary key);
  create table ai_configs(key text primary key,value text);
  ${old.split('CREATE OR REPLACE FUNCTION')[0]}
  ${old.match(/CREATE OR REPLACE FUNCTION public\.consume_credits[\s\S]*?TO service_role;/)[0]}
  ${old.match(/GRANT SELECT ON public.credit_lots[^;]+;/)[0]}
  insert into profiles values ('${user}',14);
  insert into credit_ledger(user_id,kind,delta,balance_after,idempotency_key)
    values ('${user}','consume',-10,14,'consume:old');
`)
const ids = Array.from({length:4},()=>crypto.randomUUID())
for (const [i,kind] of ['signup_trial','referral_reward','purchase','purchase'].entries()) {
  await db.query(`insert into credit_lots(id,user_id,source_kind,original_credits,available_credits,refundable_credits,idempotency_key,created_at)
    values ($1,$2,$3,$4,$4,$5,$6,$7)`,[ids[i],user,kind,i<2?4:3,i<2?0:3,String(i),'2026-01-0'+(i+1)])
}
await db.exec(read('20261229130000_checkout_credit_trace'))
const spend = () => db.exec(`set role service_role; select consume_credits('${user}',10,'draw'); reset role`)
// A frozen purchase must not leak into the spend. Roll back earlier deductions.
await db.exec(`update credit_lots set status='refund_pending' where id='${ids[3]}'`)
await assert.rejects(db.exec(`select consume_credits('${user}',12,'blocked')`),/reconciliation failed/)
await db.exec(`update credit_lots set status='active' where id='${ids[3]}'`)
await spend()
const rows = async sql => (await db.query(sql)).rows
assert.deepEqual(await rows("select delta,balance_after,metadata from credit_ledger where reference_id='draw'"),[{
  delta:-10,balance_after:4,metadata:{allocations:[2,3,0].map(i=>({lot_id:ids[i],credits:i===0?4:3}))}
}])
await spend()
await assert.rejects(db.exec(`select consume_credits('${user}',1,'draw')`),/reference conflict/)
assert.deepEqual(await rows('select credits from profiles'),[{credits:4}])
assert.deepEqual(await rows('select available_credits,refundable_credits from credit_lots order by created_at'),
  [0,4,0,0].map(available_credits=>({available_credits,refundable_credits:0})))
assert.deepEqual(await rows("select metadata from credit_ledger where idempotency_key='consume:old'"),
  [{metadata:{allocation_status:'reconciliation_required'}}])
await db.exec(`grant usage on schema auth to authenticated;
  set role authenticated; set test.uid='${user}'`)
assert.equal((await rows('select * from credit_ledger')).length,2)
await db.exec(`set test.uid='${crypto.randomUUID()}'`)
assert.deepEqual(await rows('select * from credit_ledger'),[])
await assert.rejects(db.exec(`set role authenticated; select consume_credits('${user}',1,'other')`),/permission denied/)
await db.close()
console.log('A14 credit trace passed')
