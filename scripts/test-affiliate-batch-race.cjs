// NODE_PATH=<isolated pg@8 install>/node_modules node scripts/test-affiliate-batch-race.cjs /private/socket port
// Requires a disposable, socket-only cluster with roles anon, authenticated and service_role (BYPASSRLS).
const { Client } = require('pg')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const fs = require('node:fs')
const [host, port] = process.argv.slice(2)
assert(host?.startsWith('/') && /^\d+$/.test(port))
const database = 'race_' + randomUUID().replaceAll('-', '')
const client = (name = database) => new Client({ host, port, user: 'postgres', database: name })
const read = (path) => fs.readFileSync(__dirname + '/../server/supabase/' + path, 'utf8')
const one = async (db, sql, args) => (await db.query(sql, args)).rows[0].result

async function fixture(db) {
  const [admin, owner, customer, partner, payment] = Array.from({ length: 5 }, () => randomUUID())
  const reviewer = randomUUID()
  const tag = payment.slice(0, 8)
  await db.query(`
    insert into auth.users(id,created_at) values ('${reviewer}',now()),('${admin}',now()),('${owner}',now()),('${customer}',now()-interval '51 days');
    update profiles set role='admin' where id in ('${admin}','${reviewer}');
    insert into affiliate_partners(id,user_id,code,status) values ('${partner}','${owner}','R_${tag.toUpperCase()}','active');
    insert into affiliate_attributions(user_id,partner_id,code_snapshot,source) values ('${customer}','${partner}','R_${tag.toUpperCase()}','link');
    insert into affiliate_rules(partner_id,first_bps,repeat_bps,mode,months,effective_at,created_by)
      values ('${partner}',4000,4000,'limited',1,now()-interval '100 days','${admin}');
    insert into payment_logs(id,user_id,package_id,amount,credits,provider,environment,currency,status,fulfillment_status,provider_product_id,provider_checkout_session_id,created_at)
      values ('${payment}','${customer}','simulation',100,10,'dodo','test_mode','USD','pending','pending','prod_${tag}','cs_${tag}',now()-interval '50 days')
  `)
  const fact = {
    payload_type: 'Payment',
    status: 'succeeded',
    payment_id: payment,
    user_id: customer,
    package_id: 'simulation',
    provider_payment_id: 'pay_' + tag,
    checkout_session_id: 'cs_' + tag,
    product_cart: [{ product_id: 'prod_' + tag, quantity: 1 }],
    amount_minor: 10000,
    currency: 'USD',
    occurred_at: new Date(Date.now() - 40 * 86400000).toISOString(),
  }
  assert.equal(
    (
      await one(db, "select record_affiliate_payment_fact('test_mode',$1,repeat('a',64),$2) result", [
        tag,
        fact,
      ])
    ).result,
    'fulfilled',
  )
  const finance = (action, payload) =>
    one(db, 'select affiliate_finance($1,$2,$3) result', [admin, action, payload])
  const command = (conn, action, payload, id = randomUUID()) =>
    one(conn, 'select affiliate_batch_command($1,$2,$3,$4) result', [
      action==='batch_status' ? reviewer : admin,
      id,
      action,
      { ...payload, simulation: true },
    ])
  await finance('verify_net', {
    payment_id: payment,
    currency: 'USD',
    gross_minor: 10000,
    tax_minor: 0,
    payment_fee_minor: 1000,
    fx_fee_minor: 0,
    evidence: 'SIMULATION: fee',
    simulation: true,
  })
  assert.equal(
    (await command(db, 'create_batch', { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', partner_id: partner, currency: 'USD', min_amount: 3500 })).category,
    'applied',
  )
  const refresh = async () =>
    (await finance('admin_overview', {})).batches.find((b) => b.partner_id === partner)
  const {id:batch,review_digest:expected_digest} = await refresh()
  const payload = { expected_digest, batch_id: batch, expected_amount_minor: 3600 }
  assert.equal(
    (await command(db, 'batch_status', { ...payload, status: 'approved', expected_status: 'draft' })).category,
    'applied',
  )
  const submit = (conn, id) =>
    command(conn, 'batch_status', { ...payload, status: 'submitted', expected_status: 'approved' }, id)
  const refund = (conn) =>
    one(
      conn,
      "select record_affiliate_provider_event('test_mode',$1,'refund.succeeded',$2,$3,5000,'USD') result",
      ['evt_' + tag, fact.provider_payment_id, 'refund_' + tag],
    )
  const change = conn => command(conn,'batch_status',{...payload,status:'failed',expected_status:'approved',
    change_account:true,receipt_reference:'Synthetic replacement'})
  const rebuild = async () => {
    const result=await command(db,'create_batch',{cutoff_at:new Date().toISOString(),arrival_evidence:'New proof',partner_id:partner,currency:'USD',min_amount:0})
    return (await finance('admin_overview',{})).batches.find(row=>row.id===result.data.batchId)
  }
  const dispute = conn => one(conn,
    "select record_affiliate_provider_event('test_mode',$1,'dispute.opened',$2,$3,5000,'USD') result",
    ['evt_dispute_'+tag,fact.provider_payment_id,'dispute_'+tag])
  return { batch, refresh, submit, refund, change, rebuild, dispute }
}

async function race(a, b, first, second) {
  await a.query('begin')
  const winner = await first(a)
  const pending = Promise.allSettled([second(b)])
  const until = Date.now() + 5000
  while (!(await one(a, 'select $1=any(pg_blocking_pids($2)) result', [a.processID, b.processID]))) {
    assert(Date.now() < until, 'second transaction never blocked')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  await a.query('commit')
  const [result] = await pending
  if (result.status === 'rejected') throw result.reason
  return [winner, result.value]
}

async function run(a, b) {
  const { batch, refresh, submit, refund } = await fixture(a)
  const id = randomUUID()
  const [sent] = await race(a, b, (c) => submit(c, id), refund)
  assert.equal(sent.category, 'applied')
  assert.equal(sent.data.paymentReference, batch)
  await refund(a)
  assert.equal((await refresh()).status, 'unknown')
  const replay = await submit(a, id)
  assert.equal(replay.category, 'replayed')
  assert.equal(replay.data.paymentReference, batch)
  const retry = await submit(b)
  assert.equal(retry.code, 'VERSION_CHANGED')
  assert.equal(retry.data.paymentReference, batch)
  assert.equal(retry.data.status, 'unknown')
  assert.equal((await refresh()).id, batch)

  const early = await fixture(a)
  const [, stale] = await race(a, b, early.refund, early.submit)
  assert.equal(stale.code, 'VERSION_CHANGED')
  assert.deepEqual(stale.data, { status: 'failed', amountMinor: '3600' })
  await early.refund(b)
  assert.equal((await early.refresh()).status, 'failed')
  assert.equal((await early.submit(a)).category, 'conflict')

  const disputed = await fixture(a)
  await disputed.dispute(a)
  assert.equal((await disputed.refresh()).status,'failed')
  assert.equal((await disputed.submit(b)).code,'VERSION_CHANGED')

  const changed = await fixture(a)
  const [returned, obsolete] = await race(a,b,changed.change,changed.submit)
  assert.equal(returned.category,'applied')
  assert.equal(obsolete.code,'VERSION_CHANGED')
  assert.equal((await changed.refresh()).return_reason,'Synthetic replacement')
  assert.equal((await changed.rebuild()).review.account_version,2)
  const dual = await fixture(a)
  const [winner, loser] = await race(a, b, dual.submit, dual.submit)
  assert.equal(winner.category, 'applied')
  assert.equal(loser.code, 'VERSION_CHANGED')
  assert.equal(loser.data.status, 'submitted')
  assert.equal(loser.data.paymentReference, dual.batch)
  assert.equal((await dual.refresh()).status, 'submitted')
  await race(a, b, dual.refund, dual.refund)
  assert.equal((await dual.refresh()).status, 'unknown')
  assert.equal((await dual.submit(a)).data.paymentReference, dual.batch)

  const lost = await fixture(a)
  const request = randomUUID()
  const send = (conn) => lost.submit(conn, request)
  const [original, duplicate] = await race(a, b, send, send)
  assert.equal(original.category, 'applied')
  assert.equal(duplicate.category, 'replayed')
  assert.equal(duplicate.data.paymentReference, lost.batch)
}

async function main() {
  const root = client('postgres'),
    a = client(),
    b = client()
  await root.connect()
  assert.equal(await one(root, "select current_setting('listen_addresses') result"), '')
  await root.query('create database ' + database)
  try {
    await a.connect()
    await b.connect()
    await setup(a)
    await run(a, b)
    console.log('Batch races passed')
  } finally {
    await a.end()
    await b.end()
    await root.query('drop database ' + database)
    await root.end()
  }
}
async function setup(db) {
  await db.query(`
  create schema auth;
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create table auth.users(email text,email_confirmed_at timestamptz,id uuid primary key, created_at timestamptz, raw_user_meta_data jsonb);
  create table profiles(id uuid primary key, credits int default 0, updated_at timestamptz, role text default 'user', invite_code text, invited_by uuid, full_name text, language text, daily_fortune_claimed_at timestamptz, email text, created_at timestamptz);
  create table ai_configs(key text primary key, value text);
  ${read('schema.sql')
    .match(/CREATE TABLE IF NOT EXISTS public.payment_logs [^;]+;/)[0]
    .replace('uuid_generate_v4', 'gen_random_uuid')}
  ${read('migrations/20260901_credit_ledger.sql').split('CREATE OR REPLACE FUNCTION')[0]}
`)
  await db.query(
    'create function signup() returns trigger language plpgsql as $$begin insert into profiles(id,email) values(new.id,new.email); return new; end$$; create trigger signup after insert on auth.users for each row execute function signup()',
  )
  for (const file of fs.readdirSync(__dirname + '/../server/supabase/migrations').sort())
    if (/^(20260901153148|20260902042017|2026.*affiliate|20261229090000|20261229130000|20261229140000|20261230030000)/.test(file)) {
      try {
        await db.query(read('migrations/' + file))
      } catch (e) {
        console.log(file)
        throw e
      }
    }
  await db.query('update private.affiliate_pilot_settings set restricted=false')
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
