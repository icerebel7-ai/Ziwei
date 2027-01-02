import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { browserActors } from './affiliate-actors.mjs'

// Only disposable Auth users. Never change global settings or ACLs.
export async function snapshot(db,ids) {
  const {rows}=await db.query(`select p.id,p.role,m.enabled,m.created_at::text,w.workspace_id,
    exists(select from private.affiliate_verifiers where actor_id=p.id) verifier,
    (select restricted from private.affiliate_pilot_settings where id) restricted
    from profiles p join auth.users u on u.id=p.id
    left join private.affiliate_pilot_members m on m.user_id=p.id
    left join private.affiliate_rehearsal_members w on w.actor_id=p.id
    where p.id=any($1::uuid[]) and u.email='wf27-'||p.id::text||'@example.invalid'
    order by p.id`,[ids])
  assert.ok(ids.length>=3 && rows.length===ids.length,'expected distinct synthetic users')
  return rows
}

async function transaction(db,fn) {
  await db.query('begin')
  try {
    await db.query(`set local lock_timeout='3s';
      lock private.affiliate_pilot_members,private.affiliate_rehearsal_members in share row exclusive mode;
      lock private.affiliate_verifiers,private.affiliate_pilot_settings in share mode`)
    await fn()
    await db.query('commit')
  } catch (e) { await db.query('rollback'); throw e }
}
async function locked(db,ids) {
  await db.query('select id from profiles where id=any($1::uuid[]) order by id for update',[ids])
  return snapshot(db,ids)
}

export function grant(db,ids,save) {
  return transaction(db,async()=>{
    const before=await locked(db,ids)
    assert.ok(before.every(r=>r.restricted===true),'restricted required')
    assert.ok(before.every(r=>r.role==='user'),'fresh users required')
    await checkUsers(db,ids)
    assert.deepEqual(before.filter(r=>r.verifier).map(r=>r.id),[ids[4]],'only the fifth user may be verifier')
    const workspace=randomUUID()
    for (const [i,id] of ids.entries()) {
      await db.query('insert into private.affiliate_pilot_members(user_id,enabled) values($1,true) on conflict(user_id) do update set enabled=true',[id])
      if (i<2 || i===4) {
        await db.query("update profiles set role='admin' where id=$1",[id])
        if(i===4){
          assert.equal(before.find(r=>r.id===id).workspace_id,null,'verifier must not handle rehearsal')
          continue
        }
        await db.query('insert into private.affiliate_rehearsal_members values($1,$2) on conflict(actor_id) do update set workspace_id=$2',[id,workspace])
      }
    }
    await save({ids,before,during:await snapshot(db,ids)})
  })
}

export function restore(db,{ids,before,during}) {
  return transaction(db,async()=>{
    const now=await locked(db,ids)
    if (isDeepStrictEqual(now,before)) return
    assert.ok(isDeepStrictEqual(now,during),'access changed, inspect manually')
    for (const r of before) {
      assert.ok(ids.includes(r.id) && r.role==='user')
      if (ids.indexOf(r.id)<2 || ids.indexOf(r.id)===4) {
        await db.query("update profiles set role='user' where id=$1",[r.id])
        if (r.workspace_id===null) await db.query('delete from private.affiliate_rehearsal_members where actor_id=$1',[r.id])
        else await db.query('update private.affiliate_rehearsal_members set workspace_id=$2 where actor_id=$1',[r.id,r.workspace_id])
      }
      if (r.created_at===null) await db.query('delete from private.affiliate_pilot_members where user_id=$1',[r.id])
      else await db.query('update private.affiliate_pilot_members set enabled=$2 where user_id=$1',[r.id,r.enabled])
    }
    assert.ok(isDeepStrictEqual(await snapshot(db,ids),before),'restore mismatch')
  })
}

export async function checkUsers(db,ids){
    assert.equal((await db.query(`select count(*)=5 and bool_and(id=any($1::uuid[]) and email is not null and
      email='wf27-'||id::text||'@example.invalid') isolated from auth.users`,[ids])).rows[0].isolated,true)
}

export async function checkSessions(db,ids,script,browser,device){
  const sessions=[...script,...browser,device]
  assert.equal(ids.length,5)
  assert.equal(script.length,5)
  assert.equal(browser.length,5)
  assert.equal(new Set(sessions).size,11)
  const {rows}=await db.query('select id,user_id from auth.sessions where user_id=any($1::uuid[])',[ids])
  assert.equal(rows.length,11)
  const owners=[...ids,...browserActors.map(actor=>ids[actor])]
  for(const [i,id] of sessions.entries())assert.ok(rows.some(r=>r.id===id&&r.user_id===owners[i]),'unexpected session')
}

// Only read existing registration evidence. Never backdate intents or grant credits.
export async function consumerTrace(db,p,settled){
  const {rows}=await db.query(`select l.id payment,u.created_at::text registered,t.code_snapshot code,
      l.fulfillment_status fulfillment, l.credits, l.amount::text amount,l.currency
    from payment_logs l join auth.users u on u.id=l.user_id
    join affiliate_attributions t on t.user_id=u.id
    join affiliate_partners a on a.id=t.partner_id
    join private.affiliate_signup_intents i on i.consumed_by=u.id and i.partner_id=t.partner_id
      and i.source=t.source and i.code_snapshot=t.code_snapshot
    where l.id=$1 and u.id=$2 and a.user_id=$3 and a.simulation_only and a.status='active'
      and private.affiliate_pilot_restricted() and t.source='link'
      and u.created_at between i.created_at and i.expires_at
      and i.consumed_at between u.created_at and i.expires_at
      and l.environment='test_mode' and l.provider='dodo' and l.package_id='pilot-simulation'
      and left(l.provider_payment_id,10)='pilot_sim_' and l.credits=0 and l.credited_at is null
      and case when $4 then l.status='completed' and l.fulfillment_status='fulfilled'
        and exists(select from affiliate_commissions c where c.payment_id=l.id and c.partner_id=a.id)
        and (select count(distinct event_type) from private.affiliate_pilot_simulation_deliveries
          where payment_id=l.id and actor_id=$5 and event_type in ('payment.succeeded','refund.succeeded')
          and result->>'credits_granted'='false')=2
        else l.status='pending' and l.fulfillment_status='pending' end`,
      [p.payment,p.ids[2],p.ids[3],settled,p.ids[0]])
  assert.equal(rows.length,1,'Missing unique restricted registration and order evidence')
  return rows[0]
}
