// Disposable authenticated fixtures. The only hosted target is Ziwei Staging.
const assert = require('node:assert/strict')
const { randomUUID, randomBytes } = require('node:crypto')
const { execFileSync } = require('node:child_process')
const { homedir } = require('node:os')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')
const cfg = require(homedir() + '/.config/ziwei/staging.json')
const project = 'nxugldclbeeuhkwoyewg'
assert.equal(cfg.project_ref, project)
assert.equal(cfg.url, 'https://' + project + '.supabase.co')
const options = { auth: { persistSession: false } }
const db = createClient(cfg.url, cfg.service_role, options)

async function ok(query) {
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return data
}

async function account(admin) {
  const email = 'rehearsal-' + randomUUID() + '@example.invalid'
  const password = randomBytes(24).toString('base64url')
  const { user } = await ok(db.auth.admin.createUser({ email, password, email_confirm: true }))
  if (admin) await ok(db.from('profiles').update({ role: 'admin' }).eq('id', user.id))
  const { session } = await ok(createClient(cfg.url, cfg.anon, options).auth.signInWithPassword({ email, password }))
  return { id: user.id, token: session.access_token }
}

function sql(statement) {
  execFileSync('supabase', ['db', 'query', '--linked', '--project-ref', project, '--yes', statement], { stdio: ['ignore', 'ignore', 'inherit'] })
}

async function command(account, action, payload = {}, status = 200, requestId = randomUUID()) {
  const response = await fetch(cfg.url + '/functions/v1/affiliate-rehearsal', {
    method: 'POST',
    headers: { apikey: cfg.anon, authorization: 'Bearer ' + account.token, 'content-type': 'application/json' },
    body: JSON.stringify({ action, requestId, payload }),
    signal: AbortSignal.timeout(20_000),
  })
  const data = await response.json()
  assert.equal(response.status, status, JSON.stringify(data))
  return data
}

async function main() {
  const maker = await account(true)
  const reviewer = await account(true)
  const outsider = await account(true)
  const memberWithoutRole = await account(false)
  const workspace = randomUUID()
  sql(`INSERT INTO private.affiliate_rehearsal_members VALUES
    ('${maker.id}','${workspace}'),('${reviewer.id}','${workspace}'),
    ('${outsider.id}','${randomUUID()}'),('${memberWithoutRole.id}','${workspace}')`)
  try {
    const key = randomUUID()
    const { data: run } = await command(maker, 'create', { mode: 'dual' }, 200, key)
    const target = { id: run.id }
    assert.equal((await command(maker, 'create', { mode: 'dual' }, 200, key)).category, 'replayed')
    await command(maker, 'create', { mode: 'solo' }, 409, key)
    await command(outsider, 'mature', target, 403)
    await command(memberWithoutRole, 'list', {}, 403)
    assert.deepEqual((await command(outsider, 'list')).data, [])
    await command(maker, 'mature', target)
    await command(maker, 'draft', target)
    assert.equal((await command(maker, 'approve', target, 403)).error.code, 'INDEPENDENT_REVIEW_REQUIRED')
    await command(reviewer, 'approve', target)
    const attemptKey = randomUUID()
    const attempts = await Promise.all([
      command(maker, 'pay_unknown', target, 200, attemptKey),
      command(maker, 'pay_unknown', target, 200, attemptKey),
    ])
    assert.deepEqual(attempts.map(result => result.category).sort(), ['applied', 'replayed'])
    const unknown = attempts[0].data
    assert.equal(unknown.status, 'unknown')
    assert.equal(unknown.receipt, null)
    await command(maker, 'pay', target, 409)
    const { data: paid } = await command(reviewer, 'reconcile', target)
    assert.deepEqual(paid.receipt, { reference: unknown.attempt_id, currency: 'USD', amount_minor: 3600 })
    const { data: reversed } = await command(reviewer, 'refund', target)
    assert.equal(reversed.reversal_minor, 1800)
    assert.equal(reversed.batch_minor, 3600)

    const { data: solo } = await command(maker, 'create', { mode: 'solo' })
    for (const action of ['refund', 'mature', 'draft', 'approve']) await command(maker, action, { id: solo.id })
    const { data: soloPaid } = await command(maker, 'pay', { id: solo.id })
    assert.equal(soloPaid.reviewer_id, maker.id)
    assert.equal(soloPaid.receipt.amount_minor, 1800)
    const retained = (await command(reviewer, 'list')).data
    assert.equal(retained.length, 2)
    assert(retained.every(item => item.status === 'paid'))
    for (const fixture of [run, solo]) {
      for (const [table, id] of [['payment_logs', fixture.order_id], ['affiliate_partners', fixture.partner_id],
        ['affiliate_batches', fixture.id], ['profiles', fixture.customer_id]]) {
        assert.deepEqual(await ok(db.from(table).select('id').eq('id', id)), [])
      }
    }
    await ok(db.from('profiles').update({ role: 'user' }).eq('id', reviewer.id))
    await command(reviewer, 'list', {}, 403)
    console.log('PASS hosted dual and solo, role and workspace isolation, one attempt, receipts, refund reversal and retained runs')
  } finally {
    sql(`DELETE FROM private.affiliate_rehearsal_members WHERE actor_id IN
      ('${maker.id}','${reviewer.id}','${outsider.id}','${memberWithoutRole.id}')`)
    await ok(db.from('profiles').update({ role: 'user' }).in('id', [maker.id, reviewer.id, outsider.id]))
  }
}

main().catch(error => { console.error(error.message); process.exit(1) })
