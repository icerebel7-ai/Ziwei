// Fictional files and accounts, isolated Staging only; no payout operations.
const fs=require('node:fs'),os=require('node:os'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const {createClient}=require('../nextjs/node_modules/@supabase/supabase-js')
const c=JSON.parse(fs.readFileSync(os.homedir()+'/.config/ziwei/staging.json'))
assert.equal(c.project_ref,'nxugldclbeeuhkwoyewg');assert.equal(c.url,'https://nxugldclbeeuhkwoyewg.supabase.co')
const options={auth:{persistSession:false,autoRefreshToken:false}}, db=createClient(c.url,c.service_role,options)
const ok=async p=>{const r=await p;if(r.error)throw r.error;return r.data}
const api=async(token,body)=>fetch(c.url+'/functions/v1/affiliate-receipts',{method:'POST',headers:{apikey:c.anon,authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)})
async function main(){
 const email='receipt-retry-'+crypto.randomUUID()+'@example.com',password=crypto.randomBytes(24).toString('base64url')
 const user=(await ok(db.auth.admin.createUser({email,password,email_confirm:true}))).user
 await ok(db.from('profiles').update({role:'admin'}).eq('id',user.id));const token=(await ok(createClient(c.url,c.anon,options).auth.signInWithPassword({email,password}))).session.access_token
 const batch='994cf66a-a1d8-4215-914b-4fb28fc413a7', bytes=Buffer.from('%PDF-1.4\n% retry fixture\n%%EOF\n'), content=bytes.toString('base64'), hash=crypto.createHash('sha256').update(bytes).digest('hex')
 const prior=await ok(db.from('affiliate_batches').select('status,amount_minor,simulation').eq('id',batch).single())
 const ledger=await ok(db.from('affiliate_ledger').select('id,batch_id').eq('batch_id',batch))
 const reserve=async key=>ok(db.rpc('affiliate_receipts',{p_actor_id:user.id,p_action:'reserve',p_payload:{batch_id:batch,request_id:key,mime:'application/pdf',size:bytes.length,sha256:hash}}))
 const body=key=>({action:'upload',batch_id:batch,request_id:key,mime:'application/pdf',content})
 const key=crypto.randomUUID(), first=await reserve(key)
 // The object was written, but the upload response and completion were lost.
 await ok(db.storage.from('affiliate-simulation-receipts').upload(first.object_key,bytes,{contentType:'application/pdf',upsert:false}))
 let res=await api(token,body(key));assert.equal(res.status,200);assert.equal((await res.json()).receipt_id,first.receipt_id)
 res=await api(token,body(key));assert.equal(res.status,200);assert.equal((await res.json()).receipt_id,first.receipt_id)
 const changed={...body(key),content:Buffer.from('%PDF-other\n').toString('base64')};const conflict=await api(token,changed);assert.equal(conflict.status,409);assert.equal((await conflict.json()).error.code,'REQUEST_CONFLICT')
 const parallelKey=crypto.randomUUID();const responses=await Promise.all([api(token,body(parallelKey)),api(token,body(parallelKey))]); const values=await Promise.all(responses.map(async r=>({status:r.status,body:await r.json()})))
 assert(values.every(x=>[200,503].includes(x.status)));const retry=await api(token,body(parallelKey));assert.equal(retry.status,200);const settled=await retry.json();assert(values.filter(x=>x.status===200).every(x=>x.body.receipt_id===settled.receipt_id))
 const records=await ok(db.from('affiliate_simulation_receipts').select('id').eq('created_by',user.id).eq('request_id',parallelKey));assert.equal(records.length,1)
 await ok(db.storage.from('affiliate-simulation-receipts').update(first.object_key,Buffer.from('%PDF-corrupt'),{contentType:'application/pdf'}))
 assert.equal((await api(token,body(key))).status,409);await ok(db.storage.from('affiliate-simulation-receipts').update(first.object_key,bytes,{contentType:'application/pdf'}))
 await ok(db.from('profiles').update({role:'user'}).eq('id',user.id));assert.equal((await api(token,body(key))).status,403)
 assert.deepEqual(await ok(db.from('affiliate_batches').select('status,amount_minor,simulation').eq('id',batch).single()),prior)
 assert.deepEqual(await ok(db.from('affiliate_ledger').select('id,batch_id').eq('batch_id',batch)),ledger)
 console.log('ok: lost response, repeat completion, conflict, simultaneous retry, corruption, role revocation, unchanged batch and ledger')
}
main().catch(e=>{console.error(e);process.exit(1)})
