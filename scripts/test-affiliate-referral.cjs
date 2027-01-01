// Browser attribution protocol tests; database eligibility is tested separately with real SQL.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('../nextjs/node_modules/typescript')
const DAY = 86400000
const TOKEN_A = '10000000-0000-4000-8000-000000000001'
const TOKEN_B = '10000000-0000-4000-8000-000000000002'
const INTENT = '20000000-0000-4000-8000-000000000001'
let count = 0
let now = 1800000000000
class TestDate extends Date { static now() { return now } }
function storage() {
  const data = new Map()
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: key => data.delete(key) }
}
function load(relative, globals = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', relative), 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } })
  const context = { exports: {}, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, Date: TestDate,
    require: name => {
      if (name === '@/i18n') return catalog
      if (name === './zh' || name === './en') return load('nextjs/i18n/' + name.slice(2) + '.ts')
      assert.equal(name, './affiliate-operations')
      return load('nextjs/lib/affiliate-operations.ts')
    },
    process: { env: { NEXT_PUBLIC_AFFILIATE_ENABLED: 'true', NEXT_PUBLIC_SUPABASE_URL: 'https://test.invalid', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anonymous-key' } }, ...globals }
  vm.runInNewContext(compiled.outputText, context, { filename: relative })
  return context.exports
}
const catalog = load('nextjs/i18n/index.ts')
const zh = key => catalog.t('zh', key)
const en = key => catalog.t('en', key)
function setup() {
  const calls = []
  const window = { confirm: () => true, location: { search: '', protocol: 'https:' }, localStorage: storage(), sessionStorage: storage() }
  let handler = body => body.action === 'validate_candidate'
    ? { token: body.code === 'LUNA88' ? TOKEN_A : body.code === 'SOLAR99' ? TOKEN_B : null,
      expires_at: new Date(now + 30 * DAY).toISOString() }
    : body.action === 'prepare_signup' ? { intent_token: INTENT, code: 'LUNA88', source: 'link' } : { bound: true, reason: 'bound' }
  const fetch = async (url, options) => {
    const body = JSON.parse(options.body)
    calls.push({ url, body, headers: options.headers })
    const data = await handler(body)
    const response = body.action === 'bind_signup' && data
      ? { requestId: body.requestId, category: 'applied', code: 'SIGNUP_BINDING_CHECKED', data }
      : data
    return { ok: true, json: async () => response }
  }
  const globals = { window, fetch, crypto }
  const api = load('nextjs/lib/affiliate-referral.ts', globals)
  return { api, window, calls, globals, setHandler: value => { handler = value } }
}
async function test(name, fn) { await fn(); console.log(`ok ${++count} - ${name}`) }
function deferred() { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }
function candidate(token) { return { token, expires_at: new Date(now + 30 * DAY).toISOString() } }
;(async () => {
  await test('SSR and disabled mode make no requests or browser access', async () => {
    const server = load('nextjs/lib/affiliate-referral.ts')
    assert.equal(await server.captureAffiliateFromUrl(), null)
    assert.equal(await server.prepareAffiliateSignup('LUNA88', zh), null)
    const fixture = setup()
    const disabled = load('nextjs/lib/affiliate-referral.ts', { ...fixture.globals, process: { env: {} } })
    fixture.window.location.search = '?partner=LUNA88'
    assert.equal(await disabled.captureAffiliateFromUrl(), null)
    assert.equal(await disabled.prepareAffiliateSignup('LUNA88', zh), null)
    await disabled.bindStoredAffiliate('session-token')
    assert.equal(fixture.calls.length, 0)
  })
  await test('repeat visits share one anonymous browser id', async () => {
    const f = setup()
    f.window.location.search = '?partner=luna88'
    await f.api.captureAffiliateFromUrl()
    await load('nextjs/lib/affiliate-referral.ts', f.globals).captureAffiliateFromUrl()
    assert.match(f.calls[0].body.visitor_id, /^[a-f0-9-]{36}$/)
    assert.equal(f.calls[1].body.visitor_id, f.calls[0].body.visitor_id)
  })
  await test('server validated token persists across reload and expires after server deadline', async () => {
    const f = setup(); f.window.location.search = '?partner=luna88'
    const result = await f.api.captureAffiliateFromUrl()
    assert.equal(result.token, TOKEN_A)
    assert.equal(f.calls[0].body.code, 'LUNA88')
    assert.equal(Date.parse(result.expires_at), now + 30 * DAY)
    const reload = load('nextjs/lib/affiliate-referral.ts', f.globals)
    assert.equal(reload.getStoredAffiliate().token, TOKEN_A)
    now += 30 * DAY + 1
    assert.equal(reload.getStoredAffiliate(), null)
    now -= 30 * DAY + 1
  })
  await test('unknown or malformed codes preserve an earlier valid candidate', async () => {
    const f = setup(); f.window.location.search = '?partner=LUNA88'; await f.api.captureAffiliateFromUrl()
    f.window.location.search = '?partner=UNKNOWN'; await f.api.captureAffiliateFromUrl()
    f.window.location.search = '?partner=bad%3Bcode'; await f.api.captureAffiliateFromUrl()
    assert.equal(f.api.getStoredAffiliate().token, TOKEN_A)
    assert.equal(f.calls.length, 2)
  })
  await test('latest validated link replaces earlier link', async () => {
    const f = setup(); f.window.location.search = '?partner=LUNA88'; await f.api.captureAffiliateFromUrl()
    f.window.location.search = '?partner=SOLAR99'; await f.api.captureAffiliateFromUrl()
    assert.equal(f.api.getStoredAffiliate().token, TOKEN_B)
  })
  await test('slower earlier valid response cannot overwrite a later valid link', async () => {
    const f = setup(); const first = deferred(); const second = deferred()
    f.setHandler(body => body.code === 'LUNA88' ? first.promise : second.promise)
    f.window.location.search = '?partner=LUNA88'; const a = f.api.captureAffiliateFromUrl()
    f.window.location.search = '?partner=SOLAR99'; const b = f.api.captureAffiliateFromUrl()
    second.resolve(candidate(TOKEN_B)); await b
    first.resolve(candidate(TOKEN_A)); await a
    assert.equal(f.api.getStoredAffiliate().token, TOKEN_B)
  })
  await test('later invalid response does not suppress an earlier valid link', async () => {
    const f = setup(); const first = deferred()
    f.setHandler(body => body.code === 'LUNA88' ? first.promise : { token: null, expires_at: null })
    f.window.location.search = '?partner=LUNA88'; const a = f.api.captureAffiliateFromUrl()
    f.window.location.search = '?partner=UNKNOWN'; await f.api.captureAffiliateFromUrl()
    first.resolve(candidate(TOKEN_A)); await a
    assert.equal(f.api.getStoredAffiliate().token, TOKEN_A)
  })
  await test('A to B to A navigation retains the latest visit even while A is pending', async () => {
    const f = setup(); const requests = [deferred(), deferred(), deferred()]; let index = 0
    f.setHandler(() => requests[index++].promise)
    f.window.location.search = '?partner=LUNA88'; const a1 = f.api.captureAffiliateFromUrl()
    f.window.location.search = '?partner=SOLAR99'; const b = f.api.captureAffiliateFromUrl()
    f.window.location.search = '?partner=LUNA88'; const a2 = f.api.captureAffiliateFromUrl()
    requests[2].resolve(candidate(TOKEN_A)); await a2
    requests[1].resolve(candidate(TOKEN_B)); await b
    requests[0].resolve(candidate(TOKEN_A)); await a1
    assert.equal(index, 3)
    assert.equal(f.api.getStoredAffiliate().token, TOKEN_A)
  })
  await test('declining the fallback link leaves no email or OAuth binding on retry', async () => {
    const f = setup()
    f.window.location.search = '?partner=LUNA88'
    await f.api.prepareAffiliateSignup(undefined, zh)
    let prompt
    f.window.confirm = message => { prompt = message; return false }
    assert.equal(await f.api.prepareAffiliateSignup('UNKNOWN', en), null)
    assert.match(prompt, /link.*LUNA88/i)
    await f.api.bindStoredAffiliate('session')
    assert.ok(!f.calls.some(call => call.body.action === 'bind_signup'))
  })
  await test('registration sends both candidate token and manual code to trusted server selection', async () => {
    const f = setup(); f.window.location.search = '?partner=LUNA88'; await f.api.captureAffiliateFromUrl()
    f.window.location.search = '?mode=register'
    f.setHandler(() => ({ intent_token: INTENT, code: 'SOLAR99', source: 'manual' }))
    let prompt
    f.window.confirm = message => { prompt = message; return true }
    assert.equal(await f.api.prepareAffiliateSignup('solar99', zh), INTENT)
    assert.match(prompt, /手填推广码 SOLAR99/)
    const request = f.calls.find(item => item.body.action === 'prepare_signup')
    assert.equal(request.body.manual_code, 'SOLAR99')
    assert.equal(request.body.candidate_token, TOKEN_A)
    assert.equal(request.body.user_id, undefined)
    assert.ok(f.window.sessionStorage.getItem('whatsfate_affiliate_signup_intent'))
  })
  await test('OAuth reload consumes saved intent with session token and clears terminal state', async () => {
    const f = setup(); await f.api.prepareAffiliateSignup('LUNA88', zh)
    const callback = load('nextjs/lib/affiliate-referral.ts', f.globals)
    await callback.bindStoredAffiliate('user-session-token')
    const request = f.calls.find(item => item.body.action === 'bind_signup')
    assert.equal(request.headers.Authorization, 'Bearer user-session-token')
    assert.equal(request.body.payload.intent_token, INTENT)
    assert.equal(request.body.user_id, undefined)
    assert.equal(f.window.sessionStorage.getItem('whatsfate_affiliate_signup_intent'), null)
  })
  await test('old-user rejection clears intent without throwing or binding again', async () => {
    const f = setup(); await f.api.prepareAffiliateSignup('LUNA88', zh)
    f.setHandler(() => ({ bound: false, reason: 'existing_user' }))
    await f.api.bindStoredAffiliate('old-user-token')
    const requests = f.calls.length
    await f.api.bindStoredAffiliate('old-user-token')
    assert.equal(f.calls.length, requests)
  })
  await test('network failure preserves saved intent for non-blocking retry', async () => {
    const f = setup(); await f.api.prepareAffiliateSignup('LUNA88', zh)
    f.setHandler(() => { throw new Error('network unavailable') })
    await f.api.bindStoredAffiliate('user-session-token')
    assert.ok(f.window.sessionStorage.getItem('whatsfate_affiliate_signup_intent'))
    assert.equal(await f.api.prepareAffiliateSignup('LUNA88', zh), null)
  })
  await test('expired session intent is not sent', async () => {
    const f = setup(); await f.api.prepareAffiliateSignup('LUNA88', zh)
    now += 30 * 60 * 1000 + 1
    const before = f.calls.length
    await f.api.bindStoredAffiliate('user-session-token')
    assert.equal(f.calls.length, before)
    now -= 30 * 60 * 1000 + 1
  })
  await test('clearing state invalidates validation responses already in flight', async () => {
    const f = setup(); const validation = deferred(); f.setHandler(() => validation.promise)
    f.window.location.search = '?partner=LUNA88'; const pending = f.api.captureAffiliateFromUrl()
    f.api.clearAffiliateRegistration(); validation.resolve(candidate(TOKEN_A)); await pending
    assert.equal(f.api.getStoredAffiliate(), null)
  })
  await test('storage unavailable degrades safely and email still receives its registration intent', async () => {
    const f = setup()
    Object.defineProperty(f.window, 'localStorage', { get() { throw new Error('blocked') } })
    Object.defineProperty(f.window, 'sessionStorage', { get() { throw new Error('blocked') } })
    f.window.location.search = '?partner=LUNA88'
    assert.equal((await f.api.captureAffiliateFromUrl()).token, TOKEN_A)
    assert.equal(await f.api.prepareAffiliateSignup(undefined, zh), INTENT)
    await f.api.bindStoredAffiliate('user-session-token')
    f.api.clearAffiliateRegistration()
  })
  await test('cash attribution and invitation credit code persist and clear independently', async () => {
    const f = setup(); let cookie = ''
    const document = {}
    Object.defineProperty(document, 'cookie', { get: () => cookie, set: value => { cookie = value.includes('Max-Age=0') ? '' : value.split(';')[0] } })
    const referral = load('nextjs/lib/referral.ts', { document, window: f.window })
    f.window.location.search = '?partner=LUNA88&ref=abcd1234'
    referral.captureReferralFromUrl(); await f.api.captureAffiliateFromUrl()
    assert.equal(referral.getRefCookie(), 'abcd1234')
    f.api.clearAffiliateRegistration()
    assert.equal(referral.getRefCookie(), 'abcd1234')
    f.window.location.search = '?mode=register'; await f.api.captureAffiliateFromUrl()
    f.window.location.search = '?partner=LUNA88&ref=abcd1234'
    await f.api.captureAffiliateFromUrl(); referral.clearRefCookie()
    assert.equal(f.api.getStoredAffiliate().token, TOKEN_A)
  })
  await test('session bootstrap uses only the currently configured Supabase project', async () => {
    const f = setup()
    f.window.localStorage.setItem('sb-production-auth-token', JSON.stringify({ access_token: 'production-token', user: { id: 'production-user' } }))
    const cache = load('nextjs/lib/auth-session-cache.ts', f.globals)
    assert.equal(cache.readCachedSession(), null)
    f.window.localStorage.setItem('sb-test-auth-token', JSON.stringify({ access_token: 'staging-token', user: { id: 'staging-user' } }))
    assert.equal(cache.readCachedSession().user.id, 'staging-user')
    f.window.localStorage.setItem('sb-test-auth-token', JSON.stringify({ access_token: 'staging-token', user: { id: 'staging-user' }, expires_at: now / 1000 - 1 }))
    assert.equal(cache.readCachedSession(), null)
    assert.equal(load('nextjs/lib/auth-session-cache.ts').readCachedSession(), null)
  })
  await test('signup does not revalidate the same landing URL or extend an expired click', async () => {
    const f = setup(); f.window.location.search = '?partner=LUNA88'
    await f.api.captureAffiliateFromUrl()
    const firstDeadline = f.api.getStoredAffiliate().expires_at
    now += 30 * DAY - 1000
    await f.api.prepareAffiliateSignup(undefined, zh)
    assert.equal(f.calls.filter(call => call.body.action === 'validate_candidate').length, 1)
    assert.equal(f.api.getStoredAffiliate().expires_at, firstDeadline)
    now += 1001
    const before = f.calls.length
    assert.equal(await f.api.prepareAffiliateSignup(undefined, zh), null)
    assert.equal(f.calls.length, before)
    now -= 30 * DAY + 1
  })
  await test('actual route navigation or a fresh page visit may record a new valid click', async () => {
    const f = setup(); f.window.location.search = '?partner=LUNA88'
    await f.api.captureAffiliateFromUrl()
    f.window.location.search = '?mode=register'; await f.api.captureAffiliateFromUrl()
    f.window.location.search = '?partner=LUNA88'; await f.api.captureAffiliateFromUrl()
    assert.equal(f.calls.length, 2)
    const newVisit = load('nextjs/lib/affiliate-referral.ts', f.globals)
    await newVisit.captureAffiliateFromUrl()
    assert.equal(f.calls.length, 3)
  })
  await test('failed landing validation can retry on the same page before signup', async () => {
    const f = setup(); f.window.location.search = '?partner=LUNA88'
    f.setHandler(() => { throw new Error('temporary network failure') })
    assert.equal(await f.api.captureAffiliateFromUrl(), null)
    f.setHandler(body => body.action === 'validate_candidate' ? candidate(TOKEN_A) : { intent_token: INTENT, code: 'LUNA88', source: 'link' })
    assert.equal(await f.api.prepareAffiliateSignup(undefined, zh), INTENT)
    assert.equal(f.calls.filter(call => call.body.action === 'validate_candidate').length, 2)
    await f.api.prepareAffiliateSignup(undefined, zh)
    assert.equal(f.calls.filter(call => call.body.action === 'validate_candidate').length, 2)
  })
  console.log(`Passed ${count} affiliate attribution protocol checks`)
})().catch(error => { console.error(error); process.exitCode = 1 })
