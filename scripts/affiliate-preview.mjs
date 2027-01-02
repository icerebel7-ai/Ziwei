import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

import {buildPreview,manifest} from './affiliate-static.mjs'
import {browserActors,consumerActor,secondConsumerBrowser} from './affiliate-actors.mjs'
import targetConfig from './affiliate-target.cjs'
function checkDeployment(p,d) {
  assert.ok(['preview','all_except_custom_domains','all'].includes(d.projectSettings?.ssoProtection?.deploymentType))
  assert.equal(d.id,p.deployment)
  if ('teamId' in d) assert.equal(d.teamId,p.team)
  assert.equal(d.ownerId,p.team)
  assert.equal(d.team?.id,p.team)
  assert.match(p.sha,/^[a-f0-9]{40}$/)
  if(p.source==='files')assert.ok(d.gitSource==null)
  else assert.equal(d.gitSource?.sha,p.sha)
  assert.equal(d.projectId,p.project)
  assert.equal(d.target,null)
  assert.equal(d.readyState,'READY')
  assert.equal(d.meta.githubCommitSha,p.sha)
  assert.equal('https://'+d.url,p.preview)
}

export function checkPreview(p,d,status,location,member,proof) {
  checkDeployment(p,d)
  if(p.source==='files'){
    assert.deepEqual(Object.keys(proof.local).sort(),['app.css','app.js','index.html','vercel.json'])
    assert.equal(d.meta.wf27ManifestSha256,manifest(proof.local).digest)
    assert.deepEqual(manifest(proof.remote),manifest(proof.local))
    assert.deepEqual(member,{url:p.preview+'/',status:200,sha:p.sha})
  }
  if (status===401) return
  checkSSO(p,status,location)
  assert.equal(member?.url,p.preview+'/')
  assert.equal(member.status,200)
  assert.equal(member.sha,p.sha)
}

function checkSSO(p,status,location){
  assert.equal(status,302)
  const url=new URL(location)
  assert.equal(url.origin+url.pathname,'https://vercel.com/sso-api')
  assert.ok(!url.username && !url.password && !url.hash)
  assert.deepEqual([...url.searchParams.keys()].sort(),['nonce','url'])
  assert.match(url.searchParams.get('nonce'),/^[a-zA-Z0-9._~-]+$/)
  assert.equal(url.searchParams.get('url'),p.preview+'/')
}

export function allowRequest(preview,href,method,navigation){
  const url=new URL(href)
  if(url.username||url.password||url.hash)return false
  if(url.origin===preview)return method==='GET'&&!url.search&&
    (navigation?url.pathname==='/':['/app.css','/app.js'].includes(url.pathname))
  if(navigation||url.origin!==targetConfig.origin)return false
  const path=url.pathname
  const accepts=verb=>method===verb||method==='OPTIONS'
  if(path==='/auth/v1/token')return false
  if(path==='/auth/v1/logout')return accepts('POST')&&url.search==='?scope=local'
  if(path==='/auth/v1/user')return accepts('GET')&&!url.search
  if(path==='/rest/v1/credit_ledger')return accepts('GET')
  if(path==='/rest/v1/profiles')return accepts('GET')||method==='PATCH'
  return accepts('POST')&&!url.search&&/^\/(functions\/v1\/affiliate(-commands|-rehearsal|-receipts(-v2)?)?|rest\/v1\/rpc\/(my_refund_orders|request_order_refund|support_order_refund|reconcile_order_loss))$/.test(path)
}

export function checkAsset(files,name,status,headers,bytes){
  assert.equal(status,200)
  assert.equal(headers['content-security-policy'],JSON.parse(files['vercel.json']).headers[0].headers[0].value)
  for(const key of ['link','refresh','report-to','reporting-endpoints','nel','content-security-policy-report-only'])assert.ok(!(key in headers))
  assert.ok(Buffer.from(files[name]).equals(Buffer.from(bytes)))
}

