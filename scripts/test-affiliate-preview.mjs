import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {test} from 'node:test'
import {buildPreview,manifest} from './affiliate-static.mjs'
import {verify} from './affiliate-preview.mjs'
import target from './affiliate-target.cjs'

test('offline file Preview verification with native Fetch responses',async t=>{
  const files=await buildPreview()
  const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()
  const p={ref:target.ref,sha,source:'files',preview:'https://wf27.vercel.app',
    deployment:'dpl_fixture',project:'prj_fixture',team:'team_fixture',edge:{affiliate:1}}
  const root=p.preview+'/'
  const location='https://vercel.com/sso-api?nonce=fixture&url='+encodeURIComponent(root)
  const d={id:p.deployment,url:'wf27.vercel.app',projectId:p.project,team:{id:p.team},
    ownerId:p.team,target:null,readyState:'READY',
    meta:{githubCommitSha:sha,wf27ManifestSha256:manifest(files).digest}}
  const project={id:p.project,accountId:p.team,ssoProtection:{deploymentType:'preview'}}
  const csp=JSON.parse(files['vercel.json']).headers[0].headers[0].value
  const names=Object.keys(files)
  const secrets={vercel:'fixture',management:'fixture'}

  async function check({status=302,redirect=location,changedFile=false,memberStatus=200,memberSha=sha}={}){
    const pages=[]
    let guard
    let opened=0
    let denied=false
    let management=false
    const context={
      pages:()=>pages,
      routeWebSocket:async()=>{},
      route:async(_pattern,handler)=>{guard=handler},
      unroute:async()=>{guard=undefined},
      unrouteAll:async()=>{guard=undefined},
      async newPage(){
        opened++
        const page={
          on(){},
          close:async()=>{pages.splice(pages.indexOf(page),1)},
          url:()=>root,
          locator:()=>({getAttribute:async()=>memberSha}),
          async waitForFunction(){},
          async waitForURL(url){await request(url,'index.html',true,memberStatus)},
          async goto(url){
            if(url==='https://vercel.com/login')return request(url,null,true,200)
            await request(root,'index.html',true,200)
            await request(p.preview+'/app.css','app.css',false,200)
            await request(p.preview+'/app.js','app.js',false,200)
            return {status:()=>200,request:()=>({redirectedFrom:()=>null})}
          }
        }
        async function request(url,name,navigation,statusCode){
          let fulfilled=false
          await guard({
            request:()=>({url:()=>url,method:()=>'GET',isNavigationRequest:()=>navigation,frame:()=>({page:()=>page})}),
            fetch:async options=>{
              assert.deepEqual(options,{maxRedirects:0})
              return {status:()=>statusCode,headers:()=>({'content-security-policy':csp}),body:async()=>Buffer.from(files[name])}
            },
            fulfill:async()=>{fulfilled=true},
            abort:async()=>{}
          })
          assert.ok(fulfilled,'browser route denied')
        }
        pages.push(page)
        return page
      }
    }
    const original=globalThis.fetch
    globalThis.fetch=async (url,options)=>{
      if(url===p.preview){
        assert.equal(options.redirect,'manual')
        denied=true
        return new Response(null,{status,headers:{server:'Vercel',location:redirect}})
      }
      const api=new URL(url)
      if(api.origin==='https://api.supabase.com'){
        assert.equal(api.pathname,'/v1/projects/'+p.ref+'/functions')
        management=true
        return Response.json([{slug:'affiliate',status:'ACTIVE',verify_jwt:false,version:1}])
      }
      assert.equal(api.origin,'https://api.vercel.com')
      assert.equal(api.search,'?teamId='+p.team)
      if(api.pathname==='/v13/deployments/'+p.deployment)return Response.json(d)
      if(api.pathname==='/v9/projects/'+p.project)return Response.json(project)
      if(api.pathname==='/v6/deployments/'+p.deployment+'/files'){
        return Response.json(names.map((name,i)=>({name,type:'file',uid:String(i)})))
      }
      const index=names.findIndex((_name,i)=>api.pathname==='/v8/deployments/'+p.deployment+'/files/'+i)
      assert.ok(index>=0,'unexpected Fetch endpoint '+url)
      const name=names[index]
      return new Response(changedFile&&name==='app.js'?'changed':files[name])
    }
    try {
      const page=await verify(p,secrets,context)
      assert.deepEqual(pages,[page])
      assert.equal(opened,2)
      assert.ok(denied&&management)
    } finally {
      globalThis.fetch=original
    }
  }

  await t.test('401 still requires member login and matching files',()=>check({status:401}))
  await t.test('official 302 permits a member with the matching SHA',()=>check())
  await t.test('unofficial 302 and wrong return URL are rejected',async()=>{
    await assert.rejects(check({redirect:location.replace('vercel.com','vercel.com.invalid')}),{code:'ERR_ASSERTION'})
    await assert.rejects(check({redirect:location.replace('wf27.vercel.app','other.vercel.app')}),{code:'ERR_ASSERTION'})
  })
  await t.test('public 200 is rejected',()=>assert.rejects(check({status:200}),{code:'ERR_ASSERTION'}))
  await t.test('401 with no member response is rejected',()=>assert.rejects(check({status:401,memberStatus:401}),/browser route denied/))
  await t.test('incorrect member SHA or uploaded bytes are rejected',async()=>{
    await assert.rejects(check({memberSha:'wrong'}),{code:'ERR_ASSERTION'})
    await assert.rejects(check({changedFile:true}),{code:'ERR_ASSERTION'})
  })
})
