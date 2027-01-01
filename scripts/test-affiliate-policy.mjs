import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

export async function testPolicy({db, query, owner, order, reverse}) {
  const a=randomUUID(), b=randomUUID()
  await db.exec(`insert into profiles(id,role) values ('${a}','admin'),('${b}','admin')`)
  const command=async (actor,action,payload,key=randomUUID()) =>
    (await query('select affiliate_admin_settings_command($1,$2,$3,$4) result',[actor,key,action,payload])).result
  const overview=async (actor=a) => (await query('select affiliate_finance($1,$2) result',
    [actor,actor===owner?'partner_overview':'admin_overview'])).result
  const draft={partner_id:owner,rate_bps:4000,window_hours:720,freeze_hours:720,cycle_days:30,
    minimum_minor:2000,limit_minor:5000,payout_enabled:false,reason:'Synthetic trial',
    effective_at:new Date(Date.now()+60000).toISOString()}
  const key=randomUUID()
  assert.equal((await command(a,'propose_policy',draft,key)).category,'applied')
  assert.equal((await command(a,'propose_policy',draft,key)).category,'replayed')
  assert.equal((await command(a,'propose_policy',{...draft,rate_bps:0},key)).category,'conflict')
  await assert.rejects(command(owner,'propose_policy',draft),{code:'42501'})
  const [pending]=(await overview()).policies
  assert.equal(pending.proposer,a)
  const review={id:pending.id}
  await assert.rejects(command(a,'approve_policy',review),{code:'42501'})
  await assert.rejects(command(owner,'approve_policy',review),{code:'42501'})
  const approval=randomUUID()
  await command(b,'approve_policy',review,approval)
  assert.equal((await command(b,'approve_policy',review,approval)).category,'replayed')
  await assert.rejects(command(b,'approve_policy',review))
  assert.equal((await overview()).policies[0].reviewer,b)
  assert.equal((await overview(owner)).policies,undefined)
  for (const invalid of [{minimum_minor:-1},{rate_bps:10001},{cycle_days:0},{window_hours:0},
    {freeze_hours:0},{limit_minor:1999},{payout_enabled:'true'},{deduplicate:false},{reason:' '}]) {
    await assert.rejects(command(a,'propose_policy',{...draft,...invalid}))
  }
  await assert.rejects(command(a,'save_rules',{mode:'lifetime',first_bps:1,repeat_bps:1}))
  assert.equal((await overview(owner)).current_policy,null)
  await assert.rejects(query("select affiliate_finance($1,'save_rules',$2)",[a,{mode:'lifetime',first_bps:1,repeat_bps:1}]))
  await db.exec('set role authenticated')
  try { await assert.rejects(command(a,'propose_policy',draft),{code:'42501'}) }
  finally { await db.exec('reset role') }
  // Advance only the synthetic schedule, retaining exact payment instants.
  await db.exec(`update private.affiliate_policies set proposed_at='2024-12-01',reviewed_at='2024-12-02',effective_at='2025-01-02'`)
  const old=await order('2025-01-01T12:00:00Z')
  const repeat=await order('2025-01-02T00:00:00Z',old.user)
  for(const payment of [old,repeat]) assert.equal((await payment.send())[0],200)
  const rows=(await overview(owner)).commissions
  const current=rows.find(c=>c.payment_id===repeat.id)
  assert.equal(current.rule_snapshot.rule_id,pending.id)
  assert.equal(current.rule_snapshot.rate_bps,4000)
  assert.equal(current.rule_snapshot.first_order,false)
  assert.equal(new Date(current.mature_at).toISOString(),'2025-02-01T00:00:00.000Z')
  assert.notEqual(rows.find(c=>c.payment_id===old.id).rule_snapshot.rule_id,pending.id)
  console.log('A24 policy review and repeat passed')
  const verify=(payment,fee)=>query("select affiliate_finance($1,'verify_net',$2)",[a,{
    payment_id:payment.id,currency:'USD',gross_minor:10000,tax_minor:0,payment_fee_minor:fee,
    fx_fee_minor:0,evidence:'SIMULATION: synthetic costs',simulation:true}])
  const draftBatch={partner_id:owner,currency:"USD",min_amount:0,simulation:true,cutoff_at:"2025-02-02T00:00:00Z",arrival_evidence:"Synthetic bank statement"}
  const batch=(changes={},request=randomUUID())=>query("select affiliate_batch_command($1,$2,'create_batch',$3)",[a,request,{...draftBatch,...changes}])
  await verify(repeat,5002)
  assert.equal((await overview(owner)).summary[0].eligible_minor,1999)
  await assert.rejects(batch(),/below threshold/)
  // Give the synthetic workspace the same reviewed terms for this transaction only.
  await db.exec('begin')
  try {
    await db.query('update private.affiliate_policies set partner_id=null where id=$1',[pending.id])
    await db.query('insert into private.affiliate_rehearsal_members values ($1,$2)',[a,randomUUID()])
    const step=async (action,payload)=>(await query('select affiliate_rehearsal_command($1,$2,$3,$4) result',
      [a,action,randomUUID(),payload])).result.data
    const solo={mode:'solo',registered:'2026-01-01',fee:0}
    async function ready(gross,parent={}) {
      const {id}=await step(parent.id?'append_order':'create',{...solo,...parent,gross,delay:0})
      await step('mature',{id})
      return {id}
    }
    async function rejected(action,target,message) {
      await db.exec('savepoint denied')
      await assert.rejects(step(action,target),message)
      await db.exec('rollback to denied')
    }
    const historical=await ready(4998,{registered:'2023-01-01'})
    await rejected('draft',historical,/below threshold/)
    await rejected('draft',await ready(4998),/below threshold/)
    await rejected('draft',await ready(12503),/limit exceeded/)
    const stopped=await ready(5000)
    const active=await ready(5000)
    for(const target of [active,stopped]){
      assert.equal((await step('draft',target)).batch_minor,2000)
      await step('approve',target)
    }
    await rejected('pay',stopped,/submission disabled/)
    await db.query('update private.affiliate_policies set payout_enabled=true where id=$1',[pending.id])
    await db.query('update private.affiliate_policies set minimum_minor=2001 where id=$1',[pending.id])
    await rejected('pay',active,/outside approved bounds/)
    await db.query('update private.affiliate_policies set minimum_minor=2000 where id=$1',[pending.id])
    const unknown=await step('pay_unknown',active)
    await db.query('update private.affiliate_policies set payout_enabled=false where id=$1',[pending.id])
    for(const action of ['pay','pay_unknown']) await rejected(action,stopped,/submission disabled/)
    for(const action of ['processing','mismatch','reconcile']){
      const lookup=await step(action,active)
      assert.equal(lookup.attempt_id,unknown.attempt_id)
      assert.equal(lookup.status,action==='reconcile'?'paid':'unknown')
    }
    await step('chargeback',active)
    await db.exec('savepoint same_cycle')
    await rejected('draft',await ready(10000,active),/cycle still open/)
    await db.exec('rollback to same_cycle')
    const nextCycle=await ready(10000,{...active,registered:'2026-01-31'})
    assert.equal((await step('draft',nextCycle)).batch_minor,2000)
    console.log('A15 rehearsal 1999 held, 2000 drafted, cap and cycle enforced; stopped sends, A11 original lookup passed')
  } finally { await db.exec('rollback') }
  const extra=await order('2025-01-03T00:00:00Z',old.user)
  assert.equal((await extra.send())[0],200)
  await verify(extra,9998)
  // Move only the isolated fixture relative to transaction-stable now().
  await db.exec('begin')
  for (const seconds of [1,0]) {
    await db.exec(`update affiliate_commissions set paid_at=now()-interval '720 hours'+make_interval(secs=>${seconds}),
      mature_at=now()+make_interval(secs=>${seconds}) where payment_id='${extra.id}';
      update affiliate_ledger set available_at=now()+make_interval(secs=>${seconds})
      where commission_id=(select id from affiliate_commissions where payment_id='${extra.id}')`)
    assert.equal((await overview(owner)).summary[0].eligible_minor,seconds?1999:2000)
  }
  const {cutoff}=await query('select to_jsonb(now()) cutoff')
  await batch({cutoff_at:cutoff})
  assert.equal((await overview(owner)).batches[0].amount_minor,2000)
  await db.exec('rollback')
  await assert.rejects(batch({cutoff_at:'2025-02-01T23:59:59Z'}),/below threshold/)
  for(const invalid of [{min_amount:-1},{min_amount:1.5},{min_amount:null},{min_amount:'1e3'},
    {arrival_evidence:'   '},{arrival_evidence:'\t\t\t'},{cutoff_at:null},{cutoff_at:'2099-01-01T00:00:00Z'}]){
    await assert.rejects(batch(invalid),{code:'22023'})
  }
  const request=randomUUID()
  const receipt=(await batch({},request)).affiliate_batch_command
  const [created]=(await overview(owner)).batches
  assert.equal(created.amount_minor,2000)
  assert.equal(created.arrival_evidence,undefined)
  assert.equal((await overview()).batches.find(row=>row.id===created.id).arrival_evidence,draftBatch.arrival_evidence)
  assert.equal(receipt.data.batchId,created.id)
  assert.deepEqual((await batch({},request)).affiliate_batch_command.data,receipt.data)
  assert.equal((await batch({arrival_evidence:'Different receipt'},request)).affiliate_batch_command.category,'conflict')
  await assert.rejects(query("select affiliate_finance($1,'batch_status',$2)",[a,{batch_id:created.id,status:'approved'}]),{code:'42501'})
  const {review_digest:expected_digest,review:snapshot}=(await overview(b)).batches.find(row=>row.id===created.id)
  assert.equal(created.review,undefined)
  assert.equal(snapshot.account_version,1)
  assert.deepEqual(snapshot.items.map(row=>row.delta).sort((x,y)=>x-y),[1,1999])
  const transition=status=>query("select affiliate_finance($1,'batch_status',$2)",[b,{batch_id:created.id,status,expected_digest}])
  await transition('approved')
  await assert.rejects(transition('submitted'),/disabled/)
  console.log('A15 freeze 719:59:59 held, 720:00:00 eligible; 1999 held, 2000 batched, payout disabled')
  await command(a,'propose_policy',{...draft,window_hours:744,rate_bps:3500,freeze_hours:24,payout_enabled:true,limit_minor:3000,
    effective_at:new Date(Date.now()+120000).toISOString()})
  const next=(await overview()).policies[0]
  await command(b,'approve_policy',{id:next.id})
  await db.exec(`update private.affiliate_policies set proposed_at='2025-01-05',reviewed_at='2025-01-06',
    effective_at='2025-01-07' where id='${next.id}'`)
  const inside=await order('2025-01-31T00:00:00Z',old.user)
  const outside=await order('2025-02-01T00:00:00Z',old.user)
  for(const payment of [inside,outside]) assert.equal((await payment.send())[0],200)
  const view=await overview(owner)
  assert.equal(view.commissions.find(c=>c.payment_id===inside.id)?.rule_snapshot.rate_bps,3500)
  assert.equal(view.commissions.find(c=>c.payment_id===outside.id),undefined)
  assert.equal(view.commissions.find(c=>c.payment_id===repeat.id).rule_snapshot.rate_bps,4000)
  assert.equal(view.current_policy.window_hours,744)
  assert.equal(view.current_policy.freeze_hours,24)
  assert.equal(view.current_policy.proposer,undefined)
  assert.equal(new Date(view.commissions.find(c=>c.payment_id===inside.id).mature_at).toISOString(),'2025-02-01T00:00:00.000Z')
  console.log('Scoped replacement 744h and immutable snapshot passed')
  await db.exec('begin')
  await db.query("update affiliate_commissions set evidence='Changed evidence' where payment_id=$1",[repeat.id])
  await assert.rejects(transition('submitted'),/Invalid batch transition/)
  await db.exec('rollback')
  await transition('submitted')
  await db.query('update private.affiliate_policies set payout_enabled=false where id=$1',[next.id])
  await query("select affiliate_finance($1,'batch_status',$2)",[b,{
    batch_id:created.id,status:'paid_simulated',receipt_reference:'SIMULATED-ONLY',
    lookup:{reference:created.id,version:0,result:'success',currency:'USD',amount_minor:2000},
  }])
  const receiptRpc=async(actor,action,data)=>(await query('select affiliate_receipts($1,$2,$3) result',[actor,action,data])).result
  const batch_id=created.id
  const {receipt_id}=await receiptRpc(b,'reserve',{batch_id,request_id:randomUUID(),mime:'application/pdf',size:5,sha256:'a'.repeat(64)})
  await receiptRpc(b,'complete',{receipt_id})
  const match={batch_id,receipt_id,sha256:'a'.repeat(64),channel_id:'TEST-016',amount_minor:2000,currency:'USD',receipt_reference:'SIMULATED-ONLY'}
  await assert.rejects(receiptRpc(b,'reconcile',match),{code:'42501'})
  const c=randomUUID()
  await db.query("insert into profiles(id,role) values ($1,'admin')",[c])
  await assert.rejects(receiptRpc(c,'reconcile',match),{code:'42501'})
  await db.exec(`insert into private.affiliate_verifiers values ('${a}'),('${b}'),('${c}')`)
  for(const actor of [a,b,owner]) await assert.rejects(receiptRpc(actor,'reconcile',match),{code:'42501'})
  for(const diff of [{sha256:'b'.repeat(64)},{amount_minor:2001},{currency:'EUR'},{receipt_reference:'wrong'},{receipt_id:randomUUID()}])
    await assert.rejects(receiptRpc(c,'reconcile',{...match,...diff}),{code:'22023'})
  const before=(await overview(owner)).summary[0]
  assert.equal(before.paid_minor,2000)
  assert.equal((await overview(c)).batches.find(row=>row.id===batch_id).reconciliation,null)
  await db.exec('grant select on profiles to service_role; set role service_role')
  let result
  if (db.connect) {
    const other=await db.connect()
    try {
      await db.exec('begin')
      result=await receiptRpc(c,'reconcile',match)
      await other.query("set role service_role; set statement_timeout='8s'")
      const conflict=other.query("select affiliate_receipts($1,'reconcile',$2)",[c,{...match,channel_id:'OTHER'}]).catch(error=>error)
      const deadline=Date.now()+4000
      while (!(await query('select pg_backend_pid()=any(pg_blocking_pids($1)) blocked',[other.processID])).blocked) {
        assert.ok(Date.now()<deadline,'second reconciliation should wait for the first')
      }
      await db.exec('commit')
      assert.equal((await conflict).code,'22023')
      console.log('A16 competing PostgreSQL verifications recorded one channel')
    } finally { await other.end() }
  } else result=await receiptRpc(c,'reconcile',match)
  await db.exec('reset role')
  assert.equal(result.channel_id,'TEST-016')
  assert.deepEqual(await receiptRpc(c,'reconcile',match),result)
  await assert.rejects(receiptRpc(c,'reconcile',{...match,channel_id:'OTHER'}),{code:'22023'})
  assert.deepEqual((await overview(owner)).summary[0],before)
  assert.equal(before.verified_minor-before.paid_minor,before.commission_due_minor)
  assert.equal((await overview(c)).batches.find(row=>row.id===batch_id).reconciliation.channel_id,'TEST-016')
  assert.equal((await overview(owner)).batches[0].reconciliation,undefined)
  console.log('A16 independent matching while stopped, immutable replay and closing balance passed')
  await db.query('update private.affiliate_policies set payout_enabled=true where id=$1',[next.id])
  await verify(inside,2000)
  await assert.rejects(batch(),/cycle still open/)
  await db.exec(`update affiliate_batches set created_at=now()-interval '31 days' where id='${created.id}'`)
  const another=await order('2025-01-31T01:00:00Z',old.user)
  assert.equal((await another.send())[0],200)
  await verify(another,0)
  await assert.rejects(batch(),/limit exceeded/)
  console.log('Simulated switch, cycle and batch cap passed')
  // The 20% order predates both the 40% and 35% reviewed versions.
  await verify(old,500)
  await reverse(old,owner,1900)
  assert.equal((await overview(owner)).commissions.find(c=>c.payment_id===repeat.id).commission_minor,1999)
  console.log('A24 legacy refund at 20% after two policy changes passed')
  if (process.env.POLICY_UI) {
    await (await import('./test-affiliate-policy-ui.cjs')).default({a,b,c,query,db,owner,request,draftBatch,created,held:another.id})
  }
}
