// Isolated staging only; fictional content and disposable test users. No transfers.
const fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict'), crypto = require('node:crypto')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')
const cfg = JSON.parse(fs.readFileSync(os.homedir() + '/.config/ziwei/staging.json'))
const preview = JSON.parse(fs.readFileSync(os.homedir() + '/.config/ziwei/staging-preview.json'))
assert.equal(cfg.project_ref, 'nxugldclbeeuhkwoyewg'); assert.equal(cfg.url, 'https://nxugldclbeeuhkwoyewg.supabase.co')
const opt = { auth: { persistSession: false, autoRefreshToken: false } }
const db = createClient(cfg.url, cfg.service_role, opt)
const api = async (token, body) => fetch(cfg.url + '/functions/v1/affiliate-receipts', { method: 'POST', headers: { apikey: cfg.anon, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) })
const ok = async p => { const r = await p; if (r.error) throw r.error; return r.data }
const login = async (email, password) => (await ok(createClient(cfg.url, cfg.anon, opt).auth.signInWithPassword({ email, password }))).session.access_token
async function main () {
 const tag = crypto.randomBytes(8).toString('hex'), password = crypto.randomBytes(24).toString('base64url')
 const make = async kind => { const email = `receipts-${kind}-${tag}@example.com`; const u = (await ok(db.auth.admin.createUser({ email, password, email_confirm: true }))).user; return { id: u.id, token: await login(email, password) } }
 const admin = await make('admin'), outsider = await make('outsider'); await ok(db.from('profiles').update({ role: 'admin' }).eq('id', admin.id))
 const ownerToken = await login(preview.partner.email, preview.partner.password)
 const batch = '994cf66a-a1d8-4215-914b-4fb28fc413a7'
 const ledgerBefore = await ok(db.from('affiliate_ledger').select('id,batch_id').eq('batch_id',batch))
 const before = await ok(db.from('affiliate_batches').select('status,amount_minor,simulation').eq('id',batch).single())
 const bytes = Buffer.from('%PDF-1.4\n% fictional simulation receipt\n%%EOF\n'), content = bytes.toString('base64')
 assert.equal((await api(null,{ action:'list',batch_id:batch })).status,401)
 assert.equal((await api(outsider.token,{ action:'list',batch_id:batch })).status,403)
 assert.equal((await api(ownerToken,{ action:'upload',request_id:crypto.randomUUID(),batch_id:batch,mime:'application/pdf',content })).status,403)
 assert.equal((await api(admin.token,{ action:'upload',request_id:crypto.randomUUID(),batch_id:batch,mime:'image/png',content })).status,400)
 const upload = await api(admin.token,{ action:'upload',request_id:crypto.randomUUID(),batch_id:batch,mime:'application/pdf',content }); assert.equal(upload.status,200); const {receipt_id:id} = await upload.json()
 assert.equal((await api(outsider.token,{ action:'download',receipt_id:id })).status,403)
 const list = await api(ownerToken,{ action:'list',batch_id:batch }); assert.equal(list.status,200); const listed=await list.json(); assert(listed.receipts.some(x=>x.id===id)); assert(!JSON.stringify(listed).includes('object_key'))
 const download = await api(ownerToken,{ action:'download',receipt_id:id }); assert.equal(download.status,200); assert.equal(download.headers.get('cache-control'),'private, no-store'); assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes)
 const meta = await ok(db.from('affiliate_simulation_receipts').select('object_key').eq('id',id).single())
 const direct = createClient(cfg.url,cfg.anon,{...opt, global:{headers:{Authorization:'Bearer '+ownerToken}}}); assert((await direct.storage.from('affiliate-simulation-receipts').download(meta.object_key)).error)
 assert((await direct.storage.from('affiliate-simulation-receipts').list('simulation')).error || (await direct.storage.from('affiliate-simulation-receipts').list('simulation')).data.length === 0)
 assert((await direct.storage.from('affiliate-simulation-receipts').upload('simulation/unauthorized',bytes,{contentType:'application/pdf'})).error)
 const publicGet=await fetch(`${cfg.url}/storage/v1/object/public/affiliate-simulation-receipts/${meta.object_key}`); assert.notEqual(publicGet.status,200)
 await ok(db.storage.from('affiliate-simulation-receipts').update(meta.object_key,Buffer.from('%PDF-changed'),{contentType:'application/pdf'})); assert.equal((await api(ownerToken,{action:'download',receipt_id:id})).status,500); await ok(db.storage.from('affiliate-simulation-receipts').update(meta.object_key,bytes,{contentType:'application/pdf'}))
 await ok(db.from('profiles').update({ role: 'user' }).eq('id', admin.id)); assert.equal((await api(admin.token,{action:'download',receipt_id:id})).status,403)
 for (const [mime, sample] of [['image/png', Buffer.from('89504e470d0a1a0a00000000','hex')], ['image/jpeg', Buffer.from('ffd8ff00ffd9','hex')]]) {
  const sent = await api(ownerToken,{action:'upload',request_id:crypto.randomUUID(),batch_id:batch,mime,content:sample.toString('base64')}); assert.equal(sent.status,403)
  const admin2 = await make(mime === 'image/png' ? 'adminpng' : 'adminjpeg'); await ok(db.from('profiles').update({role:'admin'}).eq('id',admin2.id))
  const up = await api(admin2.token,{action:'upload',request_id:crypto.randomUUID(),batch_id:batch,mime,content:sample.toString('base64')}); assert.equal(up.status,200); const ref = await up.json()
  const res = await direct.functions.invoke('affiliate-receipts',{body:{action:'download',receipt_id:ref.receipt_id}}); assert.ifError(res.error); assert(res.data instanceof Blob); assert.deepEqual(Buffer.from(await res.data.arrayBuffer()),sample)
 }
 const after = await ok(db.from('affiliate_batches').select('status,amount_minor,simulation').eq('id',batch).single()); assert.deepEqual(after,before); assert.deepEqual(await ok(db.from('affiliate_ledger').select('id,batch_id').eq('batch_id',batch)),ledgerBefore)
 console.log('ok: anonymous/ordinary/cross-role denial, invalid bytes, admin upload, owner download, direct storage denial, immediate revocation, batch unchanged')
}
main().catch(e=>{console.error(e);process.exit(1)})
