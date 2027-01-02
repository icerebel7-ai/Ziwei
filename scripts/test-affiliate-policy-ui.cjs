// Bundle the admin tab locally. Replace only the session, language and network adapters.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const {createRequire}=require('node:module')
const {resolve}=require('node:path')
const {readFileSync}=require('node:fs')
const base=resolve('nextjs')
const web=createRequire(resolve(base,'package.json'))

module.exports=async function testUI({a,b,c,query,db,owner,request,draftBatch,created,held}) {
  const files=new Map()
  async function keyUpload(key,bytes){
    if(files.has(key)) return {error:{statusCode:'409'}}
    files.set(key,new Blob([bytes]))
    return {error:null}
  }
  globalThis.localDb={
    storage:{from:()=>({
      upload:keyUpload,
      download:async key=>({data:files.get(key)}),
    })},
    auth:{getUser:async token=>({data:{user:{id:token}}})},
    async rpc(name,{p_actor_id,p_request_id,p_action,p_payload}) {
      const calls={
        affiliate_batch_command:'select affiliate_batch_command($1,$2,$3,$4) data',
        affiliate_admin_settings_command:'select affiliate_admin_settings_command($1,$2,$3,$4) data',
        affiliate_finance:'select affiliate_finance($1,$2,$3) data',
        affiliate_statement:'select affiliate_statement($1,$2,$3) data',
        affiliate_reports:'select affiliate_reports($1,$2,$3) data',
        affiliate_receipts:'select affiliate_receipts($1,$2,$3) data',
        affiliate_identity:'select affiliate_identity($1,$2,$3) data',
      }
      try { return await query(calls[name],p_request_id
        ? [p_actor_id,p_request_id,p_action,p_payload] : [p_actor_id,p_action,p_payload]) }
      catch(error) { return {error} }
    }
  }
  await import('../server/supabase/functions/affiliate-receipts-v2/index.ts')
  const receipts=handler
  const post=(actor,body)=>receipts(new Request('http://127.0.0.1/',{
    method:'POST',headers:{Authorization:'Bearer '+actor},body:JSON.stringify(body)}))
  const upload=async(actor,batch_id)=>(await (await post(actor,{action:'upload',requestId:crypto.randomUUID(),
    payload:{batch_id,mime:'application/pdf',content:btoa('%PDF-'+batch_id)}})).json()).data.receipt_id
  const receipt_id=await upload(b,created.id)
  const download={action:'download',receipt_id}
  assert.equal((await post(c,download)).status,200)
  assert.equal((await post(crypto.randomUUID(),download)).status,403)
  await db.query("update profiles set role='user' where id=$1",[c])
  assert.equal((await post(c,download)).status,403)
  await db.query("update profiles set role='admin' where id=$1",[c])
  files.set('simulation/'+receipt_id,new Blob(['%PDF-different']))
  assert.equal((await post(c,{action:'reconcile',receipt_id,batch_id:created.id})).status,500)
  console.log('A16 private download, revocation and storage corruption passed')
  await import('../server/supabase/functions/affiliate-commands/index.ts')
  const send=(actor,changes={},requestId=request)=>handler(new Request('http://127.0.0.1/',{
    method:'POST',headers:{Authorization:'Bearer '+actor},
    body:JSON.stringify({action:'create_batch',payload:{...draftBatch,...changes},requestId})
  }))
  assert.equal((await send(owner)).status,403)
  assert.equal((await send(a,{cutoff_at:'2025-02-03T00:00:00Z'})).status,409)
  const replay=await (await send(a)).json()
  assert.equal(replay.category,'replayed')
  assert.deepEqual(replay.data,{batchId:created.id,amountMinor:'2000'})
  for(const bad of [{min_amount:-1},{min_amount:0.5},{min_amount:null},{cutoff_at:'2099-01-01T00:00:00Z'},
    {arrival_evidence:'\t\t\t'},{cutoff_at:null},{currency:'JPY'}]){
    assert.equal((await send(a,bad,crypto.randomUUID())).status,400)
  }
  assert.equal((await send(a,{unreviewed:true})).status,409)
  console.log('Settlement HTTP access, replay and conflict passed')
  const mocks={
    '@/contexts/AuthContext':'export const useAuth=()=>({user:window.actor?{id:window.actor}:null})',
    '@/contexts/LanguageContext':`import {t} from './i18n'
      export const useLanguage=()=>({language:window.lang,t:key=>key.startsWith('affiliate.') ? t(window.lang,key) : key})`,
    './client':`export const supabase={auth:{onAuthStateChange:cb=>cb(null,{user:{id:window.actor},access_token:'synthetic'})}}
      export const invokeFunction=(route,body)=>window.request(body,route)`
  }
  const bundle=await build({absWorkingDir:base,stdin:{contents:`
    import {createRoot} from 'react-dom/client'
    import Tab from './components/admin/AffiliatesTab'
    const root=createRoot(document.body)
    window.render=()=>root.render(<Tab />)
    window.render()`,resolveDir:base,loader:'tsx'},
    bundle:true,write:false,jsx:'automatic',define:{'process.env.NEXT_PUBLIC_AFFILIATE_ENABLED':'"true"',
      'process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY':'"false"'},
    plugins:[{name:'synthetic',setup(build){
      build.onResolve({filter:/.*/},({path})=>mocks[path]?{path,namespace:'synthetic'}:undefined)
      build.onLoad({filter:/.*/,namespace:'synthetic'},({path})=>({contents:mocks[path],resolveDir:base}))
    }}]})
  const from=resolve(base,'app/globals.css')
  const {css}=await web('postcss')([web('@tailwindcss/postcss')({base})]).process(readFileSync(from,'utf8'),{from})
  const browser=await chromium.launch({channel:'chrome'})
  try {
    for(let [lang,width,actor] of [['zh',390,a],['en',1360,b]]) {
      const page=await browser.newPage({viewport:{width,height:850}})
      page.setDefaultTimeout(3500)
      page.on('pageerror',e=>console.error(e.message))
      await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
      await page.exposeFunction('request',async (body,route)=>{
        const response=route==='affiliate-receipts-v2'?await post(actor,body):await handler(new Request('http://127.0.0.1/',{
          method:'POST',headers:{Authorization:'Bearer '+actor},body:JSON.stringify(body),
        }))
        const data=await response.json()
        return response.ok?{data}:{error:{...data.error,status:response.status}}
      })
      async function load(){
        await page.goto('http://127.0.0.1/')
        await page.evaluate(values=>Object.assign(window,values) && null,{lang,actor})
        await page.addStyleTag({content:css})
        await page.addScriptTag({content:bundle.outputFiles[0].text})
        await page.getByRole('tab',{name:lang==='zh'?'订单与测试结算':'Orders and test settlements'}).click()
        await page.getByText(lang==='zh'?'原注册时间待核':'Original registration time needs review').first().waitFor()
        const report=page.getByRole('region',{name:lang==='zh'?'推广转化':'Referral performance'})
        assert.match(await report.innerText(),lang==='zh'?/点击 .*访客 .*注册 /:/Clicks .*Visitors .*Registrations /)
        assert.match(await report.innerText(),lang==='zh'?/USD · 有效订单/:/USD · Valid orders/)
        await page.getByRole('tab',{name:lang==='zh'?'佣金规则':'Rules'}).click()
      }
      await load()
      if(lang==='zh'){
        await page.getByLabel('变更原因').fill('UI synthetic policy')
        await page.locator("[name=limit_minor]").fill("5000")
        await page.locator('[name=effective_at]').fill('2020-01-01T00:00')
        await page.getByText('提交复核',{exact:true}).click()
        await page.getByRole('alert').waitFor()
        await page.locator('[name=effective_at]').fill('2099-01-01T00:00')
        await page.getByText('提交复核',{exact:true}).click()
        await page.getByRole('status').filter({hasText:'ruleSaved'}).waitFor()
        await load()
      }
      const row=page.getByRole('article').filter({hasText:'UI synthetic policy'})
      await row.waitFor()
      if(lang==='en'){
        await row.getByRole('button').click()
        await load()
        await row.getByText('Scheduled',{exact:true}).waitFor()
      } else if(await row.getByRole('button').count()) throw Error('Self-review exposed')
      if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error('Overflow')
      console.log(lang,width,'policy UI passed')
      await db.exec('begin')
      try {
        await query("select record_affiliate_provider_event('test_mode',$1,'refund.succeeded',$2,$3,5000,'USD')",
          [crypto.randomUUID(),'pay_'+held,crypto.randomUUID()])
        const finance=()=>page.getByRole('tab',{name:lang==='zh'?'订单与测试结算':'Orders and test settlements'}).click()
        await finance()
        const form=page.locator('form').filter({hasText:lang==='zh'?'生成模拟批次':'Create simulated batch'})
        await form.locator('select').selectOption(owner)
        await form.locator('[name=cutoff_at]').fill('2025-02-02T00:00:00')
        await form.locator('[name=arrival_evidence]').fill('Bank proof '+lang)
        const minimum=form.locator('input[type=number]')
        await db.exec('savepoint before_error')
        await minimum.fill('2801')
        await form.locator('button').click()
        await page.getByRole('alert').waitFor()
        await db.exec('rollback to before_error')
        await minimum.fill('2800')
        await form.locator('button').click()
        await page.getByRole('status').filter({hasText:'batchCreated'}).waitFor()
        await load()
        await finance()
        await page.getByText('Bank proof '+lang,{exact:true}).waitFor()
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
        const id=(await page.getByText('Bank proof '+lang,{exact:true}).locator('xpath=ancestor::*[@data-testid][1]').getAttribute('data-testid')).slice('affiliate-batch-'.length)
        const review=page.locator('form').filter({has:page.locator('[name=batch_id]')})
        const select=()=>review.locator('[name=batch_id]').selectOption(id)
        await select()
        await review.getByText(lang==='zh'?'模拟账户版本 1':'Simulated account version 1').waitFor()
        assert.equal(await review.locator('button').isDisabled(),true)
        actor=actor===a?b:a
        await load()
        await finance()
        await select()
        assert.match(await review.innerText(),/Bank proof/)
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
        await review.locator('button').click()
        await page.getByRole('status').filter({hasText:'batchStatusSaved'}).waitFor()
        await load()
        await finance()
        await select()
        await db.exec('savepoint payout')
        const reloadBatch=async()=>{ await load(); await finance(); await select() }
        const confirm=async()=>{
          await review.locator('button').click()
          await page.getByRole('status').filter({hasText:'batchStatusSaved'}).waitFor()
          await reloadBatch()
        }
        assert.match(await review.innerText(),lang==='zh'?/占用付款参考号/:/Reserve payment reference/)
        const instruction=lang==='zh'?'仅限一次人工出款演练':'One manual payout simulation only'
        await review.locator('button').click()
        await review.getByText(instruction,{exact:true}).waitFor()
        await reloadBatch()
        assert.equal(await review.getByText(instruction,{exact:true}).count(),0)
        const original=(lang==='zh'?'原付款参考号 ':'Original payment reference ')+id
        await review.getByText(original,{exact:true}).waitFor()
        await review.locator('[name=lookup_result]').selectOption('processing')
        await confirm()
        await review.getByText(original,{exact:true}).waitFor()
        assert.equal(await review.locator('option[value=submitted]').count(),0)
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
        await review.getByText(lang==='zh'?'处理中':'Processing',{exact:true}).filter({visible:true}).first().waitFor()
        await review.locator('[name=lookup_result]').selectOption('mismatch')
        await confirm()
        await review.getByText(original,{exact:true}).waitFor()
        await review.locator('[name=lookup_result]').selectOption('success')
        await review.locator('[name=proof_reference]').fill(id)
        await review.locator('[name=proof_currency]').fill('USD')
        await db.exec('savepoint wrong_amount')
        await review.locator('[name=proof_amount]').fill('1')
        await review.locator('[name=receipt_reference]').fill('Synthetic receipt '+lang)
        await review.locator('button').click()
        await page.getByRole('alert').waitFor()
        await review.getByText(original,{exact:true}).waitFor()
        await db.exec('rollback to wrong_amount')
        const current=(await query("select affiliate_finance($1,'admin_overview') data",[actor])).data.batches.find(row=>row.id===id)
        assert.equal(current.status,'unknown')
        await review.locator('[name=proof_amount]').fill(String(current.amount_minor))
        await confirm()
        assert.equal(await review.locator('[name=lookup_result]').count(),0)
        await page.getByTestId('affiliate-batch-'+id).getByText('Synthetic receipt '+lang,{exact:false}).waitFor()
        console.log(lang,width,'A11 reserve once, refresh, processing, mismatch and matched receipt passed')
        const row=page.getByTestId('affiliate-batch-'+id)
        const open=async()=>{
          await load()
          await finance()
          await row.getByRole('button',{name:lang==='zh'?'查看明细':'View details'}).click()
          await row.getByText(lang==='zh'?'下载回执':'Download receipt',{exact:true}).waitFor()
        }
        await upload(actor,id)
        await open()
        assert.equal(await row.locator('[name=channel_id]').count(),0)
        const previous=actor
        actor=c
        await open()
        const formC=row.locator('form')
        await formC.locator('[name=channel_id]').fill('test-016')
        await formC.locator('[name=amount_minor]').fill(String(current.amount_minor))
        await formC.locator('[name=currency]').fill('USD')
        await formC.locator('[name=receipt_reference]').fill('Synthetic receipt '+lang)
        await db.exec('savepoint duplicate_channel')
        await formC.locator('button').click()
        await row.getByRole('alert').waitFor()
        await db.exec('rollback to duplicate_channel')
        await formC.locator('[name=channel_id]').fill('TEST-017')
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
        await formC.locator('button').click()
        await row.getByText(/TEST-017/).waitFor()
        await open()
        await row.getByText(/TEST-017/).waitFor()
        assert.equal(await row.locator('[name=channel_id]').count(),0)
        const [download]=await Promise.all([page.waitForEvent('download'),
          page.getByRole('button',{name:lang==='zh'?'下载财务审计':'Download financial audit'}).click()])
        const audit=JSON.parse(readFileSync(await download.path(),'utf8'))
        const batch=audit.batches.find(item=>item.id===id)
        assert.equal(batch.reconciliation.channel_id,'TEST-017')
        assert.equal(batch.receipts[0].sha256,batch.reconciliation.sha256)
        assert.equal(batch.reconciliation.verifier,c)
        assert.equal(batch.account_version,1)
        assert.deepEqual(audit.history.filter(item=>item.details.batch_id===id && item.details.lookup)
          .map(item=>item.details.lookup.result),['processing','mismatch','success'])
        assert.doesNotMatch(JSON.stringify(audit),/object_key|simulation\//)
        await page.evaluate(()=>{window.actor=null;window.render()})
        await row.waitFor({state:'detached'})
        assert.equal(await page.getByRole('button',{name:/下载回执|Download receipt|下载财务审计|Download financial audit/}).count(),0)
        console.log(lang,width,'A16 independent reconciliation, duplicate blocked, reload, audit and sign-out passed')
        actor=previous
        await db.exec('rollback to payout')
        await reloadBatch()
        await review.locator('[name=status]').selectOption('failed')
        await review.locator('[name=change_account]').check()
        await review.locator('input[type=text]').fill('Synthetic account change')
        await review.locator('button').click()
        await page.getByRole('status').filter({hasText:'batchStatusSaved'}).waitFor()
        await load()
        await finance()
        await select()
        await review.getByText('Synthetic account change',{exact:true}).waitFor()
        console.log(lang,width,'batch with held sibling, independent review, account change and reload passed')
      } finally { await db.exec('rollback') }
      await page.close()
    }
  } finally { await browser.close() }
}
