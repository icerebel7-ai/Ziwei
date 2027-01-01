const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const { build } = require('esbuild')
const { resolve } = require('node:path')

module.exports = async (command,actor) => {
  const base = resolve('nextjs')
  const bundle = await build({
    absWorkingDir: base, bundle: true, write: false, jsx: 'automatic',
    stdin: { resolveDir: base, loader: 'tsx', contents: `
      import {createRoot} from 'react-dom/client'
      import Panel from './components/admin/AffiliateRehearsal'
      createRoot(document.body).render(<Panel userId="${actor}"/>)` },
    plugins: [{name:'local',setup(b){
      b.onResolve({filter:/^@\/(api\/affiliate-operations|contexts\/LanguageContext)$/},()=>({path:'local',namespace:'local'}))
      b.onLoad({filter:/.*/,namespace:'local'},()=>({resolveDir:base,contents:`
        import {zh} from './i18n/zh'
        import {en} from './i18n/en'
        export const useLanguage=()=>({t:key=>(location.pathname==='/zh'?zh:en).rehearsal[key.split('.')[1]]})
        export const requestAffiliateRehearsal=(_,body)=>window.rpc(body)`}))
    }}]
  })
  const web = require('node:module').createRequire(resolve(base,'package.json'))
  const from = resolve(base,'app/globals.css')
  const {css} = await web('postcss')([web('@tailwindcss/postcss')({base})]).process(require('node:fs').readFileSync(from,'utf8'),{from})
  const browser = await chromium.launch({channel:'chrome'})
  try {
    for (const zh of [true,false]) {
      const page=await browser.newPage({viewport:{width:zh?390:1360,height:900}})
      page.setDefaultTimeout(3500)
      let allowed=false
      await page.exposeFunction('rpc',async ({action,payload,requestId})=>{
        try { return {data:await command(action,payload,allowed?actor:require('node:crypto').randomUUID(),requestId)} }
        catch(e){ return {error:{status:e.code==='42501'?403:409}} }
      })
      await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}))
      const mount=async()=>{
        await page.goto('http://127.0.0.1/'+(zh?'zh':'en'))
        await page.addStyleTag({content:css})
        await page.addScriptTag({content:bundle.outputFiles[0].text})
      }
      await mount()
      await page.getByText(/未获|no rehearsal access/).waitFor()
      allowed=true
      await mount()
      await page.locator('input[name=fee]').fill('12000')
      const create=page.getByRole('button',{name:/创建|Create/})
      await create.click()
      await page.getByRole('status').waitFor()
      await page.locator('input[name=fee]').fill('500')
      await create.click()
      const card=page.locator('article').first()
      await card.getByText('USD 100.00 / USD 95.00 / USD 38.00',{exact:true}).waitFor()
      for(const name of [/模拟到期|Simulate maturity/,/^制单$|Draft batch/,/复核通过|Approve batch/,/模拟付款结果未知|Simulate unknown/,/处理中|Processing/])
        await card.getByRole('button',{name}).click()
      await card.locator('button:enabled').first().waitFor()
      const reference=await card.locator('dd').last().innerText()
      await mount()
      await card.getByText(reference,{exact:true}).waitFor()
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await page.close()
    }
    console.log('Rehearsal UI zh/en passed')
  } finally { await browser.close() }
}