async function memberLogin(context,p){
  const login=await context.newPage()
  const root=p.preview+'/'
  let returned=false
  // Never render a deployment response during SSO. Follow only checked hops.
  const guard=async route=>{
    try{
      const req=route.request(),url=new URL(req.url())
      assert.equal(req.frame().page(),login)
      assert.ok(!url.username&&!url.password)
      assert.ok(url.origin==='https://vercel.com'||url.href===root)
      if(url.href===root)assert.ok(req.isNavigationRequest()&&req.method()==='GET')
      const r=await route.fetch({maxRedirects:0})
      if(r.status()>=300&&r.status()<400){
        const dest=new URL(r.headers().location,url)
        if(url.href===root)checkSSO(p,r.status(),dest.href)
        assert.ok(req.isNavigationRequest()&&(dest.origin==='https://vercel.com'||dest.href===root))
        assert.ok(!dest.username&&!dest.password)
        const safe=dest.href.replaceAll('&','&amp;').replaceAll('"','&quot;')
        return route.fulfill({contentType:'text/html',body:'<meta http-equiv="refresh" content="0;url='+safe+'">'})
      }
      if(url.href!==root)return route.fulfill({response:r})
      assert.equal(r.status(),200)
      returned=true
      return route.fulfill({contentType:'text/plain',body:'WF27'})
    }catch{return route.abort()}
  }
  await context.route('**/*',guard)
  try{
    console.log('Complete Vercel member login and return to the protected deployment.')
    await login.goto('https://vercel.com/login')
    console.log('After login, navigate in this tab to '+root)
    await login.waitForURL(root,{timeout:180000})
    assert.ok(returned&&context.pages().length===1)
  }finally{await login.close();await context.unroute('**/*',guard)}
}

function checkHead(p){
  assert.equal(execFileSync('git',['status','--porcelain']).length,0)
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),p.sha)
}

