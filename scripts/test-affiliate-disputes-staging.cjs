// Signed synthetic dispute delivery only; fixed isolated Staging, no Dodo API or money transfer.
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
let checks = 0
function pass(label) { console.log('ok ' + (++checks) + ' - ' + label) }
async function result(request) { const response = await request; if (response.error) throw new Error(response.error.message); return response.data }
async function finance(action, payload = {}) {
  return result(db.rpc('affiliate_finance', { p_actor_id: cfg.fixtures.owner.id, p_action: action, p_payload: payload }))
}
async function deliver(type, data, occurredAt, id = crypto.randomUUID()) {
  const body = JSON.stringify({ type, data, ...(occurredAt ? { timestamp: occurredAt } : {}) })
  const timestamp = String(Math.floor(Date.now() / 1000))
  const key = Buffer.from(cfg.synthetic_webhook_key.replace(/^whsec_/, ''), 'base64')
  const signature = crypto.createHmac('sha256', key).update(id + '.' + timestamp + '.' + body).digest('base64')
  const response = await fetch(cfg.url + '/functions/v1/payment-webhook', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'webhook-id': id, 'webhook-timestamp': timestamp, 'webhook-signature': 'v1,' + signature }, body,
  })
  assert.equal(response.status, 200, 'signed dispute must be durably recorded')
  return result(db.from('affiliate_provider_events').select('*').eq('webhook_id', id).single())
}
const at = offset => new Date(Date.now() - 120000 + offset).toISOString()
async function run() {
  const tag = crypto.randomBytes(8).toString('hex')
  async function user(kind) {
    const data = await result(db.auth.admin.createUser({ email: 'disputes-' + kind + '-' + tag + '@example.com', password: crypto.randomBytes(24).toString('base64url'), email_confirm: true }))
    return data.user.id
  }
  const owner = await user('partner')
  const customer = await user('customer')
  const partner = crypto.randomUUID()
  await result(db.from('affiliate_partners').insert({ id: partner, user_id: owner, code: 'DSP_' + tag.toUpperCase(), status: 'active' }))
  await result(db.from('affiliate_attributions').insert({ user_id: customer, partner_id: partner, code_snapshot: 'DSP_' + tag.toUpperCase(), source: 'link' }))
  await result(db.from('affiliate_rules').insert({ partner_id: partner, first_bps: 4000, repeat_bps: 4000, mode: 'lifetime', effective_at: new Date(Date.now() - 100 * 86400000).toISOString(), created_by: cfg.fixtures.owner.id }))
  async function payment(kind) {
    const id = crypto.randomUUID()
    const provider = 'synthetic_dispute_' + kind + '_' + tag
    await result(db.from('payment_logs').insert({ id, user_id: customer, package_id: 'dispute-simulation', amount: 100, credits: 10, status: 'completed', provider: 'dodo', environment: 'test_mode', currency: 'USD', provider_payment_id: provider, provider_amount: 100, provider_currency: 'USD', fulfillment_status: 'fulfilled', credited_at: new Date(Date.now() - 40 * 86400000).toISOString() }))
    await finance('verify_net', { payment_id: id, currency: 'USD', gross_minor: 10000, tax_minor: 0, payment_fee_minor: 1000, fx_fee_minor: 0, evidence: 'SYNTHETIC: verified net fixture', simulation: true })
    const commission = await result(db.from('affiliate_commissions').select('*').eq('payment_id', id).single())
    return { id, provider, commission }
  }
  const state = async p => (await result(db.from('affiliate_commissions').select('state,reversed_minor').eq('payment_id', p.id).single()))
  const review = (e, amount = 0) => finance('review_event', { event_id: e.id, simulation: true, evidence: 'SYNTHETIC: dispute review evidence', cumulative_refunded_gross_minor: amount })
  const won = await payment('won')
  const dispute = { payment_id: won.provider, dispute_id: 'synthetic_won_' + tag, amount: 5000, currency: 'USD' }
  const terminalAt = at(30000)
  const terminal = await deliver('dispute.won', dispute, terminalAt)
  await review(terminal)
  assert.equal((await state(won)).state, 'verified')
  const early = await deliver('dispute.opened', dispute, at(0))
  assert.equal(early.resolved, true, 'an earlier open delivery must inherit the reviewed terminal')
  assert.equal((await state(won)).state, 'verified')
  pass('reviewed won state survives a late delivery of an earlier open event')
  const replay = await deliver('dispute.won', dispute, terminalAt)
  assert.equal(replay.resolved, true)
  assert.equal((await state(won)).reversed_minor, 0)
  pass('same terminal fact with a new delivery ID is idempotent')

  const later = await deliver('dispute.challenged', dispute, at(60000))
  assert.equal(later.resolved, false)
  assert.equal((await state(won)).state, 'held')
  await review(terminal)
  assert.equal((await state(won)).state, 'held')
  pass('a newer nonterminal event cannot be dismissed by re-reviewing an older terminal')

  const other = await payment('cross')
  const cross = await deliver('dispute.lost', { ...dispute, payment_id: other.provider }, at(90000))
  assert.equal(cross.fact_conflict, true)
  assert.equal((await state(won)).state, 'held')
  assert.equal((await state(other)).state, 'held')
  await assert.rejects(review(cross, 5000))
  pass('one dispute identity cannot cross orders or resolve another order')

  const lost = await payment('lost')
  const lossData = { payment_id: lost.provider, dispute_id: 'synthetic_lost_' + tag, amount: 5000, currency: 'USD' }
  const loss = await deliver('dispute.lost', lossData, at(30000))
  for (const amount of [0, 2500]) await assert.rejects(review(loss, amount))
  assert.equal((await state(lost)).reversed_minor, 0)
  await review(loss, 5000)
  assert.equal((await state(lost)).reversed_minor, 1800)
  assert.equal((await state(lost)).state, 'verified')
  const negative = await result(db.from('affiliate_ledger').select('delta_minor').eq('commission_id', lost.commission.id).eq('kind', 'refund'))
  assert.deepEqual(negative.map(row => row.delta_minor), [-1800])
  pass('pure dispute loss requires exact provider amount and appends one proportional reversal')

  const contradiction = await deliver('dispute.won', lossData, at(60000))
  assert.equal(contradiction.fact_conflict, true)
  await assert.rejects(review(contradiction))
  assert.equal((await state(lost)).state, 'held')
  pass('contradictory terminal outcomes stay held without silently undoing history')

  const unknown = await payment('unknown')
  const missingTime = await deliver('dispute.won', { payment_id: unknown.provider, dispute_id: 'synthetic_unknown_' + tag, amount: 5000, currency: 'USD' }, null)
  assert.equal(missingTime.occurred_at, null)
  await assert.rejects(review(missingTime))
  assert.equal((await state(unknown)).state, 'held')
  pass('delivery header time never substitutes for missing provider occurrence time')
  for (const [label, timestamp] of [['no_zone', '2026-10-30T10:00:00'], ['invalid_day', '2026-02-30T10:00:00Z']]) {
    const malformed = await deliver('dispute.won', { payment_id: unknown.provider, dispute_id: 'synthetic_' + label + '_' + tag, amount: 5000, currency: 'USD' }, timestamp)
    assert.equal(malformed.occurred_at, null)
    await assert.rejects(review(malformed))
  }
  pass('timezone-less and impossible calendar timestamps remain unknown and held')

  const wrongResource = await deliver('dispute.won', { payment_id: unknown.provider, refund_id: 'synthetic_wrong_kind_' + tag, amount: 5000, currency: 'USD' }, at(30000))
  assert.equal(wrongResource.provider_event_id, null)
  await assert.rejects(review(wrongResource))
  pass('a refund ID cannot stand in for a missing dispute ID')
  const overview = await finance('admin_overview')
  assert.equal(overview.settings.payoutsEnabled, false)
  pass('real payouts remain disabled throughout signed dispute simulations')
  console.log('Passed ' + checks + ' signed Staging dispute checks; no real provider calls or transfers.')
}
run().catch(error => { console.error(error.message); process.exitCode = 1 })
