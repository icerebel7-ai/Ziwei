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
    const plan={sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),ref:'zctxvxmrscfmghtwbcpv',
      preview:'https://wf27-abc.vercel.app',deployment:'dpl_test',project:'prj_test',team:'team_test',
      ids:Array.from({length:5},()=>crypto.randomUUID()),migration:'20261231050000',
      edge:Object.fromEntries(['affiliate','affiliate-commands','affiliate-pilot-events','affiliate-pilot-events-v2','affiliate-rehearsal','affiliate-receipts','affiliate-receipts-v2'].map(x=>[x,1]))}
    function check(diff) {
      writeFileSync(file,JSON.stringify({...plan,...diff}))
      return run('plan',file).status
    }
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
    await page.addInitScript(()=>{window.wf27Anon='fixture';window.wf27Ids=['a','b','c','d','e']})
    await page.route('**/*',route=>{
      const u=new URL(route.request().url())
      if(u.origin!=='http://127.0.0.1'){failures.push(u.origin);return route.abort()}
      const file=u.pathname.slice(1)||'index.html'
      return route.fulfill({body:files[file],contentType:file.endsWith('js')?'application/javascript':file.endsWith('css')?'text/css':'text/html'})
    })
    await page.goto('http://127.0.0.1/')
    await page.waitForTimeout(500)
    assert.deepEqual(failures,[])
    assert.equal(await page.locator('option').count(),5)
  }finally{await browser.close()}
})
