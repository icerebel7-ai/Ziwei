// Component-render checks only. Real database and Edge authorization are tested separately.
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const ts = require('../nextjs/node_modules/typescript')
const React = require('../nextjs/node_modules/react')
const { renderToStaticMarkup } = require('../nextjs/node_modules/react-dom/server')

const sensitiveMarker = 'AFFILIATE_SENSITIVE_MARKER'
let auth
let pilotEnabled = true
const ui = new Proxy({}, {
  get: () => props => React.createElement('div', null, props.children),
})
const context = {
  exports: {},
  URLSearchParams,
  process: { env: {} },
  require(name) {
    if (name === 'react') return { ...React, useState: initial => [initial, () => {}], useEffect: () => {} }
    if (name === 'react/jsx-runtime') return require('../nextjs/node_modules/react/jsx-runtime')
    if (name === 'next/navigation') return { useRouter: () => ({ push() {} }) }
    if (name === '@/contexts/AuthContext') return { useAuth: () => auth }
    if (name === '@/contexts/LanguageContext') return { useLanguage: () => ({ language: 'zh', t: key => key }) }
    if (name === '@/hooks/useAffiliateAccess') return { useAffiliateAccess: () => ({ enabled: pilotEnabled, checking: false }) }
    if (name === '@/api/affiliate') return { affiliateEnabled: true }
    if (name === 'lucide-react' || name.startsWith('@/components/ui/')) return ui
    if (name === './AffiliateRehearsal') return { default: () => null }
    if (name === './AffiliatesTab') return { default: () => React.createElement('div', null, sensitiveMarker) }
    if (name.startsWith('./')) return { default: () => React.createElement('div', null, 'OTHER_ADMIN_SECTION') }
    throw new Error(`Unexpected import in admin access test: ${name}`)
  },
}
const sourcePath = path.join(__dirname, '../nextjs/components/admin/AdminPage.tsx')
const compiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
})
vm.runInNewContext(compiled.outputText, context, { filename: sourcePath })

const base = {
  user: { id: 'account-b' },
  profile: { id: 'account-a' },
  isAdmin: true,
  loading: false,
  profileStatus: 'loading',
}
let count = 0
function test(name, fixture, check) {
  auth = fixture
  const html = renderToStaticMarkup(React.createElement(context.exports.default))
  check(html)
  console.log(`ok ${++count} - ${name}`)
}
function assertHidden(html) {
  assert.equal(html.includes(sensitiveMarker), false, 'A stale or unauthorized account rendered the affiliate section')
}

test('loading account details hides previous admin data', base, html => {
  assertHidden(html)
  assert.match(html, /正在核验管理权限/)
})
test('ready profile belonging to a different account stays hidden', { ...base, profileStatus: 'ready' }, assertHidden)
test('profile failure offers retry while hiding admin data', { ...base, profileStatus: 'error' }, html => {
  assertHidden(html)
  assert.match(html, /重新加载/)
})
test('ordinary user is denied even with matching ready profile', {
  ...base, profile: { id: 'account-b' }, profileStatus: 'ready', isAdmin: false,
}, html => {
  assertHidden(html)
  assert.match(html, /admin\.accessDenied/)
})
test('verified admin with matching profile can render affiliate section', {
  ...base, profile: { id: 'account-b' }, profileStatus: 'ready',
}, html => {
  assert.match(html, new RegExp(sensitiveMarker))
})
pilotEnabled = false
test('administrator outside pilot cannot render affiliate section', { ...base, profile: { id: 'account-b' }, profileStatus: 'ready' }, assertHidden)
console.log(`Passed ${count} admin affiliate render access checks`)
