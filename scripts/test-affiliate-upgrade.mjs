// Two disposable clusters. No connection URL or linked project.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { isolatedPostgres } from './test-refund-race.mjs'

const root='server/supabase/'
const sql=name=>readFileSync(root+'migrations/'+name+'.sql','utf8')
for (const baseline of ['shared','dedicated']) {
  const db=await isolatedPostgres(process.env.PG_BIN)
  try {
    const actor=randomUUID()
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema private; grant usage on schema private to service_role;
      create schema auth; create table auth.users(id uuid primary key,email text,created_at timestamptz,updated_at timestamptz);
      create table profiles(id uuid primary key, role text);
      create function provision() returns trigger language plpgsql as $$
        begin insert into profiles values(new.id,'user'); return new; end $$;
      create trigger provision after insert on auth.users for each row execute function provision();
      grant select on profiles to service_role;
      insert into profiles values('${actor}','admin')`)
    if (baseline==='shared') {
      await db.exec(sql('20261225120000_affiliate_verify_net_command').split('CREATE FUNCTION public.affiliate_verify_net_command')[0])
      await db.exec(sql('20261225142538_affiliate_rehearsal'))
    } else await db.exec(execFileSync('git',['show','0403baa:'+root+'migrations/20261225143852_affiliate_rehearsal_only.sql'],{encoding:'utf8'}))
    await db.exec(`insert into private.affiliate_rehearsal_members values('${actor}',gen_random_uuid()); set role service_role`)
    const call=async (action,payload,key=randomUUID(),client=db)=>
      (await client.query('select affiliate_rehearsal_command($1,$2,$3,$4) r',[actor,action,key,payload])).rows[0].r
    const create=randomUUID(), pay=randomUUID(), input={mode:'solo'}
    const order=(await call('create',input,create)).data
    const ref={id:order.id}
    for (const action of ['mature','draft','approve']) await call(action,ref)
    const paid=(await call('pay',ref,pay)).data
    assert.equal(paid.receipt.amount_minor,3600)
    await db.exec('reset role')
    await db.exec('create database fallback template postgres')
    await db.exec(sql('20261227110000_affiliate_rehearsal_follow_up'))
    await db.exec('create table affiliate_partners(id uuid primary key)')
    await db.exec(sql('20261229080000_affiliate_policy').replace(/CREATE FUNCTION private.change_affiliate_policy.*?(?=CREATE FUNCTION private.current_affiliate_policy)/s,'').split('CREATE OR REPLACE FUNCTION private.payment_in_registration_window')[0]+'COMMIT;')
    await db.exec(sql('20261231030000_affiliate_rehearsal_scenarios'))
    await db.exec(sql('20261231040000_affiliate_rehearsal_policy'))
    await db.exec('set role service_role')
    async function replay(client) {
      for (const [action,data,key,expected] of [['create',input,create,order],['pay',ref,pay,paid]]) {
        const result=await call(action,data,key,client)
        assert.equal(result.category,'replayed')
        assert.deepEqual(result.data,expected)
      }
      assert.equal((await call('create',{mode:'dual'},create,client)).category,'conflict')
      assert.deepEqual((await call('list',{},randomUUID(),client)).data[0].receipt,paid.receipt)
    }
    await replay(db)
    const other=await db.connect()
    try {
      await other.query("set role service_role; set statement_timeout='8s'")
      await db.exec('begin')
      const key=randomUUID(), first=await call('refund',ref,key)
      const waiting=call('refund',ref,randomUUID(),other).catch(e=>e)
      const deadline=Date.now()+4000
      for (;;) {
        const {pid,blocked}=(await db.query('select pg_backend_pid() pid, pg_backend_pid()=any(pg_blocking_pids($1)) blocked',[other.processID])).rows[0]
        if (blocked) { console.log(baseline,'refund blocked',pid,other.processID); break }
        assert.ok(Date.now()<deadline)
      }
      await db.exec('commit')
      assert.equal((await waiting).code,'22023')
      assert.equal(first.data.reversal_minor,1800)
      assert.deepEqual((await call('refund',ref,key)).data,first.data)
    } finally { await db.exec('rollback'); await other.end() }
    await db.exec('reset role')
    await db.exec(readFileSync(root+'tests/affiliate_rehearsal.test.sql','utf8'))
    const restored=await db.connect('fallback')
    try {
      assert.equal((await restored.query('select current_database() db')).rows[0].db,'fallback')
      await restored.query('set role service_role')
      await replay(restored)
      assert.deepEqual((await call('list',{},randomUUID(),restored)).data,[paid])
    } finally { await restored.end() }
    console.log(baseline,'old create/pay replay, conflict, refund once, SQL and fallback passed')
  } finally { await db.close() }
}
