// Disposable fictional report fixtures only; fixed Staging, no real transfers.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')
const assert = require('node:assert/strict')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')
const cfg = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/ziwei/staging.json'), 'utf8'))
assert.equal(cfg.project_ref, 'nxugldclbeeuhkwoyewg')
assert.equal(cfg.url, 'https://nxugldclbeeuhkwoyewg.supabase.co')
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const db = createClient(cfg.url, cfg.service_role, options)
let count = 0
function pass(label) { console.log('ok ' + (++count) + ' - ' + label) }
async function result(request) { const r = await request; if (r.error) throw new Error(r.error.message); return r.data }
async function api(action, payload, token) {
  const response = await fetch(cfg.url + '/functions/v1/affiliate', { method: 'POST', headers: {
    apikey: cfg.anon, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}),
  }, body: JSON.stringify({ action, ...payload }) })
  return { status: response.status, data: await response.json() }
}
async function run() {
  const tag = crypto.randomBytes(8).toString('hex')
  async function user(kind, needsSession = false) {
    const email = 'reports-' + kind + '-' + tag + '@example.com'
    const password = crypto.randomBytes(24).toString('base64url')
    const data = await result(db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: 'Report ' + kind + ' ' + tag } }))
    const fixture = { id: data.user.id, email }
    if (needsSession) {
      const signed = await result(createClient(cfg.url, cfg.anon, options).auth.signInWithPassword({ email, password }))
      fixture.token = signed.session.access_token
    }
    return fixture
  }
  const admin = await user('admin', true)
  const a = await user('a', true)
  const b = await user('b', true)
  const outsider = await user('outsider', true)
  await result(db.from('profiles').update({ role: 'admin' }).eq('id', admin.id))
  const finance = (action, payload = {}, actor = admin.id) => result(db.rpc('affiliate_finance', { p_actor_id: actor, p_action: action, p_payload: payload }))
  async function partner(owner, kind) {
    const id = crypto.randomUUID()
    const code = 'RPT_' + kind + '_' + tag.toUpperCase()
    await result(db.from('affiliate_partners').insert({ id, user_id: owner.id, code, status: 'active' }))
    await result(db.from('affiliate_rules').insert({ partner_id: id, first_bps: 4000, repeat_bps: 4000, mode: 'lifetime', effective_at: new Date(Date.now() - 100 * 86400000).toISOString(), created_by: admin.id }))
    const customer = await user('customer_' + kind)
    await result(db.from('affiliate_attributions').insert({ user_id: customer.id, partner_id: id, code_snapshot: code, source: 'link' }))
    const paymentId = crypto.randomUUID()
    await result(db.from('payment_logs').insert({ id: paymentId, user_id: customer.id, package_id: 'report-simulation', amount: 100, credits: 10, provider: 'dodo', environment: 'test_mode', currency: 'USD', status: 'completed', fulfillment_status: 'fulfilled', provider_payment_id: 'synthetic_report_' + kind + '_' + tag, provider_amount: 100, provider_currency: 'USD', credited_at: new Date(Date.now() - 40 * 86400000).toISOString() }))
    await finance('verify_net', { payment_id: paymentId, currency: 'USD', gross_minor: 10000, tax_minor: 0, payment_fee_minor: 1000, fx_fee_minor: 0, evidence: 'SIMULATION: report fixture net', simulation: true })
    const overview = await finance('create_batch', { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', partner_id: id, currency: 'USD', min_amount: 0, simulation: true })
    return { id, paymentId, batch: overview.batches.find(row => row.partner_id === id && row.status === 'draft') }
  }
  const pa = await partner(a, 'A')
  const pb = await partner(b, 'B')
  assert.equal((await api('batch_detail', { batch_id: pa.batch.id })).status, 401)
  assert.equal((await api('batch_detail', { batch_id: pa.batch.id, p_actor_id: admin.id }, outsider.token)).status, 403)
  assert.equal((await api('batch_detail', { batch_id: pa.batch.id }, b.token)).status, 403)
  pass('anonymous, ordinary and cross-partner requests cannot read a batch')

  const initial = await api('batch_detail', { batch_id: pa.batch.id }, admin.token)
  assert.equal(initial.status, 200)
  assert.equal(initial.data.composition_complete, true)
  assert.equal(initial.data.batch.amount_minor, '3600')
  assert.equal(initial.data.items.length, 1)
  assert.equal(initial.data.items[0].delta_minor, '3600')
  assert.equal(initial.data.items[0].payment_id, pa.paymentId)
  assert.equal(initial.data.items[0].rule_snapshot.rate_bps, 4000)
  assert.ok(!JSON.stringify(initial.data).includes('SIMULATION: report fixture net'))
  const own = await api('batch_detail', { batch_id: pa.batch.id }, a.token)
  assert.equal(own.status, 200)
  assert.deepEqual(own.data.items, initial.data.items)
  pass('administrator and owner read exact minor-unit strings and immutable rule snapshots')

  const reviewer = await user('reviewer')
  await result(db.from('profiles').update({ role: 'admin' }).eq('id', reviewer.id))
  const { review_digest: expected_digest } = (await finance('admin_overview', {}, reviewer.id)).batches.find(row => row.id === pa.batch.id)
  await finance('batch_status', { batch_id: pa.batch.id, expected_digest, status: 'failed', receipt_reference: 'SIMULATION: cancelled before external transfer' }, reviewer.id)
  assert.equal((await result(db.from('affiliate_ledger').select('id').eq('batch_id', pa.batch.id))).length, 0)
  const after = await api('batch_detail', { batch_id: pa.batch.id }, a.token)
  assert.equal(after.data.batch.status, 'failed')
  assert.equal(after.data.composition_complete, true)
  assert.deepEqual(after.data.items, initial.data.items)
  await finance('create_batch', { cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit', partner_id: pa.id, currency: 'USD', min_amount: 0, simulation: true })
  assert.deepEqual((await api('batch_detail', { batch_id: pa.batch.id }, a.token)).data.items, initial.data.items)
  pass('failed batch release and new reservation preserve the original historical composition')

  const legacy = crypto.randomUUID()
  await result(db.from('affiliate_batches').insert({ id: legacy, partner_id: pa.id, currency: 'USD', amount_minor: 123, status: 'failed', simulation: true, created_by: admin.id }))
  const incomplete = await api('batch_detail', { batch_id: legacy }, a.token)
  assert.equal(incomplete.status, 200)
  assert.equal(incomplete.data.composition_complete, false)
  assert.deepEqual(incomplete.data.items, [])
  const foreign = await api('batch_detail', { batch_id: pb.batch.id }, admin.token)
  await result(db.from('affiliate_batch_items').insert({ batch_id: legacy, ledger_id: foreign.data.items[0].ledger_id }))
  const polluted = await api('batch_detail', { batch_id: legacy }, a.token)
  assert.equal(polluted.data.composition_complete, false)
  assert.deepEqual(polluted.data.items, [])
  assert.equal(JSON.stringify(polluted.data).includes(pb.paymentId), false)
  pass('missing or foreign historical composition stays incomplete without exposing another partner')

  assert.equal((await api('admin_users', { search: tag }, a.token)).status, 403)
  assert.equal((await api('admin_users', { search: 'ab' }, admin.token)).status, 400)
  const users = await api('admin_users', { search: '  ' + tag + '  ' }, admin.token)
  assert.equal(users.status, 200)
  assert.ok(users.data.users.some(row => row.id === a.id))
  assert.ok(users.data.users.length <= 20)
  assert.ok(users.data.users.every(row => Object.keys(row).every(key => ['id', 'email', 'full_name'].includes(key))))
  const wildcard = await api('admin_users', { search: '%__' }, admin.token)
  assert.equal(wildcard.status, 200)
  assert.deepEqual(wildcard.data.users, [])
  pass('only current administrators search bounded literal email/name results')

  await result(db.from('profiles').update({ role: 'user' }).eq('id', admin.id))
  assert.equal((await api('admin_users', { search: tag }, admin.token)).status, 403)
  assert.equal((await api('batch_detail', { batch_id: pa.batch.id }, admin.token)).status, 403)
  pass('role revocation takes effect with an already issued session token')
  console.log('Passed ' + count + ' hosted report/authorization checks; all settlements remain simulated.')
}
run().catch(error => { console.error(error.message); process.exitCode = 1 })
