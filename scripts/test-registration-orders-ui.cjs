// ORDER_UI=1 with the same isolated dependencies as the policy browser checks.
const assert = require('node:assert/strict')
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const {resolve}=require('node:path')
const base=resolve('nextjs')
const web=require('node:module').createRequire(resolve(base,'package.json'))

module.exports=async (bill,id,legacy,mixed,paused,empty,afterPaid,lastId,overview)=>{
  const mocks={
    'next/navigation':'const router={}; export const useRouter=()=>router',
    'next/link':'export default "a"',
    '@/contexts/AuthContext':'export const useAuth=()=>({user:{id:window.actor},isAdmin:window.admin})',
    '@/contexts/LanguageContext':`import {t} from './i18n'
      export const useLanguage=()=>({language:window.lang,t:key=>key.startsWith('affiliate.') ? t(window.lang,key) : key})`,
    '@/hooks/useAffiliateAccess':'export const useAffiliateAccess=()=>({enabled:true})',
    './client':`export const supabase={auth:{onAuthStateChange:cb=>cb(null,{user:{id:window.actor},access_token:'synthetic'})}}
    export async function invokeFunction(_,body){
      if(body.action==='partner_statement')return window.offline?{error:{message:'offline'}}:window.statement(window.actor,body.action)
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
      build.onLoad({filter:/.*/,namespace:'synthetic'},({path})=>({contents:mocks[path],resolveDir:base}))
    }}]})
  const from=resolve(base,'app/globals.css')
  const {css}=await web('postcss')([web('@tailwindcss/postcss')({base})]).process(require('node:fs').readFileSync(from,'utf8'),{from})
  const browser=await chromium.launch({channel:'chrome'})
  try {
    for(const width of [320,390,820,1360]) for(const lang of ['zh','en']) {
      const page=await browser.newPage({timezoneId:"UTC",viewport:{width,height:844}})
      page.setDefaultTimeout(4000)
      page.on('pageerror',e=>console.error(e.message))
      await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
      await page.exposeFunction('statement',async (actor,action)=>({data:await (await overview(actor,action)).json()}))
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
        const stats=page.getByRole('region',{name:lang==='zh'?'推广转化':'Referral performance'})
        assert.equal(await stats.count(),1)
        assert.match(await stats.innerText(),lang==='zh'?/点击 3 · 访客 2 · 注册 2/:/Clicks 3 · Visitors 2 · Registrations 2/)
        assert.match(await stats.innerText(),/USD 380\.00/)
        assert.match(await stats.innerText(),/USD 152\.00/)
        assert.equal(await rows.count(),4)
        assert.equal(await rows.filter({hasText:lang==='zh'?'复购':'Repeat purchase'}).count(),3)
        assert.equal(await rows.filter({hasText:lang==='zh'?'首购':'First purchase'}).count(),1)
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      }
      await page.evaluate(data=>window.bill=data,afterPaid)
      await page.getByRole('button',{name:lang==='zh'?'刷新':'Refresh'}).click()
      await page.getByText(/SIMULATED-A22/).waitFor()
      assert.match(await page.getByRole('region',{name:lang==='zh'?'推广转化':'Referral performance'}).innerText(),/USD 285\.00/)
      const button=page.getByRole('button',{name:lang==='zh'?'下载脱敏账单':'Download masked statement'})
      await page.evaluate(()=>window.offline=true)
      await button.click()
      await page.getByRole('alert').waitFor()
      await page.evaluate(()=>window.offline=false)
      const [download]=await Promise.all([page.waitForEvent('download'),button.click()])
      const statement=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'))
      assert.equal(statement.balances[0].closing_minor,'-3800')
      assert.equal(statement.history,undefined)
      assert.equal(await page.getByRole('alert').count(),0)
      const paidRow=page.locator('tbody tr').filter({hasText:lastId})
      assert.match(await paidRow.locator('td').nth(4).innerText(),/38[.]00/)
      assert.match(await paidRow.locator('td').nth(5).innerText(),/23:59:59/)
      const switchActor=values=>page.evaluate(data=>{Object.assign(window,data);window.render()},values)
      const link=page.getByRole('textbox')
      assert.equal(await link.inputValue(),'http://127.0.0.1/?partner='+'W'.repeat(64))
      await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
      await page.getByRole('button',{name:lang==='zh'?'复制链接':'Copy link'}).click()
      await page.getByText(/无法自动复制|Automatic copy is unavailable/).waitFor()
      assert.equal(await link.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),await link.inputValue())
      await switchActor({actor:legacy,bill:mixed,admin:true})
      const receipt=page.getByText(/SIMULATED-A24/)
      await receipt.waitFor()
      const adminLink=page.getByRole('link',{name:lang==='zh'?'切换到管理后台':'Admin workspace'})
      await adminLink.waitFor()
      assert.equal((await page.locator('body').innerText()).includes('W'.repeat(64)),false)
      assert.equal(await page.getByText(/无法自动复制|Automatic copy is unavailable/).count(),0)
      const oldRow=page.locator('tbody tr').filter({hasText:lang==='zh'?'首购':'First purchase'})
      assert.ok((await oldRow.innerText()).includes(lang==='zh'?'历史规则':'Legacy terms'))
      await switchActor({actor:id,bill,admin:false})
      await page.getByText(bill.commissions[0].payment_id,{exact:false}).first().waitFor()
      assert.equal(await receipt.count(),0)
      assert.equal(await adminLink.count(),0)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      const refresh=async bill=>{
        await page.evaluate(data=>window.bill=data,bill)
        await page.getByRole('button',{name:lang==='zh'?'刷新':'Refresh'}).click()
      }
      await refresh(paused)
      await page.getByText(/SIMULATED-A22/).waitFor()
      assert.equal(await link.count(),0)
      assert.equal(await page.getByRole('button',{name:/复制|Copy/}).count(),0)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      assert.equal(await page.locator('dd').filter({hasText:'-USD 38.00'}).count(),2)
      const last=page.locator('tbody tr').filter({hasText:'2025-03-01 23:59:59 UTC'})
      assert.equal(await last.count(),1)
      assert.equal(await last.locator('td').nth(4).innerText(),'-USD 38.00')
      await page.locator('summary').filter({hasText:lang==='zh'?'常见问题':'FAQ'}).click()
      await page.getByText(/不代表到账|does not mean payment/).first().waitFor()
      await refresh(empty)
      await page.getByText(lang==='zh'?'暂无记录':'No records yet').first().waitFor()
      assert.equal(await page.locator('tbody tr').count(),0)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await page.close()
    }
    console.log('A19 partner page zh/en 320/390/820/1360 retry and refresh passed')
  } finally {await browser.close()}
}
