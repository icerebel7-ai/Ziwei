// Signed synthetic events only. Does not call Dodo or charge a card.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')
const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/ziwei/staging.json'), 'utf8'))
assert.equal(cfg.project_ref, 'nxugldclbeeuhkwoyewg')
assert.equal(cfg.url, 'https://nxugldclbeeuhkwoyewg.supabase.co')
const service = createClient(cfg.url, cfg.service_role, { auth: { persistSession: false } })
let count = 0
function pass(name) { console.log(`ok ${++count} - ${name}`) }
async function rpc(action, payload, actor = cfg.fixtures.owner.id) {
  const { data, error } = await service.rpc('affiliate_finance', { p_actor_id: actor, p_action: action, p_payload: payload })
  if (error) throw error
  return data
}
async function event(type, data, id = crypto.randomUUID(), invalid = false, age = 0, occurredAt = null) {
  const body = JSON.stringify({ type, data, ...(occurredAt ? { timestamp: occurredAt } : {}) })
  const timestamp = String(Math.floor(Date.now() / 1000) - age)
  const secret = Buffer.from(cfg.synthetic_webhook_key.replace(/^whsec_/, ''), 'base64')
  const signature = crypto.createHmac('sha256', secret).update(`${id}.${timestamp}.${body}`).digest('base64')
  return fetch(`${cfg.url}/functions/v1/payment-webhook`, { method: 'POST', headers: {
    'Content-Type': 'application/json', 'webhook-id': id, 'webhook-timestamp': timestamp,
    'webhook-signature': invalid ? 'v1,invalid' : `v1,${signature}`,
  }, body })
}
async function run() {
  assert.ok(cfg.fixtures && cfg.synthetic_webhook_key, 'Run staging identity tests first')
  // Each run owns a new partner/customer so old refunds cannot contaminate its
  // expected balance. Keep browser acceptance fixtures unchanged on disk.
  const tag = crypto.randomUUID()
  const makeUser = async (kind, metadata = {}) => {
    const result = await service.auth.admin.createUser({ email: `webhook-${kind}-${tag}@example.com`, password: crypto.randomBytes(24).toString('base64url'), email_confirm: true, user_metadata: metadata })
    if (result.error) throw result.error
    return result.data.user
  }
  const partnerUser = await makeUser('partner')
  const partnerCode = 'WH_' + crypto.randomBytes(6).toString('hex').toUpperCase()
  const partnerResult = await service.rpc('affiliate_identity', { p_actor_id: cfg.fixtures.owner.id, p_action: 'admin_upsert', p_payload: { user_id: partnerUser.id, code: partnerCode, status: 'active' } })
  if (partnerResult.error) throw partnerResult.error
  cfg.fixtures.partnerB = partnerResult.data.partner.id
  const intent = await service.rpc('affiliate_identity', { p_actor_id: null, p_action: 'prepare_signup', p_payload: { manual_code: partnerCode } })
  if (intent.error) throw intent.error
  cfg.fixtures.customer = await makeUser('customer', { affiliate_intent: intent.data.intent_token })
  await rpc('save_rules', { partner_id: cfg.fixtures.partnerB, first_bps: 4000, repeat_bps: 4000, mode: 'lifetime' })
  const paymentId = crypto.randomUUID()
  const provider = `synthetic_pay_${crypto.randomUUID()}`
  const customer = cfg.fixtures.customer
  const { data: before } = await service.from('profiles').select('credits').eq('id', customer.id).single()
  const { data: insertedPayment, error } = await service.from('payment_logs').insert({
    id: paymentId, user_id: customer.id, package_id: 'basic', amount: 100, credits: 10,
    provider: 'dodo', environment: 'test_mode', currency: 'USD', status: 'pending', fulfillment_status: 'pending',
    provider_product_id: 'synthetic_product_' + tag, provider_checkout_session_id: 'synthetic_checkout_' + tag,
  }).select('created_at').single()
  if (error) throw error
  const paidAt = new Date(Date.parse(insertedPayment.created_at) + 1000).toISOString()
  const payload = { payload_type: 'Payment', status: 'succeeded', payment_id: provider, currency: 'USD', total_amount: 10000,
    checkout_session_id: 'synthetic_checkout_' + tag, product_cart: [{ product_id: 'synthetic_product_' + tag, quantity: 1 }],
    metadata: { payment_id: paymentId, user_id: customer.id, package_id: 'basic' } }
  assert.equal((await event('payment.succeeded', payload, undefined, true)).status, 401)
  assert.equal((await event('payment.succeeded', payload, undefined, false, 600)).status, 401)
  pass('invalid signatures and expired timestamps rejected')
  const id = crypto.randomUUID()
  const responses = await Promise.all([event('payment.succeeded', payload, id, false, 0, paidAt), event('payment.succeeded', payload, id, false, 0, paidAt)])
  assert.ok(responses.every(r => r.status === 200), 'Concurrent payment success must be idempotent')
  const { data: after } = await service.from('profiles').select('credits').eq('id', customer.id).single()
  assert.equal(after.credits, before.credits + 10)
  const { data: rows, error: rowError } = await service.from('affiliate_commissions').select('*').eq('payment_id', paymentId)
  if (rowError) throw rowError
  assert.equal(rows.length, 1); assert.equal(rows[0].net_minor, null)
  pass('concurrent verified events fulfill credits and capture one pending-net commission')
  // Captured orders retain their rule; the default first-order rate is 40%.
  await rpc('verify_net', { payment_id: paymentId, currency: 'USD', gross_minor: 10000, tax_minor: 0, payment_fee_minor: 1000, fx_fee_minor: 0, evidence: 'SYNTHETIC TEST: fee evidence', simulation: true })
  const commission = (await service.from('affiliate_commissions').select('*').eq('payment_id', paymentId).single()).data
  assert.equal(commission.commission_minor, 3600)
  await assert.rejects(rpc('create_batch', { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', partner_id: cfg.fixtures.partnerB, currency: 'USD', min_amount: 0, simulation: true }))
  pass('verified net produces 40% commission; 30-day maturity prevents early batching')
  // Explicit fixture time travel, confined to this synthetic staging order.
  const past = new Date(Date.now() - 40 * 86400000).toISOString()
  await service.from('affiliate_commissions').update({ mature_at: past }).eq('id', commission.id)
  await service.from('affiliate_ledger').update({ available_at: past }).eq('commission_id', commission.id)
  const batches = await Promise.allSettled([
    rpc('create_batch', { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', partner_id: cfg.fixtures.partnerB, currency: 'USD', min_amount: 0, simulation: true }),
    rpc('create_batch', { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', partner_id: cfg.fixtures.partnerB, currency: 'USD', min_amount: 0, simulation: true }),
  ])
  assert.equal(batches.filter(b => b.status === 'fulfilled').length, 1)
  const { data: batch } = await service.from('affiliate_batches').select('*').eq('partner_id', cfg.fixtures.partnerB).eq('status', 'draft').single()
  assert.equal(batch.amount_minor, 3600)
  const reviewer = await makeUser('reviewer')
  await service.from('profiles').update({role:'admin'}).eq('id',reviewer.id).throwOnError()
  const { review_digest: expected_digest } = (await rpc('admin_overview', {}, reviewer.id)).batches.find(row => row.id === batch.id)
  await rpc('batch_status', { batch_id: batch.id, expected_digest, status: 'approved' }, reviewer.id)
  await rpc('batch_status', { batch_id: batch.id, expected_digest, status: 'submitted' })
  await rpc('batch_status', { batch_id: batch.id, status: 'unknown' })
  await assert.rejects(rpc('create_batch', { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', min_amount: 0, partner_id: cfg.fixtures.partnerB, currency: 'USD', simulation: true }))
  await assert.rejects(rpc('batch_status', { batch_id: batch.id, status: 'failed' }))
  await rpc('batch_status', { batch_id: batch.id, status: 'paid_simulated', receipt_reference: 'SYNTHETIC-RECEIPT',
    lookup: { reference: batch.id, version: 1, result: 'success', currency: 'USD', amount_minor: Number(batch.amount_minor) } })
  pass('concurrent batches reserve once; unknown results stay locked; simulated receipt required')
  const refundId = `synthetic_refund_${crypto.randomUUID()}`
  const refundEvent = crypto.randomUUID()
  const refund = { payment_id: provider, refund_id: refundId, amount: 5000, currency: 'USD' }
  assert.equal((await event('refund.succeeded', refund, refundEvent)).status, 200)
  assert.equal((await event('refund.succeeded', refund, refundEvent)).status, 200)
  const events = (await service.from('affiliate_provider_events').select('*').eq('webhook_id', refundEvent)).data
  assert.equal(events.length, 1)
  assert.equal((await service.from('affiliate_commissions').select('state').eq('id', commission.id).single()).data.state, 'held')
  for (const understated of [0, 2500]) {
    await assert.rejects(rpc('review_event', { event_id: events[0].id, simulation: true, evidence: 'SYNTHETIC TEST: understated refund must fail', cumulative_refunded_gross_minor: understated }))
  }
  assert.equal((await service.from('affiliate_provider_events').select('resolved').eq('id', events[0].id).single()).data.resolved, false)
  await rpc('review_event', { event_id: events[0].id, simulation: true, evidence: 'SYNTHETIC TEST: half-refund evidence', cumulative_refunded_gross_minor: 5000 })
  const corrected = (await service.from('affiliate_commissions').select('*').eq('id', commission.id).single()).data
  assert.equal(corrected.reversed_minor, 1800)
  const ledger = (await service.from('affiliate_ledger').select('*').eq('commission_id', commission.id).eq('kind', 'refund')).data
  assert.equal(ledger.length, 1); assert.equal(ledger[0].delta_minor, -1800); assert.equal(ledger[0].batch_id, null)
  pass('signed paid-order refund deduplicates, freezes, and leaves an unpaid negative ledger entry')
  // A different delivery of the same resource must not count as another refund.
  assert.equal((await event('refund.succeeded', refund)).status, 200)
  const secondEvent = crypto.randomUUID()
  assert.equal((await event('refund.succeeded', { ...refund, refund_id: 'synthetic_second_' + crypto.randomUUID() }, secondEvent)).status, 200)
  const second = (await service.from('affiliate_provider_events').select('id').eq('webhook_id', secondEvent).single()).data
  await assert.rejects(rpc('review_event', { event_id: second.id, simulation: true, evidence: 'SYNTHETIC TEST: cumulative amount cannot omit first refund', cumulative_refunded_gross_minor: 5000 }))
  await rpc('review_event', { event_id: second.id, simulation: true, evidence: 'SYNTHETIC TEST: two distinct half refunds total full refund', cumulative_refunded_gross_minor: 10000 })
  const full = (await service.from('affiliate_commissions').select('reversed_minor,refunded_gross_minor').eq('id', commission.id).single()).data
  assert.equal(full.reversed_minor, 3600)
  assert.equal(full.refunded_gross_minor, 10000)
  const reversals = (await service.from('affiliate_ledger').select('delta_minor').eq('commission_id', commission.id).eq('kind', 'refund')).data
  assert.equal(reversals.reduce((total, row) => total + row.delta_minor, 0), -3600)
  pass('refund review rejects understated totals and counts distinct refunds exactly once')
  assert.equal((await event('refund.succeeded', { ...refund, amount: 4000 }, refundEvent)).status, 200)
  const conflict = (await service.from('affiliate_provider_events').select('fact_conflict,amount_minor').eq('webhook_id', refundEvent).single()).data
  assert.equal(conflict.fact_conflict, true)
  assert.equal(conflict.amount_minor, 5000, 'contradictory replay must retain the original provider fact')
  assert.equal((await service.from('affiliate_commissions').select('state').eq('id', commission.id).single()).data.state, 'held')
  await assert.rejects(rpc('review_event', { event_id: events[0].id, simulation: true, evidence: 'SYNTHETIC TEST: conflict cannot be waived', cumulative_refunded_gross_minor: 10000 }))
  pass('contradictory signed replay preserves the original fact and blocks reconciliation')
  const overview = await rpc('admin_overview', {})
  assert.equal(overview.settings.payoutsEnabled, false)
  assert.ok(overview.summary.every(row => row.final_company_minor === null))
  pass('real payouts stay disabled and unknown company final retention remains unknown')
  console.log(`Passed ${count} signed synthetic webhook/finance checks; no Dodo API calls or real transfers.`)
}
run().catch(error => { console.error(error.message); process.exitCode = 1 })
