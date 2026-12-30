// Concurrent finance checks against the named isolated Staging project only.
// Creates fictional fixtures; no provider API call or actual money transfer occurs.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')
const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/ziwei/staging.json'), 'utf8'))
assert.equal(cfg.project_ref, 'nxugldclbeeuhkwoyewg')
assert.equal(cfg.url, 'https://nxugldclbeeuhkwoyewg.supabase.co')
const db = createClient(cfg.url, cfg.service_role, { auth: { persistSession: false, autoRefreshToken: false } })
const tag = crypto.randomBytes(6).toString('hex')
let checks = 0
function pass(name) { console.log(`ok ${++checks} - ${name}`) }
async function result(query) { const r = await query; if (r.error) throw new Error(r.error.message); return r.data }
async function user(kind) {
  const r = await db.auth.admin.createUser({ email: `finance-${kind}-${tag}@example.com`, password: crypto.randomBytes(24).toString('base64url'), email_confirm: true })
  if (r.error) throw r.error
  return r.data.user.id
}
async function run() {
  const [admin, owner, customer, other] = await Promise.all(['admin', 'partner', 'customer', 'other'].map(user))
  await result(db.from('profiles').update({ role: 'admin' }).eq('id', admin))
  const partner = crypto.randomUUID()
  await result(db.from('affiliate_partners').insert({ id: partner, user_id: owner, code: `F_${tag.toUpperCase()}`, status: 'active' }))
  await result(db.from('affiliate_attributions').insert({ user_id: customer, partner_id: partner, code_snapshot: `F_${tag.toUpperCase()}`, source: 'link' }))
  await result(db.from('affiliate_rules').insert({ partner_id: partner, first_bps: 4000, repeat_bps: 2000, mode: 'lifetime', effective_at: new Date(Date.now() - 100 * 86400000).toISOString(), created_by: admin }))
  const finance = (action, payload = {}, actor = admin) => db.rpc('affiliate_finance', { p_actor_id: actor, p_action: action, p_payload: payload })
  const at = new Date(Date.now() - 40 * 86400000).toISOString()
  const ids = [crypto.randomUUID(), crypto.randomUUID()]
  // Identical paid timestamps and genuinely concurrent connections must never yield two first orders.
  const inserted = await Promise.all(ids.map((id, i) => db.from('payment_logs').insert({ id, user_id: customer, package_id: 'finance-simulation', amount: 100, credits: 10, status: 'completed', provider: 'dodo', environment: 'test_mode', currency: 'USD', provider_payment_id: `sim_concurrent_${tag}_${i}`, provider_amount: 100, provider_currency: 'USD', fulfillment_status: 'fulfilled', credited_at: at })))
  for (const r of inserted) if (r.error) throw new Error(r.error.message)
  const commissions = await result(db.from('affiliate_commissions').select('*').in('payment_id', ids))
  assert.equal(commissions.length, 2)
  assert.equal(commissions.filter(c => c.rule_snapshot.first_order).length, 1)
  pass('concurrent identical-time payments generate exactly one first-order snapshot')
  await Promise.all(ids.map(id => result(finance('verify_net', { payment_id: id, currency: 'USD', gross_minor: 10000, tax_minor: 0, payment_fee_minor: 1000, fx_fee_minor: 0, evidence: 'SIMULATION: concurrent test fee evidence', simulation: true }))))
  const batches = await Promise.all([1, 2].map(() => finance('create_batch', { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', partner_id: partner, currency: 'USD', min_amount: 0, simulation: true })))
  assert.equal(batches.filter(x => !x.error).length, 1)
  assert.equal(batches.filter(x => x.error).length, 1)
  const firstBatch = (await result(db.from('affiliate_batches').select('*').eq('partner_id', partner)))[0]
  assert.equal(firstBatch.amount_minor, 5400)
  const items = await result(db.from('affiliate_batch_items').select('*').eq('batch_id', firstBatch.id))
  assert.equal(items.length, 2)
  pass('concurrent batch requests reserve the eligible balance only once')
  const reviewer = await user('reviewer')
  await result(db.from('profiles').update({ role: 'admin' }).eq('id', reviewer))
  const { review_digest: expected_digest } = (await result(finance('admin_overview', {}, reviewer))).batches.find(row => row.id === firstBatch.id)
  await result(finance('batch_status', { batch_id: firstBatch.id, expected_digest, status: 'approved' }, reviewer))
  await result(finance('batch_status', { batch_id: firstBatch.id, expected_digest, status: 'submitted' }))
  await result(finance('batch_status', { batch_id: firstBatch.id, status: 'unknown' }))
  assert.ok((await finance('batch_status', { batch_id: firstBatch.id, status: 'failed' })).error)
  assert.equal((await result(db.from('affiliate_ledger').select('id').eq('batch_id', firstBatch.id))).length, 2)
  pass('unknown payment result cannot release funds without confirmed failure evidence')
  await result(finance('batch_status', { batch_id: firstBatch.id, status: 'failed', receipt_reference: 'SIMULATION: confirmed external failure' }))
  assert.equal((await result(db.from('affiliate_ledger').select('id').eq('batch_id', firstBatch.id))).length, 0)
  assert.equal((await result(db.from('affiliate_batch_items').select('*').eq('batch_id', firstBatch.id))).length, 2)
  pass('confirmed failure releases funds but preserves historical batch composition')
  const replay = await result(finance('create_batch', { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', min_amount: 0, partner_id: partner, currency: 'USD', simulation: true }))
  const secondBatch = replay.batches.find(b => b.partner_id === partner && b.status === 'draft')
  assert.equal(secondBatch.amount_minor, 5400)
  pass('released balance can form a fresh independently audited batch')
  assert.ok((await finance('admin_overview', {}, other)).error)
  const own = await result(finance('partner_overview', {}, owner))
  assert.equal(own.commissions.length, 2)
  assert.ok(own.commissions.every(c => c.partner_id === partner && !Object.hasOwn(c, 'evidence')))
  assert.equal(own.settings.payoutsEnabled, false)
  pass('finance authority and private evidence boundaries remain enforced')
  console.log(`Passed ${checks} Staging finance checks. All entries and receipts are simulations.`)
}
run().catch(error => { console.error(error.message); process.exitCode = 1 })
