const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { build } = require('esbuild')
const { resolve } = require('node:path')

module.exports = async (support, fixture) => {
  const base = resolve('nextjs')
  const bundle = await build({
    absWorkingDir: base, bundle: true, write: false, jsx: 'automatic',
    stdin: { resolveDir: base, loader: 'tsx', contents: `
      import {createRoot} from 'react-dom/client'
      import SupportRefund from './components/admin/SupportRefund'
      createRoot(document.body).render(<SupportRefund />)` },
    plugins: [{name:'local',setup(b){
      b.onResolve({filter:/^@\/contexts\/LanguageContext$/},()=>({path:'language',namespace:'language'}))
      b.onLoad({filter:/.*/,namespace:'language'},()=>({resolveDir:base,contents:`
        import {t} from './i18n'
        export const useLanguage=()=>({t:key=>t(location.pathname.slice(1),key)})`}))
      b.onResolve({filter:/^\.\/client$/},()=>({path:'client',namespace:'local'}))
      b.onLoad({filter:/.*/,namespace:'local'},()=>({contents:'export const supabase={rpc:window.rpc}, queryTable=undefined, invokeFunction=undefined'}))
    }}]
  })
  const css = await require('./compile-ui-css.cjs')(base)
  const browser = await chromium.launch({channel:'chrome'})
  try {
    for (const zh of [true,false]) {
      const {id, login, finish, loss, reconcile} = await fixture()
      const page = await browser.newPage({viewport:{width:390,height:844}})
      page.setDefaultTimeout(4000)
      await page.exposeFunction('rpc', async (name,args)=>{
        if(name==='reconcile_order_loss') {
          try { return {data:await reconcile(args.p_id,args.p_total,args.p_net,args.p_policy,args.p_proof)} }
          catch(e){ return {error:{message:e.message}} }
        }
        assert.equal(name,'support_order_refund')
        try {return {data:await support(args.p_payment_id,args.p_action,args.p_evidence,args.p_email)}}
        catch(e){return {error:{message:e.message}}}
      })
      await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
      await page.goto('http://127.0.0.1/'+(zh?'zh':'en'))
      const mount=async()=>{
        await page.addStyleTag({content:css})
        await page.addScriptTag({content:bundle.outputFiles[0].text})
      }
      await mount()
      await page.getByRole('alert').waitFor()
      assert.equal(await page.getByRole('button',{name:/^[0-9a-f-]{36}$/}).count(),0)
      await login()
      await page.reload()
      await mount()
      await page.getByLabel(zh?'订单号':'Order ID').fill(id)
      await page.getByText(zh?'查询原单':'Find order').click()
      await page.getByText('pay_'+id,{exact:false}).waitFor()
      const email=page.getByLabel(zh?'发件邮箱':'Sender email')
      await email.fill('wrong@example.test')
      const proof=page.getByLabel(zh?'凭证编号':'Evidence reference')
      await proof.fill('ticket-42')
      const accept=page.getByText(zh?'受理邮件申请':'Accept email request')
      await accept.click()
      await page.getByRole('alert').waitFor()
      await email.fill('buyer@example.test')
      await accept.click()
      await page.getByText(zh?'处理中':'Pending',{exact:true}).waitFor()
      await page.reload()
      await mount()
      await page.getByRole('button',{name:id}).click()
      await page.getByText(/ticket-42/).waitFor()
      assert.ok(await page.evaluate(()=>document.body.scrollWidth<=390))
      await proof.fill('review-1')
      await page.getByText(zh?'驳回并解冻':'Reject and release').click()
      await page.getByText(zh?'已驳回':'Rejected',{exact:true}).waitFor()
      await loss()
      await page.getByText(zh?'查询原单':'Find order').click()
      await page.getByLabel(zh?'累计损失':'Cumulative loss').fill('5000')
      const remaining=page.getByLabel(zh?'剩余净额':'Remaining net')
      await remaining.fill('4500')
      await page.getByRole('combobox').selectOption('proportional')
      await proof.fill('verified')
      const apply=page.getByText(zh?'复算损失':'Apply loss')
      await apply.click()
      await page.getByRole('alert').waitFor()
      await remaining.fill('4750')
      await apply.click()
      const status=page.getByText(zh?'部分退款':'Partial refund',{exact:true})
      await status.waitFor()
      await page.reload()
      await mount()
      await page.getByLabel(zh?'订单号':'Order ID').fill(id)
      await page.getByText(zh?'查询原单':'Find order').click()
      await status.waitFor()
      assert.ok(await page.evaluate(()=>document.body.scrollWidth<=390))
      await page.close()
      await finish()
    }
    console.log('390px support zh/en, mismatch, acceptance, reload and rejection passed')
  } finally { await browser.close() }
}
