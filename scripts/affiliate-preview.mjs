import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

import {buildPreview} from './affiliate-static.mjs'
import targetConfig from './affiliate-target.cjs'
function checkDeployment(p,d) {
  assert.ok(['preview','all_except_custom_domains','all'].includes(d.projectSettings?.ssoProtection?.deploymentType))
  assert.equal(d.id,p.deployment)
  if ('teamId' in d) assert.equal(d.teamId,p.team)
  assert.equal(d.ownerId,p.team)
  assert.equal(d.team?.id,p.team)
  assert.match(p.sha,/^[a-f0-9]{40}$/)
  assert.equal(d.gitSource?.sha,p.sha)
  assert.equal(d.projectId,p.project)
  assert.equal(d.target,null)
  assert.equal(d.readyState,'READY')
  assert.equal(d.meta.githubCommitSha,p.sha)
  assert.equal('https://'+d.url,p.preview)
}

export function checkPreview(p,d,status,location,member) {
  checkDeployment(p,d)
  if (status===401) return
  assert.equal(status,302)
  const url=new URL(location)
  assert.equal(url.origin+url.pathname,'https://vercel.com/sso-api')
  assert.ok(!url.username && !url.password && !url.hash)
  assert.deepEqual([...url.searchParams.keys()].sort(),['nonce','url'])
  assert.match(url.searchParams.get('nonce'),/^[a-zA-Z0-9._~-]+$/)
  assert.equal(url.searchParams.get('url'),p.preview+'/')
  assert.equal(member?.url,p.preview+'/')
  assert.equal(member.status,200)
  assert.equal(member.sha,p.sha)
}

export async function verify(p,s,context) {
  assert.equal(p.ref,targetConfig.ref)
  async function get(url,token) {
    const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+token}})
    assert.equal(r.status,200)
    return r.json()
  }
  function vercel(path) {
    const endpoint=path+'?teamId='+p.team
    if (s.vercel) return get('https://api.vercel.com'+endpoint,s.vercel)
    return JSON.parse(execFileSync('vercel',['api',endpoint,'--method','GET','--scope',p.team],
      {encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe'],env:{HOME:process.env.HOME,PATH:process.env.PATH}}))
  }
  const d=await vercel('/v13/deployments/'+p.deployment)
  const project=await vercel('/v9/projects/'+p.project)
  assert.equal(project.id,p.project)
  assert.equal(project.accountId,p.team)
  d.projectSettings=project
  checkDeployment(p,d)
  const response=await fetch(p.preview,{redirect:'manual',signal:AbortSignal.timeout(15000)})
  assert.ok([401,302].includes(response.status))
  const files=await buildPreview()
  if (!context.pages().length) {
    const login=await context.newPage()
    await login.goto('https://vercel.com/login')
    console.log('Sign in as an authorized Vercel member, then close only the login tab.')
    await login.waitForEvent('close',{timeout:180000})
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url())
      if(url.origin===targetConfig.origin && /^\/(auth\/v1\/(user|token|logout)|functions\/v1\/affiliate(-commands|-rehearsal|-receipts(-v2)?)?|rest\/v1\/(profiles|rpc\/(my_refund_orders|request_order_refund|support_order_refund|reconcile_order_loss)))$/.test(url.pathname))
        return route.continue()
      const name=url.pathname==='/'?'index.html':url.pathname.slice(1)
      if(url.origin!==p.preview || url.search || !['index.html','app.js','app.css'].includes(name)) return route.abort()
      const response=await route.fetch({maxRedirects:0})
      if(response.status()!==200 || await response.text()!==files[name]) return route.abort()
      return route.fulfill({response})
    })

  }
  const page=await context.newPage()
  try {
    const result=await page.goto(p.preview,{waitUntil:'domcontentloaded'})
    assert.equal(result.request().redirectedFrom(),null)
    const member={url:page.url(),status:result.status(),sha:await page.locator('meta[name=wf27]').getAttribute('content',{timeout:5000})}
    assert.deepEqual(member,{url:p.preview+'/',status:200,sha:p.sha})
    checkPreview(p,d,response.status,response.headers.get('location'),member)
  } catch(error) { await page.close(); throw error }
  assert.equal(response.headers.get('server')?.toLowerCase(),'vercel')
  const functions=await get('https://api.supabase.com/v1/projects/'+p.ref+'/functions',s.management)
  for (const [slug,version] of Object.entries(p.edge)) {
    const matches=functions.filter(f=>f.slug===slug)
    assert.equal(matches.length,1)
    assert.equal(matches[0].status,'ACTIVE')
    assert.equal(matches[0].version,version)
  }
  return page
}

export async function openWorkspace(page,p,s) {
  const context=page.context()
  await context.addInitScript(({origin,ids,anon})=>{
      if(location.origin===origin) Object.assign(window,{wf27Ids:ids,wf27Anon:anon})
    },{origin:p.preview,ids:p.ids,anon:s.anon})
  await page.reload()
  await page.locator('select option').first().waitFor({state:'attached',timeout:10000})
}
