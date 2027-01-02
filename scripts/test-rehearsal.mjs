import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

export default async function rehearsal(db, a, b) {
  const workspace = randomUUID()
  await db.exec(`grant select(id,role) on profiles to service_role; insert into private.affiliate_rehearsal_members values ('${a}','${workspace}'),('${b}','${workspace}')`)
  const command = async (action, payload={}, actor=a, key=randomUUID(), client=db) =>
    (await client.query('select affiliate_rehearsal_command($1,$2,$3,$4) result',[actor,action,key,payload])).rows[0].result
  const input = {mode:'dual', gross:10000, fee:0, registered:'2026-01-01', delay:2591999}
  const key = randomUUID()
  const sale = (await command('create',input,a,key)).data
  assert.equal(sale.commission_minor,4000)
  assert.equal(sale.paid_at,'2026-01-30T23:59:59+00:00')
  assert.equal((await command('create',{...input,fee:1},a,key)).category,'conflict')
  assert.equal((await command('create',{...input,delay:2592000})).data.commission_minor,0)
  await assert.rejects(command('create',{...input,fee:10001}),{code:'22023'})
  await assert.rejects(command('create',{...input,delay:null}),{code:'22023'})
  const ref={id:sale.id}
  const step=async (action, data=ref, actor=a)=>(await command(action,data,actor)).data
  assert.equal((await step('mature')).clock_at,'2026-03-01T23:59:59+00:00')
  await step('draft')
  await assert.rejects(step('approve'),{code:'42501'})
  await step('approve',ref,b)
  assert.equal((await step('change_account')).status,'mature')
  await assert.rejects(step('pay'),{code:'22023'})
  await step('draft')
  await step('approve',ref,b)
  const reduced=await step('refund')
  assert.equal(reduced.reversal_minor,2000)
  assert.equal(reduced.batch_minor,null)
  await assert.rejects(step('refund'),{code:'22023'})
  await assert.rejects(step('pay'),{code:'22023'})
  assert.equal((await step('draft')).batch_minor,2000)
  await step('approve',ref,b)
  await assert.rejects(step('pay',{...ref,revision:3}),{code:'22023'})
  const paid=await step('pay')
  assert.equal((await step('chargeback')).reversal_minor,4000)
  assert.deepEqual((await step('list')).find(r=>r.id===sale.id).receipt,paid.receipt)
  const solo={...input,mode:'solo'}
  const order=await step('create',solo)
  const source={id:order.id}
  for(const action of ['mature','draft','approve','pay','chargeback']) await step(action,source)
  const child=await step('append_order',{...solo,...source,gross:2500})
  assert.equal(child.offset_minor,4000)
  await step('mature',{id:child.id})
  await assert.rejects(step('draft',{id:child.id}),{code:'22023'})
  const next=await step('append_order',{...solo,id:child.id,gross:12500})
  assert.equal(next.offset_minor,3000)
  await step('mature',{id:next.id})
  const draft=await step('draft',{id:next.id})
  assert.equal(draft.batch_minor,2000)
  const zeroSource={id:(await step('create',solo)).id}
  for(const action of ['mature','draft','approve','pay','chargeback']) await step(action,zeroSource)
  const zero=await step('append_order',{...solo,...zeroSource})
  assert.equal(zero.commission_minor,4000)
  assert.equal(zero.offset_minor,4000)
  await step('mature',{id:zero.id})
  await assert.rejects(step('draft',{id:zero.id}),{code:'22023'})
  console.log('A04 observed',JSON.stringify({
    parameters:solo, reversal:child.offset_minor, carried:next.offset_minor,
    batch:draft.batch_minor, zeroBatchAbsent:(await step('list')).find(r=>r.id===zero.id).batch_minor===null
  }))
  await assert.rejects(step('append_order',source),{code:'22023'})
  const last={id:next.id}
  await step('approve',last)
  const attempt=await step('pay_unknown',last)
  for (const outcome of ['processing','mismatch']) {
    assert.equal((await step(outcome,last)).attempt_id,attempt.attempt_id)
    await assert.rejects(step('pay',last),{code:'22023'})
  }
  assert.equal((await step('not_debited',last)).status,'closed')
  await assert.rejects(step('reconcile',last),{code:'22023'})
  if (db.connect) {
    const other=await db.connect()
    async function race(first,second,data,winner=a) {
      await db.exec('begin')
      const key=randomUUID()
      const saved=(await command(first,data,winner,key)).data
      const waiting=command(second,data,winner===a?b:a,randomUUID(),other).catch(e=>e)
      const deadline=Date.now()+4000
      while (!(await db.query('select pg_backend_pid()=any(pg_blocking_pids($1)) blocked',[other.processID])).rows[0].blocked)
        assert.ok(Date.now()<deadline)
      console.log('blocked',first,second,(await db.query('select pg_backend_pid() pid')).rows[0].pid,other.processID)
      await db.exec('commit')
      const result=await waiting
      const replay=await command(first,data,winner,key)
      assert.equal(replay.category,'replayed')
      assert.deepEqual(replay.data,saved)
      return [saved,result]
    }
    try {
      await other.query("set role service_role; set statement_timeout='8s'")
      const disputed={id:(await step('create',solo)).id}
      for (const action of ['mature','draft','approve']) await step(action,disputed)
      const [reserved,refund]=await race('pay_unknown','refund',disputed)
      assert.equal(refund.data.status,'unknown')
      assert.equal(refund.data.attempt_id,reserved.attempt_id)
      assert.equal(refund.data.reversal_minor,2000)
      await assert.rejects(step('pay',disputed),{code:'22023'})
      const reversed={id:(await step('create',solo)).id}
      for (const action of ['mature','draft','approve']) await step(action,reversed)
      const [released,stale]=await race('refund','pay_unknown',reversed)
      assert.equal(released.batch_minor,null)
      assert.equal(stale.code,'22023')
      const target={id:(await step('create',solo)).id}
      for (const action of ['mature','draft','approve']) await step(action,target)
      const [unknown,duplicate]=await race('pay_unknown','pay',target)
      assert.equal(duplicate.code,'22023')
      assert.equal((await step('refund',target)).attempt_id,unknown.attempt_id)
      assert.equal((await step('reconcile',target)).receipt.amount_minor,4000)
      const [carried,duplicateCarry]=await race('append_order','append_order',target)
      assert.equal(carried.offset_minor,2000)
      assert.equal(duplicateCarry.code,'22023')
      const reverse={id:(await step('create',input)).id}
      for (const action of ['mature','draft']) await step(action,reverse)
      await step('approve',reverse,b)
      const [sent,blocked]=await race('pay','pay_unknown',reverse,b)
      assert.equal(sent.receipt.amount_minor,4000)
      assert.equal(blocked.code,'22023')
      await step('refund',reverse)
      const [applied,duplicateOffset]=await race('append_order','append_order',reverse,b)
      assert.equal(applied.offset_minor,2000)
      assert.equal(duplicateOffset.code,'22023')
      console.log('Rehearsal A02 A04 A10 unique send and carry passed')
    } finally { await db.exec('rollback'); await other.end() }
  }
  if (process.env.REHEARSAL_UI) await (await import('./test-rehearsal-ui.cjs')).default(command,a)
}
