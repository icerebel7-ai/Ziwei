// Disposable synthetic PostgreSQL only, affiliate migrations applied, pilot unrestricted.
// NODE_PATH=/path/to/node_modules node scripts/test-affiliate-carry.cjs /private/socket port
const assert = require('node:assert/strict')
const { randomUUID: id } = require('node:crypto')
const { Client } = require('pg')
const [, , host, port] = process.argv
assert(host?.startsWith('/') && Number(port) > 0)
const connect = () => new Client({ host, port: Number(port), database: 'postgres', user: 'postgres' })
const a = connect(), b = connect()
const reviewer = id(), admin = id(), owner = id(), partner = id(), code = 'FIN_' + id().slice(0,8).toUpperCase()
const query = async (sql, args) => (await a.query(sql, args)).rows[0]
const user = uid => query(`insert into auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
 values($1,$1::uuid||'@example.invalid',now()-interval '41 days',now(),'{}')`,[uid])
const overview = async () => (await query("select affiliate_finance($1,'partner_overview','{}') r",[owner])).r
const batch = client => client.query("select affiliate_batch_command($1,gen_random_uuid(),'create_batch',$2) r",
 [admin,{cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', partner_id:partner,currency:'USD',simulation:true,min_amount:0}])
async function earn(dollars, target = partner, referral = code) {
  const customer = id(), payment = id()
  await user(customer)
  await query("insert into affiliate_attributions(user_id,partner_id,code_snapshot,source) values($1,$2,$3,'link')",[customer,target,referral])
  await query(`insert into payment_logs(id,user_id,package_id,amount,credits,status,provider,environment,currency,
    provider_payment_id,provider_amount,provider_currency,fulfillment_status,credited_at)
    values($1,$2,'simulation',$3,10,'completed','dodo','test_mode','USD',$4,$3,'USD','fulfilled',now()-interval '40 days')`,
    [payment,customer,dollars,payment])
  await query("select affiliate_finance($1,'verify_net',$2)",[admin,{payment_id:payment,currency:'USD',
    gross_minor:dollars*100,tax_minor:0,payment_fee_minor:0,fx_fee_minor:0,evidence:'SIMULATION: verified',simulation:true}])
  return payment
}
async function run() {
  await Promise.all([a.connect(),b.connect()])
  await user(admin)
  await user(reviewer)
  await user(owner)
  await query("update profiles set role='admin' where id in ($1,$2)",[admin,reviewer])
  await query("insert into affiliate_partners(id,user_id,code,status) values($1,$2,$3,'active')",[partner,owner,code])
  await query(`insert into affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by)
    values($1,4000,4000,'first_only',now()-interval '100 days',$2)`,[partner,admin])
  const original = await earn(100)
  await batch(a)
  const first = (await overview()).batches[0]
  const {expected_digest} = await query("select x->>'review_digest' expected_digest from jsonb_array_elements(affiliate_finance($1,'admin_overview')->'batches') x where x->>'id'=$2",[reviewer,first.id])
  for (const status of ['approved','submitted','paid_simulated']) {
    await query("select affiliate_batch_command($1,gen_random_uuid(),'batch_status',$2)",[reviewer,{
      expected_digest,batch_id:first.id,status,expected_status:first.status,expected_amount_minor:4000,simulation:true,
      lookup:status==='paid_simulated'?{reference:first.id,version:0,result:'success',currency:'USD',amount_minor:4000}:undefined,
      receipt_reference:status==='paid_simulated'?'SIMULATED-A04':null}])
    first.status=status
  }
  const paid = (await overview()).batches[0]
  assert.equal(paid.receipt_reference,'SIMULATED-A04')
  assert.ok(paid.paid_at,'paid batch has a payment timestamp')
  async function refund(payment, amount) {
    const event = id()
    await query("select record_affiliate_provider_event('test_mode',$1,'refund.succeeded',$2,$3,$4,'USD')",
      [event,payment,id(),amount])
    const row = await query('select id from affiliate_provider_events where webhook_id=$1',[event])
    const {r} = await query("select affiliate_review_command($1,gen_random_uuid(),'review_event',$2) r",
      [admin,{event_id:row.id,simulation:true,evidence:'SIMULATED REFUND',cumulative_refunded_gross_minor:amount}])
    assert.equal(r.code,'EVENT_REVIEWED')
  }
  async function balance(expected) {
    const usd = (await overview()).summary.find(s=>s.currency==='USD')
    assert.equal(usd.eligible_minor,expected)
    assert.equal(usd.commission_due_minor,expected)
  }
  const outsider = id(), second = id(), otherCode = 'ALT_' + code.slice(4)
  await user(outsider)
  await query("insert into affiliate_partners(id,user_id,code,status) values($1,$2,$3,'active')",[second,outsider,otherCode])
  await query(`insert into affiliate_rules(partner_id,first_bps,repeat_bps,mode,effective_at,created_by)
    values($1,4000,4000,'first_only',now()-interval '100 days',$2)`,[second,admin])
  await earn(100,second,otherCode)
  await refund(original,10000)
  await earn(25)
  await balance(-3000)
  await assert.rejects(batch(a),/No eligible amount/)
  // Exercise the zero boundary without changing the next period.
  await a.query('begin')
  await earn(75)
  await balance(0)
  await assert.rejects(batch(a),/No eligible amount/)
  await a.query('rollback')
  await earn(125)
  await balance(2000)
  // Synthetic historical ledger outside the simulated environment.
  const other = await earn(15)
  await query("update affiliate_commissions set environment='live_mode',simulation=false where payment_id=$1",[other])
  await balance(2000)
  await query("update affiliate_commissions set state='held' where payment_id=$1",[other])
  const foreign = await earn(20)
  await query("update affiliate_commissions set currency='EUR',state='held' where payment_id=$1",[foreign])
  await query("update affiliate_ledger set currency='EUR' where commission_id=(select id from affiliate_commissions where payment_id=$1)",[foreign])
  await a.query('begin')
  assert.equal((await batch(a)).rows[0].r.code,'BATCH_CREATED')
  const contender = assert.rejects(batch(b),/An open batch already exists/)
  try {
    const deadline = Date.now()+5000
    while (!(await query('select pg_backend_pid()=any(pg_blocking_pids($1)) blocked',[b.processID])).blocked) {
      assert.ok(Date.now()<deadline,'second batch must wait for the first transaction')
      await new Promise(resolve=>setTimeout(resolve,20))
    }
  } finally {
    await a.query('commit')
  }
  await contender
  const refreshed = await overview()
  assert.equal(refreshed.batches.length,2)
  assert.deepEqual(refreshed.batches.find(x=>x.id===paid.id),paid)
  assert.equal(refreshed.batches.find(x=>x.status==='draft').amount_minor,2000)
  assert.equal(refreshed.summary.find(s=>s.currency==='USD').eligible_minor,0)
  const otherOverview = await query("select affiliate_finance($1,'partner_overview','{}') r",[outsider])
  assert.equal(otherOverview.r.summary[0].eligible_minor,4000)
  assert.deepEqual(otherOverview.r.batches,[])
  console.log('PASS A04: -3000, zero rejected, one 2000 draft, unchanged receipt')
}
run().finally(()=>Promise.all([a.end(),b.end()])).catch(e=>{console.error(e);process.exitCode=1})
