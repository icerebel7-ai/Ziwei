import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {runInNewContext} from 'node:vm'
import {generateKeyPairSync,sign,verify,randomUUID} from 'node:crypto'
import target from './affiliate-target.cjs'

export async function exercise(db,ids,payment){
  const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'P-256'})
  const encode=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
  const body=encode({alg:'ES256'})+'.'+encode({iss:target.origin+'/auth/v1',aud:'authenticated',sub:ids[0],exp:Math.floor(Date.now()/1000)+600})
  const token=body+'.'+sign('sha256',Buffer.from(body),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')
  const env={SUPABASE_URL:target.origin,SUPABASE_SECRET_KEYS:'{"default":"sb_secret_fixture"}',
    SUPABASE_PUBLISHABLE_KEYS:'{"default":"sb_publishable_fixture"}',AFFILIATE_PILOT_USER_IDS:ids.join(','),AFFILIATE_PILOT_WEBHOOK_KEY:btoa(randomUUID())}
  const handlers={}
  const server=createServer(async(req,res)=>{
    const chunks=[]
    for await(const chunk of req)chunks.push(chunk)
    const result=await handlers[req.url](new Request(origin+req.url,{method:'POST',headers:req.headers,body:Buffer.concat(chunks)}))
    res.writeHead(result.status).end(await result.text())
  }).listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const client={auth:{getUser:async value=>{
    const [header,claims,sig]=value.split('.')
    const valid=verify('sha256',Buffer.from(header+'.'+claims),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url'))
    return {data:{user:valid?{id:ids[0]}:null}}
  }},rpc:async(name,args)=>{
    assert.ok(['affiliate_pilot_simulate','affiliate_pilot_simulate_v2'].includes(name))
    try{return (await db.query('select '+name+'($1,$2,$3) data',Object.values(args))).rows[0]}
    catch(error){return {error}}
  }}
  try{
    for(const suffix of ['','-commands','-pilot-events','-pilot-events-v2']){
      const route='affiliate'+suffix
      const {outputFiles}=await createRequire(import.meta.url)('esbuild').build({entryPoints:['server/supabase/functions/'+route+'/index.ts'],bundle:true,write:false,format:'iife',external:['https://*']})
      runInNewContext(outputFiles[0].text,{Deno:{env:{get:key=>env[key]}},crypto,TextEncoder,Request,Response,atob,btoa,
        require:()=>({serve:h=>handlers['/functions/v1/'+route]=h,createClient:(url,key)=>{
          assert.equal(url,target.origin);assert.equal(key,'sb_secret_fixture');return client
        }}),fetch:(input,options)=>{
          const url=new URL(input)
          assert.equal(url.origin,target.origin)
          assert.match(url.pathname,/^\/functions\/v1\/affiliate-pilot-events(-v2)?$/)
          assert.equal(options.redirect,'error')
          assert.equal(options.headers.apikey,'sb_publishable_fixture')
          return fetch(origin+url.pathname,options)
        }})
    }
    for(const legacy of [true,false]){
      await db.exec('savepoint delivery')
      const requestId=randomUUID()
      const payload={payment_id:payment,event_action:'succeeded',amount_minor:10000,occurred_at:new Date().toISOString()}
      const post=async(value=token,status=200)=>{
        const message=legacy?{action:'pilot_event',request_id:requestId,...payload}:{action:'pilot_event',requestId,payload}
        const response=await fetch(origin+'/functions/v1/affiliate'+(legacy?'':'-commands'),{method:'POST',redirect:'error',headers:{authorization:'Bearer '+value},body:JSON.stringify(message)})
        assert.equal(response.status,status)
        const data=await response.json()
        return legacy?data:data.data
      }
      await post(body+'.YWJj',401)
      assert.equal((await post()).credits_granted,false)
      assert.equal((await post()).duplicate,true)
      payload.amount_minor=9999
      await post(token,legacy?400:409)
      await db.exec('rollback to delivery')
    }
    console.log('Restricted loopback ES256, both signed event routes, replay and conflict passed')
  }finally{server.close()}
}
