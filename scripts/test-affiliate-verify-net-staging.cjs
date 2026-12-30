// Signed-in HTTP checks for the idempotent verify-net command on isolated Staging.
// Creates fictional fixtures only; no provider API call, credits or payment.
const fs = require('node:fs')
const os = require('node:os')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')

const cfg = JSON.parse(fs.readFileSync(os.homedir() + '/.config/ziwei/staging.json', 'utf8'))
assert.equal(cfg.project_ref, 'nxugldclbeeuhkwoyewg')
assert.equal(cfg.url, 'https://nxugldclbeeuhkwoyewg.supabase.co')
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const db = createClient(cfg.url, cfg.service_role, options)
const anon = createClient(cfg.url, cfg.anon, options)
const tag = crypto.randomBytes(6).toString('hex')
let checks = 0
const pass = label => console.log(`ok ${++checks} - ${label}`)
const ok = async query => { const result = await query; if (result.error) throw result.error; return result.data }

async function account(kind, admin = false) {
  const email = `verify-net-${kind}-${tag}@example.com`
  const password = crypto.randomBytes(24).toString('base64url')
  const created = await ok(db.auth.admin.createUser({ email, password, email_confirm: true }))
  if (admin) await ok(db.from('profiles').update({ role: 'admin' }).eq('id', created.user.id))
  const session = await ok(anon.auth.signInWithPassword({ email, password }))
  return { id: created.user.id, email, token: session.session.access_token }
}

async function payment(customer, index, paidAt = new Date(Date.now() - 40 * 86400000)) {
  const id = crypto.randomUUID()
  const code = `cm_http_${tag}_${index}`
  await ok(db.from('payment_logs').insert({
    id, user_id: customer, package_id: 'simulation', amount: 100, credits: 10,
    status: 'completed', provider: 'dodo', environment: 'test_mode', currency: 'USD',
    provider_payment_id: code, provider_amount: 100, provider_currency: 'USD',
    fulfillment_status: 'fulfilled', credited_at: paidAt.toISOString(),
  }))
  const commission = await ok(db.from('affiliate_commissions').select('id').eq('payment_id', id).single())
  return { id, commissionId: commission.id }
}

function requestBody(paymentId, requestId, extra = {}) {
  return {
    action: 'verify_net',
    requestId,
    payload: {
      payment_id: paymentId,
      currency: 'USD',
      gross_minor: 10000,
      tax_minor: 0,
      payment_fee_minor: 1000,
      fx_fee_minor: 0,
      evidence: `HTTP SIMULATED: ${tag}`,
      simulation: true,
      ...extra,
    },
  }
}

