// A24: rerender the same expanded batch, including during a deferred download.
const assert = require('node:assert/strict')
const { build } = require('esbuild')
const { chromium } = require('playwright-core')
const base = require('node:path').resolve('nextjs')

async function run() {
  const mocks = {
    '@/contexts/AuthContext': 'export const useAuth=()=>({user:{id:window.actor}})',
    '@/contexts/LanguageContext': `import {t} from './i18n'
      export const useLanguage=()=>({t:key=>t(window.lang,key)})`,
    '@/api/affiliate-operations': `export const affiliateOperations={
      batchDetail:async()=>({data:{batch:{amount_minor:'100',currency:'USD'},composition_complete:true,items:[]}}),
      listReceipts:async()=>({data:{receipts:[{id:'private-test',created_at:'2025-01-01',mime:'application/pdf',size:5}]}}),
      uploadReceipt:async()=>({category:'applied',code:'RECEIPT_SAVED',refreshFailed:true}),
      downloadReceipt:()=>new Promise(resolve=>{window.finish=resolve})
    }`,
  }
  const bundle = await build({absWorkingDir:base, bundle:true, write:false, jsx:'automatic',
    stdin:{resolveDir:base,loader:'tsx',contents:`
      import {createRoot} from 'react-dom/client'
      import Details from './components/partner/AffiliateBatchDetails'
      const root=createRoot(document.body)
      window.render=(lang,actor)=>{
        window.lang=lang
        window.actor=actor
        root.render(<Details batch={{id:'batch'}} admin />)
      }`},
    plugins:[{name:'local',setup(b){
      b.onResolve({filter:/.*/},({path})=>mocks[path]?{path,namespace:'mock'}:undefined)
      b.onLoad({filter:/.*/,namespace:'mock'},({path})=>({resolveDir:base,contents:mocks[path]}))
    }}]})
  const browser=await chromium.launch({channel:'chrome'})
  try {
    const page=await browser.newPage()
    page.setDefaultTimeout(3500)
    await page.addScriptTag({content:bundle.outputFiles[0].text})
    for(const start of ['zh','en']){
      const other=start==='zh'?'en':'zh'
      const render=(lang,actor=start)=>page.evaluate(args=>window.render(...args),[lang,actor])
      const button=name=>page.getByRole('button',{name,exact:true})
      const open=lang=>button(lang==='zh'?'查看明细':'View details')
      const download=lang=>button(lang==='zh'?'下载回执':'Download receipt')
      const finish=category=>page.evaluate(category=>{
        window.finish({category,code:category==='unknown'?'NETWORK_ERROR':'FORBIDDEN'})
        delete window.finish
      },category)
      await render(start)
      await open(start).click()
      await download(start).click()
      await page.waitForFunction(()=>!!window.finish)
      await render(other,'second')
      await open(other).waitFor()
      assert.doesNotMatch(await page.locator('body').innerText(),/private-test|CSV/)
      await finish('forbidden')
      await open(other).click()
      await download(other).waitFor()
      assert.equal(await page.getByRole('alert').count(),0)
      await render(start)
      await open(start).click()
      await page.locator('input[type=file]').setInputFiles({name:'test.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-')})
      await button(start==='zh'?'上传模拟回执':'Upload test receipt').click()
      for(const lang of [start,other,start]){
        await render(lang)
        await page.getByRole('status').filter({hasText:lang==='zh'?/模拟回执已保存.*重新读取失败/:/Test receipt saved.*reloading failed/}).waitFor()
      }
      for(const category of ['unknown','forbidden']){
        await download(start).click()
        await page.waitForFunction(()=>!!window.finish)
        await render(other)
        await download(other).waitFor()
        await finish(category)
        for(const lang of [other,start,other,start]){
          await render(lang)
          const zh=lang==='zh'
          if(category==='unknown'){
            await page.getByRole('status').filter({hasText:zh?/没有收到响应/:/No response arrived/}).waitFor()
          }else{
            await page.getByRole('alert').filter({hasText:zh?/当前账号没有权限/:/no longer has permission/}).waitFor()
            assert.doesNotMatch(await page.locator('body').innerText(),/private-test|CSV|Download receipt|下载回执/)
          }
        }
      }
      await render(other,'replacement')
      await open(other).waitFor()
      assert.equal(await page.locator('button').count(),1)
      assert.equal(await page.locator('[role=alert],[role=status],input').count(),0)
    }
    console.log('A24 pending and settled network/forbidden translations, revocation and account switch passed')
  } finally {await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1})