export async function verify(p,s,context) {
  assert.equal(p.ref,targetConfig.ref)
  checkHead(p)
  async function get(url,token,raw=false) {
    const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+token}})
    assert.equal(r.status,200)
    return raw?Buffer.from(await r.arrayBuffer()):r.json()
  }
  function vercel(path,raw=false) {
    const endpoint=path+'?teamId='+p.team
    if (s.vercel) return get('https://api.vercel.com'+endpoint,s.vercel,raw)
    const output=execFileSync('vercel',['api',endpoint,'--method','GET','--scope',p.team],
      {maxBuffer:16000000,timeout:20000,stdio:['ignore','pipe','pipe'],env:{HOME:process.env.HOME,PATH:process.env.PATH}})
    return raw?output:JSON.parse(output)
  }
  const d=await vercel('/v13/deployments/'+p.deployment)
  const project=await vercel('/v9/projects/'+p.project)
  assert.equal(project.id,p.project)
  assert.equal(project.accountId,p.team)
  d.projectSettings=project
  checkDeployment(p,d)
  const response=await fetch(p.preview,{redirect:'manual',signal:AbortSignal.timeout(15000)})
  assert.ok([401,302].includes(response.status))
  assert.equal(response.headers.get('server')?.toLowerCase(),'vercel')
  const files=await buildPreview()
  checkHead(p)
  let proof
  if(p.source==='files'){
    const remote={}
    const entries=await vercel('/v6/deployments/'+p.deployment+'/files')
    assert.deepEqual(entries.map(entry=>entry.name).sort(),Object.keys(files).sort())
    for(const entry of entries){
      assert.equal(entry.type,'file')
      assert.match(entry.uid,/^[a-zA-Z0-9_-]+$/)
      remote[entry.name]=await vercel('/v8/deployments/'+p.deployment+'/files/'+entry.uid,true)
    }
    proof={local:files,remote}
    assert.deepEqual(manifest(remote),manifest(files))
    assert.equal(d.meta.wf27ManifestSha256,manifest(files).digest)
  }
  if(response.status===302)checkSSO(p,302,response.headers.get('location'))
  if(!context.pages().length){
    await context.routeWebSocket('**/*',socket=>socket.close())
    await memberLogin(context,p)
  }
  // Reverification replaces all active app pages before changing the route guard.
  for(const previous of context.pages())await previous.close()
  await context.unrouteAll({behavior:'wait'})
  const page=await context.newPage()
  const loaded=new Set()
  page.on('popup',popup=>popup.close())
  await context.route('**/*',async route=>{
    try{
      const req=route.request(),url=new URL(req.url())
      if(req.frame().page()!==page)return route.abort()
      if(!allowRequest(p.preview,url.href,req.method(),req.isNavigationRequest()))return route.abort()
      const r=await route.fetch({maxRedirects:0})
      if(r.status()>=300&&r.status()<400)return route.abort()
      if(url.origin===p.preview){
        const name=url.pathname==='/'?'index.html':url.pathname.slice(1)
        checkAsset(files,name,r.status(),r.headers(),await r.body())
        if(req.frame().page()===page)loaded.add(name)
      }
      return route.fulfill({response:r})
    }catch{return route.abort()}
  })
  try {
    const result=await page.goto(p.preview,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>[...document.styleSheets].some(sheet=>sheet.href===location.origin+'/app.css'&&sheet.cssRules.length),null,{timeout:5000})
    assert.deepEqual([...loaded].sort(),['app.css','app.js','index.html'])
    assert.equal(result.request().redirectedFrom(),null)
    const member={url:page.url(),status:result.status(),sha:await page.locator('meta[name=wf27]').getAttribute('content',{timeout:5000})}
    assert.deepEqual(member,{url:p.preview+'/',status:200,sha:p.sha})
    checkPreview(p,d,response.status,response.headers.get('location'),member,proof)
  } catch(error) { await page.close(); throw error }
  const functions=await get('https://api.supabase.com/v1/projects/'+p.ref+'/functions',s.management)
  for (const [slug,version] of Object.entries(p.edge)) {
    const matches=functions.filter(f=>f.slug===slug)
    assert.equal(matches.length,1)
    assert.equal(matches[0].status,'ACTIVE')
    assert.equal(matches[0].verify_jwt,false)
    assert.equal(matches[0].version,version)
  }
  return page
}

export async function openWorkspace(page,p,s,browserIndex,trace) {
  const actor=browserActors[browserIndex]
  const context=page.context()
  if(actor===consumerActor)await page.exposeFunction('wf27ReadOrder',()=>trace)
  const sessions=[...s.browserSessions]
  if(browserIndex===secondConsumerBrowser)sessions[actor]=s.deviceSession
  await context.addInitScript(({origin,ids,publishable,sessions,actor})=>{
      if(location.origin===origin) Object.assign(window,{wf27Ids:ids,wf27Actor:ids[actor],wf27Publishable:publishable,wf27Sessions:sessions})
    },{origin:p.preview,ids:p.ids,publishable:s.publishable,sessions,actor})
  await page.reload()
  await page.locator('form input[name=access]').fill(s.browserTokens[browserIndex],{timeout:10000})
  await page.locator('form button').click()
  const selector=['#rehearsal-title','#rehearsal-title','summary','details summary','[role=tab]'][actor]
  for(const width of [320,390,820,1360]){
    await page.setViewportSize({width,height:850})
    await page.locator(selector).first().waitFor({timeout:15000})
    await page.locator('main > button').first().click()
    await page.reload()
    await page.locator(selector).first().waitFor({timeout:15000})
    assert.equal(await page.locator('[role=alert]').count(),0)
    if(actor===consumerActor)assert.ok((await page.locator('output').first().innerText()).includes(p.payment))
    assert.equal(await page.evaluate(()=>window.wf27User.user.id),p.ids[actor])
  }
}
