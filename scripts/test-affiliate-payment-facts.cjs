// Signed synthetic payment facts against the fixed isolated Staging only.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')
const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/ziwei/staging.json'), 'utf8'))
assert.equal(cfg.project_ref, 'nxugldclbeeuhkwoyewg')
assert.equal(cfg.url, 'https://nxugldclbeeuhkwoyewg.supabase.co')
assert.ok(cfg.fixtures?.owner?.id && cfg.synthetic_webhook_key)
const db = createClient(cfg.url, cfg.service_role, { auth: { persistSession: false, autoRefreshToken: false } })
let count = 0
function pass(label) { console.log('ok ' + (++count) + ' - ' + label) }
async function result(request) { const r = await request; if (r.error) throw new Error(r.error.message); return r.data }
const finance = (action, payload = {}) => result(db.rpc('affiliate_finance', { p_actor_id: cfg.fixtures.owner.id, p_action: action, p_payload: payload }))
async function signed(body, id) {
  const timestamp = String(Math.floor(Date.now() / 1000))
  const key = Buffer.from(cfg.synthetic_webhook_key.replace(/^whsec_/, ''), 'base64')
  const signature = crypto.createHmac('sha256', key).update(id + '.' + timestamp + '.' + body).digest('base64')
  return fetch(cfg.url + '/functions/v1/payment-webhook', { method: 'POST', headers: {
    'Content-Type': 'application/json', 'webhook-id': id, 'webhook-timestamp': timestamp, 'webhook-signature': 'v1,' + signature,
  }, body })
}
async function run() {
  const tag = crypto.randomBytes(8).toString('hex')
  async function user(kind) {
    const response = await result(db.auth.admin.createUser({ email: 'payment-facts-' + kind + '-' + tag + '@example.com', password: crypto.randomBytes(24).toString('base64url'), email_confirm: true }))
    return response.user.id
  }
  const owner = await user('partner')
  const customer = await user('customer')
  const partner = crypto.randomUUID()
  await result(db.from('affiliate_partners').insert({ id: partner, user_id: owner, code: 'FACT_' + tag.toUpperCase(), status: 'active' }))
  await result(db.from('affiliate_attributions').insert({ user_id: customer, partner_id: partner, code_snapshot: 'FACT_' + tag.toUpperCase(), source: 'link' }))
  const oldRule = await result(db.from('affiliate_rules').insert({ partner_id: partner, first_bps: 4000, repeat_bps: 4000, mode: 'lifetime', effective_at: new Date(Date.now() - 60000).toISOString(), created_by: cfg.fixtures.owner.id }).select('id').single())
  async function order(kind, missingSession = false, forCustomer = customer) {
    const id = crypto.randomUUID()
    const provider = 'synthetic_fact_pay_' + kind + '_' + tag
    const product = 'synthetic_fact_product_' + kind + '_' + tag
    const session = 'synthetic_fact_session_' + kind + '_' + tag
    const created = await result(db.from('payment_logs').insert({ id, user_id: forCustomer, package_id: 'basic', amount: 100, credits: 10, provider: 'dodo', environment: 'test_mode', currency: 'USD', status: 'pending', fulfillment_status: 'pending', provider_product_id: product, provider_checkout_session_id: missingSession ? null : session }).select('created_at').single())
    // Synthetic provider time follows cloud creation; do not use this host clock.
    const occurred = new Date(Date.parse(created.created_at) + 1000).toISOString()
    const payload = { type: 'payment.succeeded', timestamp: occurred, data: {
      payload_type: 'Payment', status: 'succeeded', payment_id: provider, total_amount: 10000, currency: 'USD',
      checkout_session_id: session, product_cart: [{ product_id: product, quantity: 1 }],
      metadata: { payment_id: id, user_id: forCustomer, package_id: 'basic' },
      customer: { email: 'PRIVATE-FIELD-MUST-NOT-BE-STORED' }, card_last_four: 'PRIVATE-FIELD-MUST-NOT-BE-STORED',
    } }
    return { id, provider, product, session, occurred, payload }
  }
  const commissions = id => result(db.from('affiliate_commissions').select('*').eq('payment_id', id))
  const credits = async () => (await result(db.from('profiles').select('credits').eq('id', customer).single())).credits
  const main = await order('main')
  // A future rule is persisted before delivering the earlier paid fact.
  await result(db.from('affiliate_rules').insert({ partner_id: partner, first_bps: 1000, repeat_bps: 1000, mode: 'lifetime', effective_at: new Date(Date.parse(main.occurred) + 1).toISOString(), created_by: cfg.fixtures.owner.id }))
  const before = await credits()
  const webhook = crypto.randomUUID()
  const body = JSON.stringify(main.payload)
  const responses = await Promise.all([signed(body, webhook), signed(body, webhook)])
  assert.ok(responses.every(r => r.status === 200), 'identical concurrent valid events must be accepted')
  assert.equal(await credits(), before + 10)
  const rows = await commissions(main.id)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].rule_snapshot.rule_id, oldRule.id)
  assert.equal(rows[0].rule_snapshot.rate_bps, 4000)
  assert.equal(Date.parse(rows[0].paid_at), Date.parse(main.occurred))
  assert.equal(Date.parse(rows[0].mature_at), Date.parse(main.occurred) + 30 * 86400000)
  const payment = await result(db.from('payment_logs').select('provider_paid_at,credited_at').eq('id', main.id).single())
  assert.equal(Date.parse(payment.provider_paid_at), Date.parse(main.occurred))
  pass('concurrent signed success grants once and snapshots the rule/maturity at actual occurrence')
  const sameMeaning = JSON.stringify({ data: main.payload.data, timestamp: main.occurred, type: 'payment.succeeded' }, null, 2)
  assert.equal((await signed(sameMeaning, webhook)).status, 200)
  assert.equal((await signed(body, crypto.randomUUID())).status, 200)
  assert.equal(await credits(), before + 10)
  assert.equal((await commissions(main.id)).length, 1)
  pass('JSON serialization differences and redelivery do not duplicate credits or commissions')

  const race = await order('checkout_race', true)
  const raceWebhook = crypto.randomUUID()
  const raceBody = JSON.stringify(race.payload)
  const raceBefore = await credits()
  assert.equal((await signed(raceBody, raceWebhook)).status, 409)
  assert.equal(await credits(), raceBefore)
  await result(db.from('payment_logs').update({ provider_checkout_session_id: race.session }).eq('id', race.id))
  await finance('sync_payments')
  assert.equal(await credits(), raceBefore + 10, 'administrator recovery must resume the persisted Checkout race')
  assert.equal((await signed(raceBody, raceWebhook)).status, 200)
  assert.equal(await credits(), raceBefore + 10)
  assert.equal((await commissions(race.id)).length, 1)
  pass('administrator retry recovers a Checkout persistence race and redelivery remains idempotent')

  const invalids = [
    ['wrong_status', data => { data.status = 'processing' }],
    ['wrong_product', data => { data.product_cart[0].product_id = 'another-product' }],
    ['extra_product', data => { data.product_cart.push({ product_id: 'extra', quantity: 1 }) }],
    ['wrong_session', data => { data.checkout_session_id = 'another-session' }],
    ['wrong_user', data => { data.metadata.user_id = owner }],
    ['unsafe_amount', data => { data.total_amount = Number.MAX_SAFE_INTEGER + 1 }],
    ['string_amount', data => { data.total_amount = '10000' }],
    ['zero_amount', data => { data.total_amount = 0 }],
    ['unknown_precision', data => { data.currency = 'JPY' }],
  ]
  for (const [kind, mutate] of invalids) {
    const item = await order(kind)
    mutate(item.payload.data)
    const initial = await credits()
    assert.equal((await signed(JSON.stringify(item.payload), crypto.randomUUID())).status, 409, kind)
    assert.equal(await credits(), initial, kind + ' must not fulfill')
    assert.equal((await commissions(item.id)).length, 0, kind + ' must not commission')
  }
  pass('status, cart, Checkout, identity, amount and currency mismatches cannot fulfill')

  assert.equal((await commissions(main.id))[0].state, 'pending_net')
  const changed = structuredClone(main.payload)
  changed.data.total_amount = 9999
  assert.equal((await signed(JSON.stringify(changed), webhook)).status, 409)
  assert.equal((await commissions(main.id))[0].state, 'held')
  assert.equal(await credits(), raceBefore + 10)
  await finance('sync_payments')
  assert.equal((await commissions(main.id))[0].state, 'held')
  pass('contradictory signed replay freezes the original order without rewriting or regranting')


  const missing = await order('unknown_time')
  delete missing.payload.timestamp
  const missingBefore = await credits()
  assert.equal((await signed(JSON.stringify(missing.payload), crypto.randomUUID())).status, 200)
  assert.equal(await credits(), missingBefore + 10)
  assert.equal((await commissions(missing.id)).length, 0)
  await finance('sync_payments')
  assert.equal((await commissions(missing.id)).length, 0)
  const overview = await finance('admin_overview')
  const job = overview.payment_jobs.find(row => row.payment_id === missing.id)
  assert.equal(job.state, 'awaiting_evidence')
  pass('missing occurrence time preserves valid credit fulfillment but leaves commission awaiting evidence')
  const laterKnown = await order('later_with_unknown_predecessor')
  assert.equal((await signed(JSON.stringify(laterKnown.payload), crypto.randomUUID())).status, 200)
  assert.equal(await credits(), missingBefore + 20)
  assert.equal((await commissions(laterKnown.id)).length, 0)
  const laterOverview = await finance('admin_overview')
  assert.equal(laterOverview.payment_jobs.find(row => row.payment_id === laterKnown.id).state, 'awaiting_evidence')
  pass('an unknown predecessor cannot silently become the next order’s first-purchase or term anchor')



  for (const [kind, change] of [
    ['changed_session', data => { data.checkout_session_id = 'different-checkout' }],
    ['changed_provider', data => { data.payment_id = 'different-provider-payment' }],
    ['changed_currency', data => { data.currency = 'EUR' }],
  ]) {
    const independent = await user(kind)
    await result(db.from('affiliate_attributions').insert({ user_id: independent, partner_id: partner, code_snapshot: 'FACT_' + tag.toUpperCase(), source: 'link' }))
    const item = await order(kind, false, independent)
    assert.equal((await signed(JSON.stringify(item.payload), crypto.randomUUID())).status, 200)
    assert.equal((await commissions(item.id))[0].state, 'pending_net')
    change(item.payload.data)
    assert.equal((await signed(JSON.stringify(item.payload), crypto.randomUUID())).status, 409)
    assert.equal((await commissions(item.id))[0].state, 'held', kind + ' must freeze the already accepted order')
    assert.equal((await result(db.from('profiles').select('credits').eq('id', independent).single())).credits, 10)
  }
  pass('different delivery IDs cannot hide contradictory Checkout, provider or currency facts')

  const victim = await user('provider_victim')
  const secondCustomer = await user('provider_reuse')
  for (const id of [victim, secondCustomer]) await result(db.from('affiliate_attributions').insert({ user_id: id, partner_id: partner, code_snapshot: 'FACT_' + tag.toUpperCase(), source: 'link' }))
  const original = await order('provider_original', false, victim)
  assert.equal((await signed(JSON.stringify(original.payload), crypto.randomUUID())).status, 200)
  const duplicate = await order('provider_reuse', false, secondCustomer)
  duplicate.payload.data.payment_id = original.provider
  assert.equal((await signed(JSON.stringify(duplicate.payload), crypto.randomUUID())).status, 409)
  assert.equal((await commissions(original.id))[0].state, 'held')
  assert.equal((await commissions(duplicate.id)).length, 0)
  assert.equal((await result(db.from('profiles').select('credits').eq('id', secondCustomer).single())).credits, 0)
  pass('one provider payment cannot fulfill another customer and freezes the original earnings')

  const partnerView = await result(db.rpc('affiliate_finance', { p_actor_id: owner, p_action: 'partner_overview', p_payload: {} }))
  assert.deepEqual(partnerView.payment_jobs, [])
  assert.deepEqual(partnerView.payment_fact_issues, [])
  assert.equal(overview.settings.payoutsEnabled, false)
  pass('payment diagnostics are administrator-only and real payouts remain disabled')
  console.log('Passed ' + count + ' signed payment fact integration groups; no real Dodo calls or transfers.')
}
run().catch(error => { console.error(error.message); process.exitCode = 1 })
