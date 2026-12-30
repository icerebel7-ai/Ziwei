// Bundle the admin tab locally. Replace only the session, language and network adapters.
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const {createRequire}=require('node:module')
const {resolve}=require('node:path')
const {readFileSync}=require('node:fs')
const base=resolve('nextjs')
const web=createRequire(resolve(base,'package.json'))

module.exports=async function testUI({a,b,query}) {
  globalThis.localDb={
    auth:{getUser:async token=>({data:{user:{id:token}}})},
    async rpc(name,{p_actor_id,p_request_id,p_action,p_payload}) {
      const calls={
        affiliate_admin_settings_command:'select affiliate_admin_settings_command($1,$2,$3,$4) data',
        affiliate_finance:'select affiliate_finance($1,$2,$3) data',
        affiliate_identity:'select affiliate_identity($1,$2,$3) data',
      }
      try { return await query(calls[name],p_request_id
        ? [p_actor_id,p_request_id,p_action,p_payload] : [p_actor_id,p_action,p_payload]) }
      catch(error) { return {error} }
    }
  }
  await import('../server/supabase/functions/affiliate-commands/index.ts')
  const mocks={
    '@/contexts/AuthContext':'export const useAuth=()=>({user:{id:window.actor}})',
    '@/contexts/LanguageContext':'export const useLanguage=()=>({language:window.lang,t:key=>key})',
    './client':`export const supabase={auth:{onAuthStateChange:cb=>cb(null,{user:{id:window.actor},access_token:'synthetic'})}}
      export const invokeFunction=(_,body)=>window.request(body)`
  }
  const bundle=await build({absWorkingDir:base,stdin:{contents:`
    import {createRoot} from 'react-dom/client'
    import Tab from './components/admin/AffiliatesTab'
    createRoot(document.body).render(<Tab />)`,resolveDir:base,loader:'tsx'},
    bundle:true,write:false,jsx:'automatic',define:{'process.env.NEXT_PUBLIC_AFFILIATE_ENABLED':'"true"',
      'process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY':'"false"'},
    plugins:[{name:'synthetic',setup(build){
      build.onResolve({filter:/.*/},({path})=>mocks[path]?{path,namespace:'synthetic'}:undefined)
      build.onLoad({filter:/.*/,namespace:'synthetic'},({path})=>({contents:mocks[path]}))
    }}]})
  const from=resolve(base,'app/globals.css')
  const {css}=await web('postcss')([web('@tailwindcss/postcss')({base})]).process(readFileSync(from,'utf8'),{from})
  const browser=await chromium.launch({channel:'chrome'})
  try {
    for(const [lang,width,actor] of [['zh',390,a],['en',1360,b]]) {
      const page=await browser.newPage({viewport:{width,height:850}})
      page.setDefaultTimeout(3500)
      page.on('pageerror',e=>console.error(e.message))
      await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
      await page.exposeFunction('request',async body=>{
        const response=await handler(new Request('http://127.0.0.1/',{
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
      await page.close()
    }
  } finally { await browser.close() }
}
