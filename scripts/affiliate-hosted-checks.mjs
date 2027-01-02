import {checkSession} from './affiliate-session.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {exercise} from './affiliate-signed.mjs'

import targetConfig from './affiliate-target.cjs'

export async function authenticate(p,s) {
  const sessions=[]
  assert.equal(s.tokens.length,p.ids.length)
  for(const [i,id] of p.ids.entries()) {
    const {email,session}=checkSession(s.publishable,s.tokens[i],id)
    sessions.push(session)
    const r=await fetch(targetConfig.origin+'/auth/v1/user',{headers:{apikey:s.publishable,authorization:'Bearer '+s.tokens[i]},
      redirect:'error',signal:AbortSignal.timeout(10000)})
    assert.equal(r.status,200)
    const user=await r.json()
    assert.equal(user.id,id)
    assert.equal(user.email,email)
  }
  return sessions
}

export function requests(s) {
  return async (route,i,body,status=200)=>{
    const r=await fetch(targetConfig.origin+'/functions/v1/affiliate'+route,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{apikey:s.publishable,'content-type':'application/json',...(i===null?{}:{authorization:'Bearer '+s.tokens[i]})},
      body:JSON.stringify(body)})
    console.log(route||'legacy',body.action,i,r.status)
    assert.equal(r.status,status)
    if (status!==200) return
    if (body.action==='download') {
      assert.equal(r.headers.get('cache-control'),'private, no-store')
      return Buffer.from(await r.arrayBuffer())
    }
    return r.json()
  }
}

export async function contracts(db,p,s,recheck) {
  const post=requests(s)
  const list={action:'list'}
  await post('-rehearsal',null,list,401)
  await requests({...s,tokens:['invalid']})('-rehearsal',0,list,401)
  await post('-rehearsal',2,list,403)
  await post('-rehearsal',4,list,403)
  for(const i of p.ids.keys())assert.equal((await post('',i,{action:'pilot_access'})).enabled,true)
  await post('-commands',2,{action:'admin_overview'},403)
  const {settings}=await post('-commands',0,{action:'admin_overview'})
  assert.equal(settings.payoutsEnabled,false)
  assert.equal(settings.simulationOnly,true)
  console.log('Live payouts disabled, simulation only')
  const create={action:'create',requestId:randomUUID(),payload:{mode:'dual'}}
  const first=await post('-rehearsal',0,create)
  recheck.push(['-rehearsal',create])
  assert.equal(first.category,'applied')
  assert.deepEqual((await post('-rehearsal',0,create)).data,first.data)
  await post('-rehearsal',0,{...create,payload:{mode:'solo'}},409)
  const step=(action,i,status)=>post('-rehearsal',i,{action,requestId:randomUUID(),payload:{id:first.data.id}},status)
  await step('mature',0)
  await step('draft',0)
  await step('approve',0,403)
  await step('approve',4,403)
  assert.equal((await step('approve',1)).data.status,'approved')
  const before=await db.query('select credits from profiles where id=$1',[p.ids[2]])
  await exercise(targetConfig.origin,s.tokens[0],s.publishable,s.signing,p.payment,p.occurred)
  const old={action:'pilot_event',request_id:randomUUID(),payment_id:p.legacy,event_action:'succeeded',
    amount_minor:10000,occurred_at:p.occurred}
  assert.equal((await post('',0,old)).credits_granted,false)
  assert.equal((await post('',0,old)).duplicate,true)
  assert.deepEqual((await db.query('select credits from profiles where id=$1',[p.ids[2]])).rows,before.rows)
  const result=await db.query(`select p.id from payment_logs p join affiliate_commissions c on c.payment_id=p.id
    where p.id=any($1::uuid[]) and p.credited_at is null and p.credits=0 and p.provider_paid_at=$2
    group by p.id having count(*)=1`,[[p.payment,p.legacy],p.occurred])
  assert.equal(result.rowCount,2)
  console.log('two orders, one commission each, channel time retained and zero credit change')
  const bytes=Buffer.from('%PDF-wf27-'+randomUUID())
  const upload={action:'upload',requestId:randomUUID(),payload:{batch_id:p.batch,mime:'application/pdf',content:bytes.toString('base64')}}
  await post('-receipts-v2',3,upload,403)
  const {receipt_id}= (await post('-receipts-v2',0,upload)).data
  recheck.push(['-receipts-v2',upload])
  assert.ok(receipt_id)
  assert.equal((await post('-receipts-v2',0,upload)).data.receipt_id,receipt_id)
  await post('-receipts-v2',0,{...upload,payload:{...upload.payload,content:Buffer.from('%PDF-other').toString('base64')}},409)
  const download={action:'download',receipt_id}
  recheck.push(['-receipts-v2',download])
  await post('-receipts-v2',2,download,403)
  assert.deepEqual(await post('-receipts-v2',3,download),bytes)
  assert.deepEqual(await post('-receipts',3,download),bytes)
}
