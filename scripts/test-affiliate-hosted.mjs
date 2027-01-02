import assert from 'node:assert/strict'
import {spawnSync,execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const run=(...args)=>spawnSync(process.execPath,['scripts/affiliate-hosted.mjs',...args],{encoding:'utf8'})
test('offline plan refuses unprotected aliases, wrong database, shared identities and stale builds',()=>{
  const dir=mkdtempSync(join(tmpdir(),'wf27-'))
  try {
    const file=join(dir,'plan.json')
    const plan={publishableSha256:'f'.repeat(64),sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),ref:'zctxvxmrscfmghtwbcpv',
      preview:'https://wf27-abc.vercel.app',deployment:'dpl_test',project:'prj_test',team:'team_test',
      ids:Array.from({length:5},()=>crypto.randomUUID()),migration:'20261231050000',
      edge:Object.fromEntries(['affiliate','affiliate-commands','affiliate-pilot-events','affiliate-pilot-events-v2','affiliate-rehearsal','affiliate-receipts','affiliate-receipts-v2'].map(x=>[x,1]))}
    function check(diff) {
      writeFileSync(file,JSON.stringify({...plan,...diff}))
      return run('plan',file).status
    }
    assert.equal(check({publishableSha256:'x'}),1)
    assert.equal(check({source:'other'}),1)
    assert.equal(check({}),0)
    const attempt=JSON.parse(run('blank',file).stdout)
    const attempts=join(dir,'runs.json')
    const exportRun=()=>{
      writeFileSync(attempts,JSON.stringify([attempt]))
      return run('report',attempts)
    }
    assert.equal(exportRun().status,1)
    const folder=join(dir,plan.deployment,attempt.at)
    mkdirSync(folder,{recursive:true})
    attempt.session={at:attempt.at,plan,restored:true,payoutsEnabled:false,revoked:true}
    for (const [id,row] of Object.entries(attempt.cases)) {
      row.actual=row.expected
      row.evidence='synthetic report regression'
      for (const name of Object.keys(row.files)) {
        const bytes=[attempt.sha,attempt.at,id,name].join(' ')+'\nfixture'
        writeFileSync(join(folder,id+'-'+name+'.txt'),bytes)
        row.files[name]=createHash('sha256').update(bytes).digest('hex')
      }
    }
    assert.equal(exportRun().status,0)
    writeFileSync(join(folder,'A18-device2.txt'),'changed')
    const changed=exportRun()
    assert.equal(changed.status,1)
    assert.equal(JSON.parse(changed.stdout)[0].cases.A18.status,'untested')
    delete attempt.cases.A17.files.registration2
    assert.equal(JSON.parse(exportRun().stdout)[0].cases.A17.status,'untested')
    for(const diff of [{preview:'https://example.com'},{preview:plan.preview+'?bypass=true'},{ref:'nxugldclbeeuhkwoyewg'},{ref:'mpcrbdljwxnpqlddhdbn'},{ref:'other'},
      {ids:plan.ids.map(()=>plan.ids[0])},{sha:'a'.repeat(40)},{edge:{}},{migration:'old'}]) assert.equal(check(diff),1)
  } finally { rmSync(dir,{recursive:true}) }
})

test('a copied local green run cannot pass as hosted evidence',()=>{
  const result=run('report','docs/affiliate-acceptance-local.json')
  assert.equal(result.status,1)
  assert.match(result.stdout,/untested/)
})

test('protected preview requires the exact ready deployment, project, team, build and anonymous denial',async()=>{
  const {checkPreview}=await import('./affiliate-preview.mjs')
  const p={deployment:'dpl_abc',preview:'https://wf27.vercel.app',team:'team_t',project:'prj_x',sha:'a'.repeat(40)}
  const deployment={projectSettings:{ssoProtection:{deploymentType:'preview'}},id:p.deployment,url:'wf27.vercel.app',target:null,readyState:'READY',ownerId:p.team,team:{id:p.team},gitSource:{sha:p.sha},teamId:p.team,projectId:p.project,meta:{githubCommitSha:p.sha}}
  checkPreview(p,deployment,401)
  for(const diff of [{projectSettings:{}},{target:'production'},{ownerId:'other'},{team:{id:'other'}},{gitSource:{}},{teamId:'other'},{url:'other.vercel.app'},{meta:{}},{readyState:'ERROR'}])
    assert.throws(()=>checkPreview(p,{...deployment,...diff},401))
  assert.throws(()=>checkPreview(p,deployment,200))
})

