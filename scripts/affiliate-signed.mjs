import {createHmac,randomUUID} from 'node:crypto'
import targetConfig from './affiliate-target.cjs'
import assert from 'node:assert/strict'

export async function exercise(origin,token,apikey,secret,payment_id,occurred_at) {
  assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)||origin===targetConfig.origin)
  const success={action:'succeeded',payment_id,occurred_at,currency:'USD',amount_minor:10000}
  const id='pilot_sim_'+randomUUID()
  async function post(event,status,delivery=id,invalid=false) {
    const body=JSON.stringify(event), time=String(Math.floor(Date.now()/1000))
    const mac=createHmac('sha256',Buffer.from(secret.replace(/^whsec_/,''),'base64')).update(delivery+'.'+time+'.'+body).digest('base64')
    const r=await fetch(origin+'/functions/v1/affiliate-pilot-events-v2',{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      body,headers:{apikey,authorization:'Bearer '+token,'content-type':'application/json','webhook-id':delivery,
        'webhook-timestamp':time,'webhook-signature':'v1,'+(invalid?'invalid':mac)}})
    assert.equal(r.status,status)
    return r.json()
  }
  await post(success,401,id,true)
  await post({...success,occurred_at:undefined},400)
  const refund={...success,action:'refund',event_type:'refund.succeeded',provider_event_id:'pilot_sim_'+randomUUID()}
  await post(refund,400,'pilot_sim_'+randomUUID())
  assert.equal((await post(success,200)).credits_granted,false)
  assert.equal((await post(success,200)).duplicate,true)
  await post({...success,amount_minor:9999},409)
  const retry='pilot_sim_'+randomUUID()
  assert.equal((await post(refund,200,retry)).credits_granted,false)
  assert.equal((await post(refund,200,retry)).duplicate,true)
  console.log('Signed v2 invalid 401, missing time and early refund 400, success and refund replay, conflict 409')
}
