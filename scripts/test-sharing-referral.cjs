const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const ts = require('../nextjs/node_modules/typescript');
let count = 0;
function test(name, fn) { fn(); count++; console.log(`ok ${count} - ${name}`); }
function load(relative, extras = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');
  const result = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  const context = { exports: {}, URLSearchParams, ...extras };
  vm.runInNewContext(result.outputText, context, { filename: relative });
  return context.exports;
}
let jar = ''; let lastWrite = '';
const document = {};
Object.defineProperty(document, 'cookie', {
  get: () => jar,
  set: value => { lastWrite = value; jar = value.includes('Max-Age=0') ? '' : value.split(';')[0]; },
});
const window = { location: { search: '', protocol: 'https:' } };
const api = load('nextjs/lib/referral.ts', { document, window });
test('safe local auth destinations retain query and fragment', () => {
  assert.equal(api.safeAuthRedirect('/divination?from=share#result'), '/divination?from=share#result');
});
test('external, scheme relative, backslash and control redirects rejected', () => {
  for (const value of ['https://evil.test', '//evil.test', '/\\evil.test', '/\nevil', 'javascript:alert(1)', null, '']) assert.equal(api.safeAuthRedirect(value), '/');
});
test('SSR helpers do not access browser globals', () => {
  const ssr = load('nextjs/lib/referral.ts');
  assert.equal(ssr.getRefCookie(), null); assert.equal(ssr.captureReferralFromUrl(), null); ssr.setRefCookie('12345678'); ssr.clearRefCookie();
});
test('valid referral capture writes seven day secure cookie', () => {
  window.location.search = '?ref=abcd1234'; assert.equal(api.captureReferralFromUrl(), 'abcd1234');
  assert.match(lastWrite, /Max-Age=604800/); assert.match(lastWrite, /SameSite=Lax;Secure/);
});
test('normal navigation preserves attribution', () => {
  window.location.search = '?mode=register'; assert.equal(api.captureReferralFromUrl(), 'abcd1234');
});
test('malformed candidate cannot overwrite current attribution', () => {
  window.location.search = '?ref=bad%3Bcode'; assert.equal(api.captureReferralFromUrl(), 'abcd1234');
});
test('unverified URL candidate preserves earlier attribution', () => {
  window.location.search = '?ref=efgh5678'; assert.equal(api.captureReferralFromUrl(), 'abcd1234');
});
test('validated flow can explicitly replace attribution', () => {
  api.setRefCookie('efgh5678'); assert.equal(api.getRefCookie(), 'efgh5678');
});
test('malformed percent cookie is handled without crashing', () => {
  jar = 'whatsfate_ref=%E0%A4%A'; assert.equal(api.getRefCookie(), null);
});
test('logout clearing removes candidate', () => {
  api.setRefCookie('abcd1234'); api.clearRefCookie(); assert.equal(api.getRefCookie(), null);
});
(async () => {
  let response; let calls = 0;
  const auth = load('nextjs/lib/auth-config.ts', { require: name => name === '@/lib/referral' ? api : { referralApi: { completeReferral: async () => { calls++; return response; } } } }).authConfig;
  window.location.search = ''; api.setRefCookie('abcd1234');
  response = { error: { message: 'Network failure' }, data: null };
  await assert.rejects(auth.onNewUser('new', { invited_by: null }), /Could not confirm invitation/);
  test('transport failure retains candidate for retry', () => assert.equal(api.getRefCookie(), 'abcd1234'));
  response = { error: null, data: { success: true } };
  await auth.onNewUser('new', { invited_by: null });
  test('successful bind clears candidate', () => assert.equal(api.getRefCookie(), null));
  for (const reason of ['already_invited', 'invalid_code', 'self_referral', 'not_new_user', 'already_participated', 'missing_code']) {
    api.setRefCookie('abcd1234'); response = { error: null, data: { success: false, reason } };
    await auth.onNewUser('new', { invited_by: null });
    test(`terminal ${reason} clears candidate`, () => assert.equal(api.getRefCookie(), null));
  }
  api.setRefCookie('abcd1234'); const before = calls;
  await auth.onNewUser('new', { invited_by: 'owner' });
  test('already bound profile avoids endpoint and clears candidate', () => { assert.equal(calls, before); assert.equal(api.getRefCookie(), null); });
  console.log(`Passed ${count} sharing/referral checks`);
})().catch(error => { console.error(error); process.exitCode = 1; });