test('native owner and team require exact SSO return and a member response from this build',async()=>{
  const {checkPreview}=await import('./affiliate-preview.mjs')
  const p={deployment:'dpl_a',preview:'https://only.vercel.app',team:'team_t',project:'prj_x',sha:'b'.repeat(40)}
  const d={projectSettings:{ssoProtection:{deploymentType:'all_except_custom_domains'}},id:p.deployment,url:'only.vercel.app',target:null,readyState:'READY',ownerId:p.team,team:{id:p.team},projectId:p.project,meta:{githubCommitSha:p.sha},gitSource:{sha:p.sha}}
  const location='https://vercel.com/sso-api?url='+encodeURIComponent(p.preview+'/')+'&nonce=abc'
  const member={url:p.preview+'/',status:200,sha:p.sha}
  checkPreview(p,d,302,location,member)
  for(const url of [undefined,location+'&url=evil',location.replace('only','other'),location.replace('sso-api','login'),location.replace('.com','.com.evil'),location+'&bypass=1'])
    assert.throws(()=>checkPreview(p,d,302,url,member))
  for(const bad of [undefined,{...member,status:302},{...member,sha:'x'},{...member,url:'https://other.vercel.app/'}])
    assert.throws(()=>checkPreview(p,d,302,location,bad))
})

test('static rehearsal has no rewrites, old project, environment secrets or production layout',async()=>{
  const {buildPreview}=await import('./affiliate-static.mjs')
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='leaked_fixture'
  const files=await buildPreview()
  assert.deepEqual(Object.keys(files).sort(),['app.css','app.js','index.html','vercel.json'])
  assert.doesNotMatch(Object.values(files).join(''),/leaked_fixture|mpcrbdljwxnpqlddhdbn|nxugldclbeeuhkwoyewg|rewrites/)
  assert.match(files['index.html'],/connect-src https:\/\/zctxvxmrscfmghtwbcpv.supabase.co/)
})

