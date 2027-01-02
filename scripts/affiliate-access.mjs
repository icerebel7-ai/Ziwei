import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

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

export async function checkSessions(db,ids,script,browser){
  const sessions=[...script,...browser]
  assert.equal(ids.length,5)
  assert.equal(script.length,5)
  assert.equal(browser.length,5)
  assert.equal(new Set(sessions).size,10)
  const {rows}=await db.query('select id,user_id from auth.sessions where user_id=any($1::uuid[])',[ids])
  assert.equal(rows.length,10)
  for(const [i,id] of sessions.entries())assert.ok(rows.some(r=>r.id===id&&r.user_id===ids[i%5]),'unexpected session')
}
