import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { isolatedPostgres } from './test-refund-race.mjs'
import { checkSessions, checkUsers, grant, restore, snapshot } from './affiliate-access.mjs'

const db=await isolatedPostgres(process.env.PG_BIN)
try {
  const ids=Array.from({length:5},()=>randomUUID())
  await db.exec(`create schema private; create schema auth;
    create table auth.users(id uuid,email text);
    create table private.affiliate_verifiers(actor_id uuid primary key);
    create table profiles(id uuid primary key,role text);
    create table private.affiliate_pilot_members(user_id uuid primary key,enabled boolean,created_at timestamptz default now());
    create table private.affiliate_rehearsal_members(actor_id uuid primary key,workspace_id uuid);
    create table private.affiliate_pilot_settings(id boolean primary key,restricted boolean);
    insert into private.affiliate_pilot_settings values(true,true);
    insert into private.affiliate_pilot_members values('${ids[0]}',false);
    insert into private.affiliate_rehearsal_members values('${ids[1]}',gen_random_uuid())`)
  for (const id of ids) await db.query("insert into auth.users values($1,'wf27-'||$1::uuid::text||'@example.invalid')",[id])
  await db.exec("insert into profiles select id,'user' from auth.users")
  await db.exec('create table auth.sessions(id uuid primary key,user_id uuid)')
  const script=ids.map(()=>randomUUID()),browser=ids.map(()=>randomUUID())
  for(const [i,id] of ids.entries())await db.query('insert into auth.sessions values($1,$3),($2,$3)',[script[i],browser[i],id])
  const device=randomUUID()
  await db.query('insert into auth.sessions values($1,$2)',[device,ids[2]])
  await checkSessions(db,ids,script,browser,device)
  await assert.rejects(checkSessions(db,ids,script,browser,browser[2]))
  await assert.rejects(checkSessions(db,ids,script,script,device))
  await assert.rejects(checkSessions(db,ids,script,browser.toReversed(),device))
  await db.query('update auth.sessions set user_id=$2 where id=$1',[device,ids[3]])
  await assert.rejects(checkSessions(db,ids,script,browser,device),/unexpected session/)
  await db.query('update auth.sessions set user_id=$2 where id=$1',[device,ids[2]])
  await checkUsers(db,ids)
  await db.exec("insert into auth.users values(gen_random_uuid(),null)")
  await assert.rejects(checkUsers(db,ids))
  await db.exec("delete from auth.users where email is null; update auth.users set email='wrong' where id='"+ids[0]+"'")
  await assert.rejects(checkUsers(db,ids))
  await db.query("update auth.users set email='wf27-'||id::text||'@example.invalid'")
  await assert.rejects(grant(db,ids,()=>{}),/verifier/)
  await db.query('insert into private.affiliate_verifiers values($1)',[ids[4]])
  await db.query('insert into private.affiliate_verifiers values($1)',[ids[1]])
  await assert.rejects(grant(db,ids,()=>{}),/verifier/)
  await db.query('delete from private.affiliate_verifiers where actor_id=$1',[ids[1]])
  const before=await snapshot(db,ids)
  await assert.rejects(grant(db,ids,()=>{throw Error('journal failure')}),/journal failure/)
  assert.deepEqual(await snapshot(db,ids),before)
  let journal
  await grant(db,ids,j=>{journal=j})
  assert.equal((await db.query("select count(*)::int n from profiles where role='admin'")).rows[0].n,3)
  const scope=i=>journal.during.find(r=>r.id===ids[i]).workspace_id
  assert.equal(scope(0),scope(1))
  assert.notEqual(scope(0),scope(4))
  assert.equal(scope(4),null)
  await db.query("update profiles set role='user' where id=$1",[ids[0]])
  await assert.rejects(restore(db,journal),/changed/)
  await db.query("update profiles set role='admin' where id=$1",[ids[0]])
  const independent=await db.connect()
  try { await restore(independent,journal) } finally { await independent.end() }
  assert.deepEqual(await snapshot(db,ids),before)
  await db.exec('update private.affiliate_pilot_settings set restricted=false')
  await assert.rejects(grant(db,ids,()=>{}),/restricted/)
  assert.equal((await db.query('select restricted from private.affiliate_pilot_settings')).rows[0].restricted,false)
  console.log('Access restored including disabled, absent and preexisting rows; concurrent change and unrestricted refused')
} finally { await db.close() }