test('isolated browser opens five-account login without an external request',async()=>{
  const {buildPreview}=await import('./affiliate-static.mjs')
  const {createRequire}=await import('node:module')
  const files=await buildPreview()
  const browser=await createRequire(import.meta.url)('playwright-core').chromium.launch({channel:'chrome'})
  try{
    const page=await browser.newPage()
    const failures=[]
    page.on('pageerror',e=>failures.push(e.message))
    await page.addInitScript(()=>{localStorage.language||='zh';window.wf27Publishable='sb_publishable_fixture';window.wf27Ids=['a','b','c','d','e'];window.wf27Sessions||=['1','2','3','4','5']})
    const calls=[]
    const user={id:'d',email:'wf27-d@example.invalid'}
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url())
      if(url.origin==='https://zctxvxmrscfmghtwbcpv.supabase.co'){
        const reply=json=>route.fulfill({json})
        if(url.pathname==='/auth/v1/logout')return reply({})
        if(url.pathname==='/auth/v1/user')return reply(user)
        if(url.pathname==='/rest/v1/profiles')return reply({role:'user',credits:0})
        if(url.pathname==='/rest/v1/credit_ledger')return reply([{id:'1',delta:-10,balance_after:12,created_at:'2026-01-01',metadata:{allocations:[{lot_id:'usage-lot',credits:10}]}}])
        if(url.pathname==='/rest/v1/rpc/my_refund_orders')return reply([])
        if(url.pathname==='/functions/v1/affiliate'){
          const {action}=route.request().postDataJSON()
          calls.push(action)
          if(calls.length>5)return route.abort()
          const partner={id:'partner',status:'active'}
          if(action==='me')await new Promise(resolve=>setTimeout(resolve,20))
          return reply({pilot_access:{enabled:true},me:{partner},partner_overview:{membership:partner,rules:[],summary:[],batches:[],commissions:[],registration_count:0,verified_buyers:0}}[action])
        }
      }
      const u=new URL(route.request().url())
      if(u.origin!=='http://127.0.0.1'){failures.push(u.origin);return route.abort()}
      const file=u.pathname.slice(1)||'index.html'
      return route.fulfill({body:files[file],contentType:file.endsWith('js')?'application/javascript':file.endsWith('css')?'text/css':'text/html'})
    })
    await page.goto('http://127.0.0.1/')
    await page.waitForTimeout(500)
    assert.deepEqual(failures,[])
    assert.equal(await page.locator('option').count(),5)
    assert.equal(await page.textContent('form button'),'登录')
    await page.getByText('English',{exact:true}).click({timeout:1500})
    assert.equal(await page.textContent('form button'),'Sign in')
    await page.selectOption('select','d')
    const enc=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
    const access=enc({alg:'ES256'})+'.'+enc({iss:'https://zctxvxmrscfmghtwbcpv.supabase.co/auth/v1',aud:'authenticated',session_id:'4',sub:user.id,exp:Math.floor(Date.now()/1000)+3600})+'.YWJj'
    await page.fill('input[name=access]',access,{timeout:1500})
    await page.click('form button')
    await page.waitForTimeout(900)
    assert.deepEqual(failures,[])
    assert.deepEqual(calls,['pilot_access','me','partner_overview'])
    assert.ok(await page.locator('summary').count()>0)
    assert.equal((await page.context().cookies()).length,0)
    await page.getByRole('button',{name:'Sign out'}).click()
    await page.locator('form').waitFor({timeout:2000})
    user.id='c'
    user.email='wf27-c@example.invalid'
    await page.setViewportSize({width:320,height:800})
    await page.goto('http://127.0.0.1/')
    await page.selectOption('select','c',{timeout:2500})
    await page.fill('input[name=access]',enc({alg:'ES256'})+'.'+enc({iss:'https://zctxvxmrscfmghtwbcpv.supabase.co/auth/v1',aud:'authenticated',session_id:'3',sub:'c',exp:Math.floor(Date.now()/1000)+3600})+'.YWJj')
    await page.click('form button')
    page.setDefaultTimeout(2500)
    await page.getByRole('button',{name:'Simulate registration'}).click()
    const consent=page.locator('input[type=checkbox]')
    await consent.nth(0).check()
    await consent.nth(1).check()
    assert.equal(await consent.nth(0).isChecked(),false)
    await page.getByRole('button',{name:'Simulate top-up'}).click()
    await page.getByRole('button',{name:'Use 10 simulated credits'}).click()
    await page.reload()
    await page.getByText('Simulated balance · 20').waitFor()
    await page.getByText(/−10 · 20/).waitFor()
    await page.locator('summary').filter({hasText:/credit usage/i}).click()
    await page.getByText(/usage-lot/).waitFor()
    await page.addInitScript(()=>{if(!window.wf27Actor)window.wf27Actor='d'})
    await page.reload()
    await page.locator('form').waitFor()
    assert.equal(await page.locator('option').count(),1)
    const {openWorkspace}=await import('./affiliate-preview.mjs')
    const plan={preview:'http://127.0.0.1',ids:['a','b','c','d','e'],payment:'order-id'}
    const buyerToken=enc({alg:'ES256'})+'.'+enc({iss:'https://zctxvxmrscfmghtwbcpv.supabase.co/auth/v1',aud:'authenticated',session_id:'6',sub:'c',exp:Math.floor(Date.now()/1000)+3600})+'.YWJj'
    await openWorkspace(page,plan,{browserTokens:[,,,,,buyerToken],browserSessions:['1','2','3','4','5'],deviceSession:'6',publishable:'sb_publishable_fixture'},2,5,{payment:plan.payment})
    assert.deepEqual(failures,[])
  }finally{await browser.close()}
})

