// NODE_PATH with esbuild and playwright-core, local Chrome, nextjs dependencies installed.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {build}=require('esbuild')
const {createRequire}=require('node:module')
const {resolve}=require('node:path')
const {readFileSync}=require('node:fs')
const base=resolve('nextjs')
const web=createRequire(resolve(base,'package.json'))

async function run(){
  const mocks={
    '@/contexts/AuthContext':"export const useAuth=()=>({user:{id:'synthetic'},refreshProfile(){}})",
    '@/contexts/LanguageContext':`import {t} from './i18n'
      export const useLanguage=()=>({language:window.lang,t:key=>window.overrides?.[key] ??
        (key.startsWith('affiliate.') ? t(window.lang,key) : key)})`,
    'next/navigation':'export const useRouter=()=>({})',
    '@/hooks/usePaymentReconciliation':"export const usePaymentReconciliation=()=>({state:'idle',paymentId:null})",
    '@/lib/analytics/events':'export function recordAnalyticsEvent(){}',
    '@/lib/supabase/client':`export const createClient=()=>({
      async rpc(name,args){
        if(name==='my_refund_orders')return {data:[
          {payment_id:'sale',credits:10,ordered_at:'2026-01-01',eligible:!sessionStorage.pending,refund_status:sessionStorage.pending},
          {payment_id:'expired',credits:15,ordered_at:'2025-01-01',eligible:false}
        ]}
        if(name!=='request_order_refund'||args.p_payment_id!=='sale'||!window.retry)return {error:true}
        sessionStorage.pending='pending'
        return {data:'pending'}
      },
      from:()=>({
        select(){return this},eq(){return this},order(){return this},
        range(){return {data:[
          {id:'1',created_at:'2026-01-01',delta:-10,balance_after:4,metadata:{allocations:[{lot_id:'lot-1',credits:10}]}},
          {id:'2',created_at:'2025-01-01',delta:-10,balance_after:14,metadata:{}}
        ]}}
      }),functions:{invoke:async(_,req)=>{
      window.sent=req.body
      return {error:{context:Response.json({error:{code:'TERMS_CHANGED',message:'stale'}},{status:409})}}
    }}})`
  }
  const bundle=await build({absWorkingDir:base,stdin:{contents:`
    import {createRoot} from 'react-dom/client'
    import Page from './components/RechargePage'
    const root=createRoot(document.body)
    window.render=()=>root.render(<Page />)
    window.render()`,resolveDir:base,loader:'tsx'},
    bundle:true,write:false,jsx:'automatic',plugins:[{name:'synthetic',setup(build){
      build.onResolve({filter:/^@\/api$/},()=>({path:'api',namespace:'synthetic'}))
      build.onResolve({filter:/.*/},({path})=>mocks[path]?{path,namespace:'synthetic'}:undefined)
      build.onLoad({filter:/.*/,namespace:'synthetic'},({path})=>path==='api'
        ?{contents:"export * as paymentApi from './api/payment'",resolveDir:base}:{contents:mocks[path],resolveDir:base})
    }}]})
  const from=resolve(base,'app/globals.css')
  const {css}=await web('postcss')([web('@tailwindcss/postcss')({base})]).process(readFileSync(from,'utf8'),{from})
  const browser=await chromium.launch({channel:'chrome'})
  try {
    for(const [lang,width] of [['zh',390],['en',1360]]){
      const page=await browser.newPage({viewport:{width,height:850}})
      page.setDefaultTimeout(3500)
      page.on('pageerror',e=>console.error(e.message))
      await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}))
      await page.goto('http://localhost/')
      async function mount(){
        await page.evaluate(l=>window.lang=l,lang)
        await page.addStyleTag({content:css})
        await page.addScriptTag({content:bundle.outputFiles[0].text})
        await page.getByText('recharge.checkout').first().waitFor()
      }
      await mount()
      await page.getByText(lang==='zh'?'积分消费记录':'Credit usage').click()
      await page.getByText(/lot-1/).waitFor()
      await page.getByText(lang==='zh'?/待核/:/Pending review/).waitFor()
      const refunds=page.getByText(lang==='zh'?'订单与退款':'Orders and refunds',{exact:true})
      await refunds.click()
      const apply=page.getByRole('button',{name:lang==='zh'?'申请整单退款':'Request full refund'})
      await apply.waitFor()
      assert.equal(await page.locator('a[href^="mailto:whatsfate@yeah.net"]').filter({hasText:/申诉|Appeal/}).count(),2)
      await apply.click()
      await page.getByRole('alert').filter({hasText:/退款|refund/}).waitFor()
      await page.evaluate(()=>window.retry=true)
      await apply.click()
      const pending=page.getByText(/冻结 10|10 credits frozen/)
      await pending.waitFor()
      await page.evaluate(()=>{
        window.overrides={'affiliate.ordersAndRefunds':'Test catalog'}
        window.lang=window.lang==='zh'?'en':'zh'
        window.render()
      })
      await page.getByText('Test catalog',{exact:true}).waitFor()
      await page.getByText(lang==='zh'?'Credit usage':'积分消费记录').waitFor()
      await page.getByText(lang==='zh'?/10 credits frozen/:/冻结 10/).waitFor()
      await page.evaluate(l=>{window.lang=l; window.overrides={}; window.render()},lang)
      await refunds.waitFor()
      await pending.waitFor()
      const checks=page.getByRole('checkbox')
      const pay=page.getByRole('button',{name:'recharge.checkout'})
      assert.equal(await checks.count(),4)
      assert.equal(await pay.first().isEnabled(),false)
      await checks.first().check()
      assert.ok(await pay.first().isEnabled())
      await checks.nth(1).check()
      if (!await refunds.evaluate(el=>el.parentElement.open)) await refunds.click()
      await pending.waitFor()
      assert.equal(await apply.count(),0)
      assert.ok(!await checks.first().isChecked() && await pay.first().isDisabled())
      await pay.nth(1).click()
      await page.getByRole('alert').filter({hasText:lang==='zh'?'刷新':'refresh'}).waitFor()
      assert.equal(await page.evaluate(()=>window.sent.consent.version),'2026-09-01/2026-05-27/standard/USD/9.99/30')
      assert.ok(await pay.nth(1).isDisabled())
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await checks.first().check()
      await page.reload()
      await mount()
      await refunds.click()
      await pending.waitFor()
      assert.equal(await apply.count(),0)
      assert.ok(!await checks.first().isChecked() && await pay.first().isDisabled())
      console.log('A14 recharge passed',lang,width)
    }
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