async function call(token, body) {
  const response = await fetch(cfg.url + '/functions/v1/affiliate-commands', {
    method: 'POST',
    headers: { apikey: cfg.anon, authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: response.status, body: await response.json() }
}

const ledgerCount = commissionId => db.from('affiliate_ledger').select('id').eq('commission_id', commissionId)
  .then(result => result.error ? Promise.reject(result.error) : result.data.length)
const verifyAuditCount = actorId => db.from('affiliate_finance_audit').select('id').eq('actor_id', actorId).eq('action', 'verify_net')
  .then(result => result.error ? Promise.reject(result.error) : result.data.length)
const commission = id => ok(db.from('affiliate_commissions').select('net_minor,commission_minor').eq('id', id).single())

async function main() {
  const admin1 = await account('admin1', true)
  const admin2 = await account('admin2', true)
  const ordinary = await account('ordinary')
  const owner = await account('owner')
  const customer = await account('customer')
  const partnerId = crypto.randomUUID()
  await ok(db.from('affiliate_partners').insert({ id: partnerId, user_id: owner.id, code: `CMH_${tag.toUpperCase()}`, status: 'active' }))
  await ok(db.from('affiliate_attributions').insert({ user_id: customer.id, partner_id: partnerId, code_snapshot: `CMH_${tag.toUpperCase()}`, source: 'link' }))
  await ok(db.from('affiliate_rules').insert({ partner_id: partnerId, first_bps: 4000, repeat_bps: 4000, mode: 'lifetime', effective_at: new Date(Date.now() - 100 * 86400000).toISOString(), created_by: admin1.id }))
  const payment1 = await payment(customer.id, 1)
  const payment2 = await payment(customer.id, 2)
  const payment3 = await payment(customer.id, 3)
  const payment4 = await payment(customer.id, 4)

  let response = await call(admin1.token, requestBody(payment1.id, 'not-a-uuid'))
  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'INVALID_REQUEST_ID')
  pass('Edge rejects an invalid request id before any command')

  response = await call(admin1.token, { action: 'verify_net', requestId: crypto.randomUUID(), payload: { payment_id: payment1.id } })
  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'INVALID_COMMAND')
  pass('Edge maps malformed domain input to a stable invalid command code')

  response = await call(admin1.token, requestBody(payment4.id, crypto.randomUUID(), { gross_minor: 9999 }))
  assert.equal(response.status, 400)
  assert.equal(response.body.error.code, 'INVALID_INPUT')
  assert.equal(response.body.error.fieldErrors.gross_minor, 'GROSS_MISMATCH')
  assert.equal(await ledgerCount(payment4.commissionId), 0)
  assert.deepEqual(await db.from('affiliate_commissions').select('net_minor').eq('id', payment4.commissionId).single().then(result => result.data), { net_minor: null })
  pass('a server-side amount mismatch is returned as a field-level invalid result')

  const staleId = crypto.randomUUID()
  const stale = requestBody(payment4.id, staleId, { expected_version: crypto.randomUUID() })
  for (let attempt = 0; attempt < 2; attempt++) {
    response = await call(admin1.token, stale)
    assert.equal(response.status, 409)
    assert.equal(response.body.error.code, 'VERSION_CHANGED')
    assert.equal(response.body.error.requestId, staleId)
    assert.deepEqual(response.body.error.current, { state: 'pending_net' })
  }
  assert.equal(await ledgerCount(payment4.commissionId), 0)
  pass('stale review and its replay return current state without ledger changes')

  const expiredRequest = crypto.randomUUID()
  response = await call('invalid-session', requestBody(payment4.id, expiredRequest))
  assert.equal(response.status, 401)
  assert.equal(response.body.error.code, 'UNAUTHENTICATED')
  assert.equal(response.body.error.requestId, expiredRequest)
  pass('invalid session gets a stable 401 envelope without executing the command')

  const targetId = crypto.randomUUID()
  const reservationId = crypto.randomUUID()
  const reserve = (actor, request, amount = 100) => ok(db.rpc('affiliate_reserve_simulated_receipt', {
    p_actor_id: actor, p_request_id: request, p_target_id: targetId, p_amount_minor: amount,
  }))
  let adapterCalls = 0
  await Promise.all([1, 2].map(async () => {
    const receipt = await reserve(admin1.id, reservationId)
    assert.equal(receipt.category, 'unknown')
    assert.equal(receipt.code, 'AWAITING_RECEIPT')
    if (receipt.dispatch) {
      // The transport is a controlled fake. Read the committed reservation
      // before simulating a channel response that never arrives.
      const committed = await reserve(admin1.id, reservationId)
      assert.equal(committed.dispatch, undefined)
      assert.equal(committed.data.reservedMinor, 100)
      adapterCalls++
    }
  }))
  assert.equal(adapterCalls, 1)
  assert.equal((await reserve(admin1.id, reservationId, 101)).code, 'REQUEST_CONFLICT')
  assert.equal((await reserve(admin1.id, crypto.randomUUID())).code, 'TARGET_RESERVED')
  const otherReceipt = await reserve(admin2.id, reservationId)
  assert.equal(otherReceipt.code, 'TARGET_RESERVED')
  assert.equal(otherReceipt.data, undefined)
  assert.equal((await reserve(admin1.id, reservationId)).data.reservedMinor, 100)
  pass('controlled adapter dispatches once after a committed reservation and unknown retains the amount')

  const request1 = crypto.randomUUID()
  response = await call(admin1.token, requestBody(payment1.id, request1))
  assert.equal(response.status, 200)
  assert.equal(response.body.requestId, request1)
  assert.equal(response.body.category, 'applied')
  assert.equal(response.body.code, 'NET_VERIFIED')
  assert.deepEqual(await commission(payment1.commissionId), { net_minor: 9000, commission_minor: 3600 })
  const ledgerAfterFirst = await ledgerCount(payment1.commissionId)
  const auditAfterFirst = await verifyAuditCount(admin1.id)
  assert.equal(ledgerAfterFirst, 1)
  assert.equal(auditAfterFirst, 1)
  pass('verify-net applies through the new command envelope and records one ledger and audit row')

  response = await call(admin1.token, requestBody(payment1.id, request1))
  assert.equal(response.status, 200)
  assert.equal(response.body.category, 'replayed')
  assert.equal(response.body.code, 'NET_VERIFIED')
  assert.equal(await ledgerCount(payment1.commissionId), ledgerAfterFirst)
  assert.equal(await verifyAuditCount(admin1.id), auditAfterFirst)
  assert.deepEqual(await commission(payment1.commissionId), { net_minor: 9000, commission_minor: 3600 })
  pass('same request id and parameters replay the original result without another write')

  response = await call(admin1.token, requestBody(payment1.id, request1, { tax_minor: 100 }))
  assert.equal(response.status, 409)
  assert.equal(response.body.error.code, 'REQUEST_CONFLICT')
  assert.equal(response.body.error.requestId, request1)
  assert.equal(await ledgerCount(payment1.commissionId), ledgerAfterFirst)
  assert.equal(await verifyAuditCount(admin1.id), auditAfterFirst)
  assert.deepEqual(await commission(payment1.commissionId), { net_minor: 9000, commission_minor: 3600 })
  pass('same request id with different parameters returns 409 and leaves finance unchanged')

  const request2 = crypto.randomUUID()
  const parallel = await Promise.all([
    call(admin1.token, requestBody(payment2.id, request2)),
    call(admin1.token, requestBody(payment2.id, request2)),
  ])
  assert.deepEqual(parallel.map(item => item.status), [200, 200])
  assert.deepEqual(parallel.map(item => item.body.category).sort(), ['applied', 'replayed'])
  assert.equal(parallel.filter(item => item.body.category === 'applied').length, 1)
  assert.equal(await ledgerCount(payment2.commissionId), 1)
  assert.deepEqual(await commission(payment2.commissionId), { net_minor: 9000, commission_minor: 3600 })
  pass('two concurrent HTTP requests with one request id execute exactly once')

  response = await call(admin2.token, requestBody(payment3.id, request1))
  assert.equal(response.status, 200)
  assert.equal(response.body.category, 'applied')
  assert.equal(await ledgerCount(payment3.commissionId), 1)
  pass('request id identity is scoped to the authenticated operator')

  response = await call(ordinary.token, requestBody(payment3.id, crypto.randomUUID()))
  assert.equal(response.status, 403)
  assert.equal(response.body.error.code, 'FORBIDDEN')
  pass('a signed-in non-admin cannot invoke the command')

  await ok(db.from('profiles').update({ role: 'user' }).eq('id', admin1.id))
  response = await call(admin1.token, requestBody(payment1.id, request1))
  assert.equal(response.status, 403)
  assert.equal(response.body.error.code, 'FORBIDDEN')
  pass('a revoked operator cannot read a stored result through replay')

  const settingsRequest = crypto.randomUUID()
  const rule = { action: 'save_rules', requestId: settingsRequest, payload: {
    partner_id: partnerId, first_bps: 3200, repeat_bps: 1500, mode: 'lifetime', months: null,
  } }
  const ruleResponses = await Promise.all([call(admin2.token, rule), call(admin2.token, rule)])
  assert.deepEqual(ruleResponses.map(item => item.body.category).sort(), ['applied', 'replayed'])
  assert.equal((await call(admin2.token, { ...rule, payload: { ...rule.payload, repeat_bps: 1600 } })).status, 409)
  const insertedRules = await ok(db.from('affiliate_rules').select('id').eq('partner_id', partnerId).eq('first_bps', 3200))
  assert.equal(insertedRules.length, 1)
  assert.equal((await call(ordinary.token, rule)).status, 403)
  pass('settings envelope applies one rule version under concurrency and rejects conflicting or unauthorized requests')

  const partnerCommand = { action: 'admin_upsert', requestId: crypto.randomUUID(),
    payload: { user_id: owner.id, code: `CMH_${tag.toUpperCase()}`, status: 'suspended' } }
  assert.equal((await call(admin2.token, partnerCommand)).body.code, 'PARTNER_SAVED')
  assert.equal((await call(admin2.token, partnerCommand)).body.category, 'replayed')
  const partnerAfter = await ok(db.from('affiliate_partners').select('status').eq('id', partnerId).single())
  assert.equal(partnerAfter.status, 'suspended')
  pass('partner envelope updates the existing fixture and replays without another update')

  const heldPayment = await payment(customer.id, 5, new Date())
  const holdCommand = { action: 'release_hold', requestId: crypto.randomUUID(), payload: {
    payment_id: heldPayment.id, evidence: 'SIMULATED HOLD REVIEW', simulation: true,
  } }
  assert.equal((await call(admin2.token, holdCommand)).status, 400)
  const restorePartner = { ...partnerCommand, requestId: crypto.randomUUID(), payload: { ...partnerCommand.payload, status: 'active' } }
  assert.equal((await call(admin2.token, restorePartner)).body.category, 'applied')
  const releases = await Promise.all([call(admin2.token, holdCommand), call(admin2.token, holdCommand)])
  assert.deepEqual(releases.map(item => item.body.category).sort(), ['applied', 'replayed'])
  assert.equal((await call(admin2.token, { ...holdCommand, payload: { ...holdCommand.payload, evidence: 'CHANGED HOLD EVIDENCE' } })).status, 409)
  const heldAfter = await ok(db.from('affiliate_commissions').select('state').eq('id', heldPayment.commissionId).single())
  assert.equal(heldAfter.state, 'pending_net')
  pass('hold release is blocked until reactivation and concurrent replay does not release again')

  const invalidFee = { action: 'save_settings', requestId: crypto.randomUUID(),
    payload: { feePolicy: { withdrawal: 'company', bank: 'invalid', partner_transfer: 'unconfirmed' } } }
  const invalidFeeResponse = await call(admin2.token, invalidFee)
  assert.equal(invalidFeeResponse.status, 400)
  assert.equal(invalidFeeResponse.body.error.code, 'INVALID_COMMAND')
  pass('fee envelope rejects unsupported choices without changing shared settings')

  const webhook = `cm_refund_${tag}`
  await ok(db.rpc('record_affiliate_provider_event', {
    p_environment: 'test_mode', p_webhook_id: webhook, p_event_type: 'refund.succeeded',
    p_provider_payment_id: `cm_http_${tag}_1`, p_provider_event_id: webhook,
    p_amount_minor: 5000, p_currency: 'USD',
  }))
  const event = await ok(db.from('affiliate_provider_events').select('id').eq('webhook_id', webhook).single())
  const review = { action: 'review_event', requestId: crypto.randomUUID(),
    payload: { event_id: event.id, evidence: 'SIMULATED REFUND REVIEW', simulation: true, cumulative_refunded_gross_minor: 5000 } }
  const reviews = await Promise.all([call(admin2.token, review), call(admin2.token, review)])
  assert.deepEqual(reviews.map(item => item.body.category).sort(), ['applied', 'replayed'])
  assert.equal((await call(ordinary.token, review)).status, 403)
  assert.equal((await call(admin2.token, { ...review, payload: { ...review.payload, cumulative_refunded_gross_minor: 6000 } })).status, 409)
  const refundRows = await ok(db.from('affiliate_ledger').select('delta_minor').eq('commission_id', payment1.commissionId).eq('kind', 'refund'))
  assert.deepEqual(refundRows, [{ delta_minor: -1800 }])
  pass('concurrent refund reviews append one reversal and reject unauthorized or changed requests')

  const createBatch = { action: 'create_batch', requestId: crypto.randomUUID(),
    payload: { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', partner_id: partnerId, currency: 'USD', min_amount: 1, simulation: true } }
  const creates = await Promise.all([call(admin2.token, createBatch), call(admin2.token, createBatch)])
  assert.deepEqual(creates.map(item => item.body.category).sort(), ['applied', 'replayed'])
  const batch = await ok(db.from('affiliate_batches').select('id,amount_minor').eq('partner_id', partnerId).single())
  const reviewer = await account('reviewer', true)
  const { review_digest: expected_digest } = (await call(reviewer.token, {action:'admin_overview'})).body.batches.find(row => row.id === batch.id)
  const failBatch = { action: 'batch_status', requestId: crypto.randomUUID(), payload: {
    batch_id: batch.id, expected_digest, receipt_reference: 'Synthetic return', expected_status: 'draft', expected_amount_minor: batch.amount_minor, status: 'failed', simulation: true,
  } }
  const staleAmount = await call(admin2.token, { ...failBatch, requestId: crypto.randomUUID(),
    payload: { ...failBatch.payload, expected_amount_minor: batch.amount_minor - 1 } })
  assert.equal(staleAmount.status, 409)
  assert.deepEqual(staleAmount.body.error.current, { status: 'draft', amountMinor: String(batch.amount_minor) })
  const failures = await Promise.all([call(reviewer.token, failBatch), call(reviewer.token, failBatch)])
  assert.deepEqual(failures.map(item => item.body.category).sort(), ['applied', 'replayed'])
  const attached = await ok(db.from('affiliate_ledger').select('id').eq('batch_id', batch.id))
  assert.deepEqual(attached, [])
  const historical = await call(admin2.token, { action: 'batch_detail', batch_id: batch.id })
  assert.equal(historical.status, 200)
  assert.equal(historical.body.composition_complete, true)
  assert.ok(historical.body.items.length > 0)
  const invalidTransition = await call(admin2.token, { ...failBatch, requestId: crypto.randomUUID(),
    payload: { ...failBatch.payload, expected_status: 'failed', status: 'approved' } })
  assert.equal(invalidTransition.status, 409)
  assert.equal(invalidTransition.body.error.code, 'BATCH_TRANSITION_REJECTED')
  assert.equal(invalidTransition.body.error.current.status, 'failed')
  const staleState = await call(admin2.token, { ...failBatch, requestId: crypto.randomUUID() })
  assert.equal(staleState.status, 409)
  assert.equal(staleState.body.error.current.status, 'failed')
  pass('batch creation, stale review, and failed release use one committed change per request')

  const legacyWrite = await call(admin2.token, { action: 'verify_net', ...requestBody(payment4.id, crypto.randomUUID()).payload })
  assert.equal(legacyWrite.status, 400)
  assert.equal(legacyWrite.body.error.code, 'INVALID_REQUEST_ID')
  assert.equal(await ledgerCount(payment4.commissionId), 0)
  pass('legacy flat writes are rejected without modifying the ledger')

  const sync = { action: 'sync_payments', requestId: crypto.randomUUID(), payload: {} }
  const paymentBeforeSync = await ok(db.from('payment_logs').select('status,credited_at,credits').eq('id', payment4.id).single())
  const syncs = await Promise.all([call(admin2.token, sync), call(admin2.token, sync)])
  assert.deepEqual(syncs.map(item => item.body.category).sort(), ['applied', 'replayed'])
  assert.equal((await call(ordinary.token, sync)).status, 403)
  assert.deepEqual(await ok(db.from('payment_logs').select('status,credited_at,credits').eq('id', payment4.id).single()), paymentBeforeSync)
  assert.equal((await commission(payment4.commissionId)).net_minor, null)
  const syncAudit = await ok(db.from('affiliate_finance_audit').select('id').eq('actor_id', admin2.id).eq('action', 'sync_payments'))
  assert.equal(syncAudit.length, 1)
  pass('payment reconciliation replays without duplicate audit, charge, credit or invented net')

  const deniedPilot = await call(admin2.token, {
    action: 'pilot_scenario', requestId: crypto.randomUUID(), payload: { partner_id: partnerId },
  })
  assert.equal(deniedPilot.status, 403)
  assert.equal(deniedPilot.body.error.code, 'FORBIDDEN')
  const deniedMaturity = await call(admin2.token, {
    action: 'pilot_mature', requestId: crypto.randomUUID(), payload: { payment_id: payment1.id },
  })
  assert.equal(deniedMaturity.status, 403)
  pass('non-pilot Staging cannot create or mature a pilot scenario through the admin Edge')

  console.log(`Passed ${checks} verify-net Staging HTTP checks.`)
}

main().catch(error => { console.error(error); process.exit(1) })
