// ORDER_UI=1 with the same isolated dependencies as the policy browser checks.
const assert = require('node:assert/strict')
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const {resolve}=require('node:path')
const base=resolve('nextjs')
const web=require('node:module').createRequire(resolve(base,'package.json'))

module.exports=async (bill,id,legacy,mixed,afterPaid,lastId)=>{
  const mocks={
    'next/navigation':'const router={}; export const useRouter=()=>router',
    'next/link':'export default "a"',
    '@/contexts/AuthContext':'export const useAuth=()=>({user:{id:window.actor},isAdmin:window.admin})',
    '@/contexts/LanguageContext':'export const useLanguage=()=>({language:window.lang,t:key=>key})',
    '@/hooks/useAffiliateAccess':'export const useAffiliateAccess=()=>({enabled:true})',
    '@/api/affiliate-operations':'export const affiliateOperations={restoreAccess(){}}',
    './client':`export async function invokeFunction(_,body){
      if(body.action==='me')return {data:{partner:{id:window.actor,status:'active',code:'WINDOW'}}}
      if(!window.ready)return {error:{message:'offline'}}
      return {data:window.bill}
    }`
  }
  const bundle=await build({absWorkingDir:base,stdin:{contents:`
    import {createRoot} from 'react-dom/client'
    import Page from './app/partner/page'
    const root=createRoot(document.body)
    window.render=()=>root.render(<Page />)
    window.render()`,resolveDir:base,loader:'tsx'},
    bundle:true,write:false,jsx:'automatic',define:{'process.env.NEXT_PUBLIC_AFFILIATE_ENABLED':'"true"',
      'process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY':'"false"'},
    plugins:[{name:'synthetic',setup(build){
      build.onResolve({filter:/.*/},({path})=>mocks[path]?{path,namespace:'synthetic'}:undefined)
      build.onLoad({filter:/.*/,namespace:'synthetic'},({path})=>({contents:mocks[path]}))
    }}]})
  const from=resolve(base,'app/globals.css')
  const {css}=await web('postcss')([web('@tailwindcss/postcss')({base})]).process(require('node:fs').readFileSync(from,'utf8'),{from})
  const browser=await chromium.launch({channel:'chrome'})
  try {
    for(const lang of ['zh','en']) {
      const page=await browser.newPage({timezoneId:"UTC",viewport:{width:390,height:844}})
      page.setDefaultTimeout(4000)
      page.on('pageerror',e=>console.error(e.message))
      await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
      await page.goto('http://127.0.0.1/partner')
      await page.evaluate(data=>Object.assign(window,data),{actor:id,bill,lang})
      await page.addStyleTag({content:css})
      await page.addScriptTag({content:bundle.outputFiles[0].text})
      await page.getByRole('alert').waitFor()
      await page.evaluate(()=>window.ready=true)
      for(const name of lang==='zh'?['重试','刷新']:['Retry','Refresh']){
        await page.getByRole('button',{name}).click()
        const rows=page.locator('tbody tr')
        await rows.first().waitFor()
        assert.equal(await rows.count(),4)
        assert.equal(await rows.filter({hasText:lang==='zh'?'复购':'Repeat purchase'}).count(),3)
        assert.equal(await rows.filter({hasText:lang==='zh'?'首购':'First purchase'}).count(),1)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390))
      }
      await page.evaluate(data=>window.bill=data,afterPaid)
      await page.getByRole('button',{name:lang==='zh'?'刷新':'Refresh'}).click()
      await page.getByText(/SIMULATED-A22/).waitFor()
      const last=page.locator('tbody tr').filter({hasText:lastId})
      assert.match(await last.locator('td').nth(4).innerText(),/38[.]00/)
      assert.match(await last.locator('td').nth(5).innerText(),/23:59:59/)
      const switchActor=values=>page.evaluate(data=>{Object.assign(window,data);window.render()},values)
      await switchActor({actor:legacy,bill:mixed,admin:true})
      const receipt=page.getByText(/SIMULATED-A24/)
      await receipt.waitFor()
      const adminLink=page.getByRole('link',{name:lang==='zh'?'切换到管理后台':'Admin workspace'})
      await adminLink.waitFor()
      const oldRow=page.locator('tbody tr').filter({hasText:lang==='zh'?'首购':'First purchase'})
      assert.ok((await oldRow.innerText()).includes(lang==='zh'?'历史规则':'Legacy terms'))
      await switchActor({actor:id,bill,admin:false})
      await page.getByText(bill.commissions[0].payment_id,{exact:false}).first().waitFor()
      assert.equal(await receipt.count(),0)
      assert.equal(await adminLink.count(),0)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=390))
      await page.close()
    }
    console.log('A19 partner page zh/en 390px retry and refresh passed')
  } finally {await browser.close()}
}
