// Real HTTP/API checks against disposable staging fixtures. Never accepts a URL argument.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')
const file = path.join(os.homedir(), '.config/ziwei/staging.json')
const cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
assert.equal(cfg.project_ref, 'nxugldclbeeuhkwoyewg')
assert.equal(cfg.url, 'https://nxugldclbeeuhkwoyewg.supabase.co')
const admin = createClient(cfg.url, cfg.service_role, { auth: { persistSession: false, autoRefreshToken: false } })
let checks = 0
function ok(name) { console.log(`ok ${++checks} - ${name}`) }
async function call(action, payload = {}, token) {
  const response = await fetch(`${cfg.url}/functions/v1/affiliate`, {
    method: 'POST', headers: { apikey: cfg.anon, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(action === 'admin_upsert' ? { action, requestId: crypto.randomUUID(), payload } : { action, ...payload }),
  })
  return { status: response.status, data: await response.json() }
}
async function createUser(name, metadata = {}) {
  const password = crypto.randomBytes(24).toString('base64url')
  const email = `affiliate-${name}-${crypto.randomUUID()}@example.com`
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: metadata })
  if (error) throw error
  return { id: data.user.id, email, password }
}
async function login(user) {
  const client = createClient(cfg.url, cfg.anon, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await client.auth.signInWithPassword({ email: user.email, password: user.password })
  if (error) throw error
  return { client, token: data.session.access_token }
}
async function run() {
  const owner = await createUser('admin')
  const a = await createUser('partner-a')
  const b = await createUser('partner-b')
  const old = await createUser('old')
  const { error: roleError } = await admin.from('profiles').update({ role: 'admin' }).eq('id', owner.id)
  if (roleError) throw roleError
  const sessions = { owner: await login(owner), a: await login(a), b: await login(b), old: await login(old) }
  const codeA = 'A_' + crypto.randomBytes(6).toString('hex').toUpperCase()
  const codeB = 'B_' + crypto.randomBytes(6).toString('hex').toUpperCase()
  assert.equal((await call('me')).status, 401)
  assert.equal((await call('admin_list', {}, sessions.old.token)).status, 403)
  ok('anonymous and ordinary user denied privileged actions')
  const pa = await call('admin_upsert', { user_id: a.id, code: codeA, status: 'active' }, sessions.owner.token)
  const pb = await call('admin_upsert', { user_id: b.id, code: codeB, status: 'active' }, sessions.owner.token)
  assert.equal(pa.status, 200); assert.equal(pb.status, 200)
  const paRead = await call('me', {}, sessions.a.token); const pbRead = await call('me', {}, sessions.b.token)
  assert.equal(paRead.status, 200); assert.equal(pbRead.status, 200)
  const me = await call('me', { p_actor_id: owner.id }, sessions.a.token)
  assert.equal(me.data.partner.user_id, a.id)
  assert.equal(me.data.payoutsEnabled, false)
  ok('verified caller controls identity; client-supplied actor ignored')
  const candidate = await call('validate_candidate', { code: codeA })
  assert.equal(candidate.status, 200); assert.ok(candidate.data.token)
  assert.ok(Date.parse(candidate.data.expires_at) > Date.now() + 29 * 86400000)
  const invalid = await call('validate_candidate', { code: 'NOT_A_REAL_PARTNER' })
  assert.equal(invalid.data.token, null)
  ok('server validates active code and issues a 30-day candidate')
  const intent = await call('prepare_signup', { candidate_token: candidate.data.token, manual_code: codeB })
  const invitation = await admin.rpc('generate_invite_code', { p_user_id: a.id })
  if (invitation.error) throw invitation.error
  const customer = await createUser('new', { affiliate_intent: intent.data.intent_token, invite_code: invitation.data })
  const { data: attribution, error: attributionError } = await admin.from('affiliate_attributions').select('*').eq('user_id', customer.id).single()
  if (attributionError) throw attributionError
  assert.equal(attribution.partner_id, pbRead.data.partner.id); assert.equal(attribution.source, 'manual')
  ok('email signup consumes verified intent and manual code overrides link')
  const profile = await admin.from('profiles').select('invited_by').eq('id', customer.id).single()
  assert.equal(profile.data.invited_by, a.id)
  ok('cash attribution and credit inviter coexist independently')
  const oldIntent = await call('prepare_signup', { candidate_token: candidate.data.token })
  const denied = await call('bind_signup', { intent_token: oldIntent.data.intent_token }, sessions.old.token)
  assert.equal(denied.data.bound, false); assert.equal(denied.data.reason, 'existing_user')
  ok('existing accounts cannot bind using a new signup intent')
  const oauthIntent = await call('prepare_signup', { candidate_token: candidate.data.token })
  const oauth = await createUser('oauth-shape')
  const oauthSession = await login(oauth)
  const bound = await call('bind_signup', { intent_token: oauthIntent.data.intent_token }, oauthSession.token)
  assert.equal(bound.data.bound, true)
  const replacementIntent = await call('prepare_signup', { manual_code: codeB })
  await call('bind_signup', { intent_token: replacementIntent.data.intent_token }, oauthSession.token)
  assert.equal((await admin.from('affiliate_attributions').select('partner_id').eq('user_id', oauth.id).single()).data.partner_id, paRead.data.partner.id)
  ok('post-auth new-user binding works and existing attribution never changes')
  const { data: directRows, error: directError } = await sessions.a.client.from('affiliate_partners').select('*')
  assert.equal(directError, null); assert.equal(directRows.length, 1); assert.equal(directRows[0].user_id, a.id)
  assert.ok((await sessions.a.client.from('affiliate_attributions').select('*')).error)
  assert.ok((await sessions.a.client.rpc('affiliate_identity', { p_actor_id: owner.id, p_action: 'admin_list', p_payload: {} })).error)
  assert.ok((await sessions.a.client.from('profiles').update({ role: 'admin', credits: 999999 }).eq('id', a.id)).error)
  ok('real authenticated API enforces RLS and blocks RPC/profile escalation')
  await call('admin_upsert', { user_id: a.id, code: codeA, status: 'suspended' }, sessions.owner.token)
  assert.equal((await call('validate_candidate', { code: codeA })).data.token, null)
  assert.equal((await call('me', {}, sessions.a.token)).data.partner.status, 'suspended')
  ok('status changes take effect with an existing access token')
  // Preserve only these fictional identities for browser acceptance; never log passwords.
  cfg.fixtures = { owner, a, b, old, customer, oauth, codeA, codeB, partnerA: paRead.data.partner.id, partnerB: pbRead.data.partner.id }
  fs.writeFileSync(file, JSON.stringify(cfg), { mode: 0o600 })
  console.log(`Passed ${checks} staging HTTP/API checks; fictional credentials retained privately for browser QA.`)
}
run().catch(error => { console.error(error.message); process.exitCode = 1 })