test('restricted Edge admits only configured synthetic users on the new target',async()=>{
  const {affiliatePilotAllowed}=await import('../server/supabase/functions/_shared/affiliate-pilot.ts')
  const origin='https://zctxvxmrscfmghtwbcpv.supabase.co'
  const ids=Array.from({length:5},()=>crypto.randomUUID())
  const allowed=(url,user,list,action)=>affiliatePilotAllowed(url,user&&ids['abcde'.indexOf(user)],list.split(',').map(x=>ids['abcde'.indexOf(x)]).join(','),action)
  assert.equal(allowed(origin,'a','a,b,c,d,e'),true)
  for(const action of ['create_batch','batch_status','upload','pilot_event']){
    assert.equal(allowed(origin,'e','a,b,c,d,e',action),false)
    assert.equal(allowed(origin,'a','a,b,c,d,e',action),true)
  }
  assert.equal(allowed(origin,'a','a,b,c,d,e','reconcile'),false)
  assert.equal(allowed(origin,'e','a,b,c,d,e','reconcile'),true)
  assert.equal(allowed(origin,'a','a,a,c,d,e'),false)
  assert.equal(allowed(origin,null,'a,b,c,d,e'),false)
  assert.equal(allowed(origin,'x','a,b,c,d,e'),false)
})

test('new Edge target uses opaque server and publishable keys without legacy credentials',async()=>{
  const {registerHooks}=await import('node:module')
  const hooks=registerHooks({resolve(url,context,next){
    if(url.startsWith('https://esm.sh/'))return {shortCircuit:true,url:'data:text/javascript,export const createClient=(url,key)=>({url,key}); export class SupabaseClient {}'}
    return next(url,context)
  }})
  const env={SUPABASE_URL:'https://zctxvxmrscfmghtwbcpv.supabase.co',SUPABASE_SECRET_KEYS:'{"default":"sb_secret_fixture"}',SUPABASE_PUBLISHABLE_KEYS:'{"default":"sb_publishable_fixture"}'}
  globalThis.Deno={env:{get:key=>env[key]}}
  try{
    const {createServiceClient,pilotApiKey}=await import('../server/supabase/functions/_shared/client.ts')
    assert.equal(createServiceClient().key,'sb_secret_fixture')
    assert.equal(pilotApiKey(),'sb_publishable_fixture')
    delete env.SUPABASE_SECRET_KEYS
    assert.throws(createServiceClient)
  }finally{hooks.deregister();delete globalThis.Deno}
})

test('file deployments require the complete independent rebuild and exact member response',async()=>{
  const {checkPreview}=await import('./affiliate-preview.mjs')
  const {manifest}=await import('./affiliate-static.mjs')
  const p={source:'files',deployment:'dpl_a',preview:'https://only.vercel.app',team:'team_t',project:'prj_x',sha:'b'.repeat(40)}
  const files={'index.html':'html','app.css':'css','app.js':'js','vercel.json':'{}'}
  const d={projectSettings:{ssoProtection:{deploymentType:'all'}},id:p.deployment,url:'only.vercel.app',target:null,readyState:'READY',ownerId:p.team,team:{id:p.team},projectId:p.project,meta:{githubCommitSha:p.sha,wf27ManifestSha256:manifest(files).digest}}
  const member={url:p.preview+'/',status:200,sha:p.sha}
  const proof={local:files,remote:{...files}}
  checkPreview(p,d,401,null,member,proof)
  for(const remote of [{},{...files,'app.js':'other'},{...files,'other':'extra'},{...files,'vercel.json':'x'}])
    assert.throws(()=>checkPreview(p,d,401,null,member,{local:files,remote}))
  for(const bad of [{gitSource:{}},{gitSource:{sha:'x'}},{meta:{githubCommitSha:p.sha}},{team:{id:'other'}}])
    assert.throws(()=>checkPreview(p,{...d,...bad},401,null,member,proof))
  assert.throws(()=>checkPreview(p,d,401,null,member))
  assert.throws(()=>checkPreview(p,d,401,null,{...member,url:'https://other.vercel.app/'},proof))
})

