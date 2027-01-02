const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {build}=require('esbuild')

module.exports=async (base,user,query,login)=>{
  const bundle=await build({stdin:{resolveDir:process.cwd(),contents:`
    import {prepareAffiliateSignup} from './nextjs/lib/affiliate-referral'
    import {t} from './nextjs/i18n'
    export {bindStoredAffiliate} from './nextjs/lib/affiliate-referral'
    export const prepare=()=>prepareAffiliateSignup(undefined,key=>t('zh',key))`},bundle:true,write:false,globalName:'referral',
    define:{'process.env':JSON.stringify({NEXT_PUBLIC_AFFILIATE_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:base,NEXT_PUBLIC_SUPABASE_ANON_KEY:'anon'})}})
  const browser=await chromium.launch({channel:'chrome'})
  const visitors=new Set(), sessions=new Set()
  const state=()=>query(`select t.code_snapshot,u.created_at::text registered from auth.users u
    join affiliate_attributions t on t.user_id=u.id where u.id=$1`,[user])
  const before=await state()
  assert.equal(before.code_snapshot,'TEST')
  try {
    for (const width of [390,1360]) {
      const context=await browser.newContext({viewport:{width,height:800}})
      const page=await context.newPage()
      page.on('dialog',d=>d.accept())
      await page.route('**/*',route=>{
        const url=new URL(route.request().url())
        if (url.origin!==base) return route.abort()
        if (url.pathname==='/') return route.fulfill({contentType:'text/html',body:'<main></main>'})
        return route.continue({url:base+(url.pathname.endsWith('commands')?'/commands':'/affiliate')})
      })
      await page.goto(base+'/?partner=LEGACY')
      await page.addScriptTag({content:bundle.outputFiles[0].text})
      assert.ok(await page.evaluate(()=>referral.prepare()))
      visitors.add(await page.evaluate(()=>localStorage.getItem('whatsfate_affiliate_visitor')))
      await page.reload()
      await page.addScriptTag({content:bundle.outputFiles[0].text})
      const reply=page.waitForResponse(r=>r.request().postDataJSON()?.action==='bind_signup',{timeout:6000})
      const token=login(user)
      sessions.add(token)
      await page.evaluate(token=>referral.bindStoredAffiliate(token),token)
      assert.equal((await (await reply).json()).data.reason,'already_bound')
      assert.deepEqual(await state(),before)
      await context.close()
    }
    assert.equal(sessions.size,2)
    assert.equal(visitors.size,2)
    assert.ok(!visitors.has(null))
    console.log('A18 two isolated visitor IDs, reload, rebind rejected twice',before)
  } finally { await browser.close() }
}
