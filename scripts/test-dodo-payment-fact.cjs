const fs = require('node:fs')
const assert = require('node:assert/strict')
const ts = require('../nextjs/node_modules/typescript')
function load(name, dependencies = {}) {
  const file = 'server/supabase/functions/_shared/' + name + '.ts'
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const context = { exports: {} }
  new Function('require', 'exports', 'module', output)(id => {
    assert.ok(dependencies[id], 'unexpected dependency')
    return dependencies[id]
  }, context.exports, context)
  return context.exports
}
const time = load('provider-event-time')
const { normalizeDodoPaymentFact: normalize } = load('dodo-payment-fact', { './provider-event-time.ts': time })
const payload = {
  timestamp: '2024-02-29T10:00:00Z',
  data: {
    payload_type: 'Payment', status: 'succeeded', payment_id: 'provider_payment',
    currency: 'usd', total_amount: 10000, checkout_session_id: 'checkout_1',
    product_cart: [{ product_id: 'product_1', quantity: 1, secret: 'do-not-store' }],
    metadata: { payment_id: 'local-payment', user_id: 'local-user', package_id: 'basic', secret: 'do-not-store' },
    customer: { email: 'do-not-store' }, billing: { street: 'do-not-store' }, card_last_four: 'do-not-store',
  },
}
const fact = normalize(payload)
assert.deepEqual(fact, {
  payload_type: 'Payment', status: 'succeeded', payment_id: 'local-payment',
  user_id: 'local-user', package_id: 'basic', provider_payment_id: 'provider_payment',
  checkout_session_id: 'checkout_1', product_cart: [{ product_id: 'product_1', quantity: 1 }],
  amount_minor: 10000, currency: 'USD', occurred_at: '2024-02-29T10:00:00.000Z',
})
assert.equal(JSON.stringify(fact).includes('do-not-store'), false)
assert.equal(normalize({ data: { total_amount: '10000' } }).amount_minor, null)
assert.equal(normalize({ data: { total_amount: Number.MAX_SAFE_INTEGER + 1 } }).amount_minor, null)
assert.equal(normalize({ data: { total_amount: 12.5 } }).amount_minor, null)
assert.equal(normalize({ data: { product_cart: Array(11).fill({ product_id: 'x', quantity: 1 }) } }).product_cart, null)
assert.equal(normalize({ data: { payment_id: 'x'.repeat(257) } }).provider_payment_id, null)
for (const malformed of [null, [], 'body', { data: null }, { data: [], timestamp: 'not a date' }]) {
  const normalized = normalize(malformed)
  assert.equal(normalized.payment_id, null)
  assert.equal(normalized.occurred_at, null)
}
console.log('Passed payment fact normalization: whitelist/privacy, strict numbers, bounded IDs/cart and malformed payloads')