test('member return, static assets and business routes fail closed',async()=>{
  const {allowRequest,checkAsset}=await import('./affiliate-preview.mjs')
  const preview='https://only.vercel.app',origin='https://zctxvxmrscfmghtwbcpv.supabase.co'
  assert.ok(allowRequest(preview,preview+'/','GET',true))
  assert.ok(allowRequest(preview,origin+'/rest/v1/credit_ledger?select=id','GET',false))
  for(const [url,method,nav] of [[preview+'/?redirect=bad','GET',true],[preview+'.evil/','GET',true],[preview+'/app.js','POST',false],[origin+'/auth/v1/token?grant_type=password','POST',false],[origin+'/auth/v1/user','GET',true],[origin+'/functions/v1/payment-checkout','POST',false],[origin+'/rest/v1/credit_ledger','POST',false]])
    assert.equal(allowRequest(preview,url,method,nav),false)
  const files={'app.css':'abc','vercel.json':JSON.stringify({headers:[{headers:[{value:'csp'}]}]})}
  const headers={'content-security-policy':'csp'}
  checkAsset(files,'app.css',200,headers,Buffer.from('abc'))
  for(const args of [[302,headers,'abc'],[200,{},'abc'],[200,headers,'abcd'],[200,{...headers,refresh:'0'},'abc']])
    assert.throws(()=>checkAsset(files,'app.css',...args))
})

test('isolated seven Edge handlers reject wrong projects and require target Auth verification',async()=>{
  const {buildEdge}=await import('./affiliate-edge.mjs')
  const {createRequire}=await import('node:module')
  const {runInNewContext}=await import('node:vm')
  const dir=mkdtempSync(join(tmpdir(),'wf27-edge-'))
  try{
    const root=join(dir,'functions')
    const names=buildEdge(root)
    assert.equal(names.length,7)
    const ids=Array.from({length:5},()=>crypto.randomUUID())
    const env={SUPABASE_URL:'https://zctxvxmrscfmghtwbcpv.supabase.co',AFFILIATE_PILOT_USER_IDS:ids.join(','),SUPABASE_SECRET_KEYS:'{"default":"sb_secret_fixture"}'}
    const storage={upload:async()=>({error:{code:'sensitive',message:'private'}}),download:async()=>({error:'missing'})}
    const runtime={crypto,TextDecoder,Uint8Array,Deno:{env:{get:key=>env[key]}},Request,Response,URL,atob}
    for(const name of names){
      const {outputFiles}=await createRequire(import.meta.url)('esbuild').build({entryPoints:[join(root,name,'index.ts')],bundle:true,write:false,format:'iife',external:['https://*']})
      const start=()=>runInNewContext(outputFiles[0].text,{...runtime,require:()=>({serve:handler=>runtime.handler=handler,createClient:()=>({auth:{getUser:async token=>({data:{user:token===runtime.valid?{id:ids[0]}:null}})},storage:{from:()=>storage},rpc:async()=>({data:[]})})})})
      const origin=env.SUPABASE_URL
      for(const ref of ['nxugldclbeeuhkwoyewg','mpcrbdljwxnpqlddhdbn']){
        env.SUPABASE_URL='https://'+ref+'.supabase.co'
        assert.throws(start,/target/)
      }
      env.SUPABASE_URL=origin
      start()
      if(name!=='affiliate-rehearsal'&&!name.includes('receipts'))continue
      const call=async token=>(await runtime.handler(new Request('http://127.0.0.1/',{method:'POST',headers:{authorization:'Bearer '+token},body:'{"action":"list"}'}))).status
      const enc=data=>Buffer.from(JSON.stringify(data)).toString('base64url')
      const payload=enc({sub:ids[0],aud:'authenticated',iss:origin+'/auth/v1',exp:Math.floor(Date.now()/1000)+3600})
      const token=alg=>enc({alg})+'.'+payload+'.YWJj'
      runtime.valid=token('HS256')
      assert.equal(await call(runtime.valid),401)
      assert.equal(await call(token('ES256')),401)
      runtime.valid=token('ES256')
      if(name==='affiliate-rehearsal'){assert.equal(await call(runtime.valid),200);continue}
      const upload=()=>runtime.handler(new Request('http://127.0.0.1/',{method:'POST',headers:{authorization:'Bearer '+runtime.valid},body:JSON.stringify({action:'upload',request_id:crypto.randomUUID(),batch_id:crypto.randomUUID(),mime:'application/pdf',content:btoa('%PDF-demo')})}))
      const result=await upload()
      assert.equal(result.status,503)
      assert.doesNotMatch(await result.text(),/private|sensitive/)
      storage.download=async()=>({data:new Blob(['%PDF-demo'])})
      assert.equal((await upload()).status,503)
      const original=storage.upload
      storage.upload=async()=>({error:{statusCode:'409'}})
      assert.equal((await upload()).status,200)
      storage.upload=original
      storage.download=async()=>({error:'missing'})
    }
  }finally{rmSync(dir,{recursive:true})}
})

test('six isolated browser sessions exercise four protected surfaces and A18',async()=>{
  const {openWorkspace}=await import('./affiliate-preview.mjs')
  const {buildPreview}=await import('./affiliate-static.mjs')
  const {createRequire}=await import('node:module')
  const browser=await createRequire(import.meta.url)('playwright-core').chromium.launch({channel:'chrome'})
  const files=await buildPreview()
  const ids=Array.from({length:5},()=>crypto.randomUUID())
  const origin='https://zctxvxmrscfmghtwbcpv.supabase.co'
  const p={preview:'http://127.0.0.1',ids,payment:crypto.randomUUID()}
  const actors=[0,1,2,3,4,2]
  const enc=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
  const sessions=actors.map(()=>crypto.randomUUID())
  const browserTokens=actors.map((actor,i)=>enc({alg:'ES256'})+'.'+enc({iss:origin+'/auth/v1',aud:'authenticated',sub:ids[actor],session_id:sessions[i],exp:Math.floor(Date.now()/1000)+3600})+'.YWJj')
  const s={browserTokens,browserSessions:sessions.slice(0,5),deviceSession:sessions[5],publishable:'sb_publishable_fixture'}
  const failures=[]
  try{
    await Promise.all(actors.map(async(actor,i)=>{
      const context=await browser.newContext({serviceWorkers:'block'})
      const page=await context.newPage()
      page.on('pageerror',error=>failures.push(error.message))
      const id=ids[actor]
      const partner={id:ids[3],status:'active'}
      const overview={membership:partner,rules:[],summary:[],batches:[],commissions:[],events:[],settings:{feePolicy:{}}}
      await context.route('**/*',route=>{
        const req=route.request(),url=new URL(req.url())
        if(url.origin===p.preview){
          const file=url.pathname.slice(1)||'index.html'
          return route.fulfill({body:files[file],contentType:file.endsWith('js')?'application/javascript':file.endsWith('css')?'text/css':'text/html'})
        }
        if(url.origin!==origin||req.headers().authorization!=='Bearer '+browserTokens[i]){
          failures.push(url.pathname)
          return route.abort()
        }
        const action=req.method()==='POST'?req.postDataJSON().action:null
        const json=url.pathname==='/auth/v1/user'?{id,email:'wf27-'+id+'@example.invalid'}:
          url.pathname==='/rest/v1/profiles'?{role:[0,1,4].includes(actor)?'admin':'user',credits:0}:
          {list:{data:[]},pilot_access:{enabled:true},me:{partner},partner_overview:overview,admin_list:{partners:[]},admin_overview:overview}[action]??[]
        return route.fulfill({json})
      })
      await page.goto(p.preview)
      const order={payment:p.payment,fulfillment:'pending'}
      await openWorkspace(page,p,s,actor,i,order)
      if(actor===2){
        await page.locator('[data-confirm-pilot]').click({timeout:2000})
        order.fulfillment='fulfilled'
        await page.reload()
        await page.locator('output[data-state=fulfilled]').waitFor({timeout:3000})
      }
    }))
    assert.equal(browser.contexts().length,6)
    assert.deepEqual(failures,[])
  }finally{await browser.close()}
})
