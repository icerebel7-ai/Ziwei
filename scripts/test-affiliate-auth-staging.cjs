// Real hosted Auth OTP verification with fictional identities; never sends email.
// Credentials and OTPs stay in process memory and are not printed or persisted.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')
const { createClient } = require('../nextjs/node_modules/@supabase/supabase-js')

const PROJECT = 'nxugldclbeeuhkwoyewg'
const URL = `https://${PROJECT}.supabase.co`
const config = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/ziwei/staging.json'), 'utf8'))
if (config.project_ref !== PROJECT || config.url !== URL || !config.anon || !config.service_role) {
  throw new Error('Refusing Auth test: the isolated Staging project is required')
}
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const service = createClient(URL, config.service_role, options)
const anonymous = () => createClient(URL, config.anon, options)
let count = 0
function check(condition, name) {
  if (!condition) throw new Error(name)
  console.log(`ok ${++count} - ${name}`)
}
function requireData(result, name) {
  if (result.error || !result.data) throw new Error(name)
  return result.data
}
async function operation(action, payload = {}, token) {
  const response = await fetch(`${URL}/functions/v1/affiliate`, {
    method: 'POST',
    headers: { apikey: config.anon, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(action === 'admin_upsert' ? { action, requestId: crypto.randomUUID(), payload } : { action, ...payload }),
  })
  if (!response.ok) throw new Error('Staging affiliate fixture operation failed')
  return response.json()
}
async function user(kind) {
  const email = `auth-otp-${kind}-${crypto.randomUUID()}@example.com`
  const password = crypto.randomBytes(24).toString('base64url')
  const data = requireData(await service.auth.admin.createUser({ email, password, email_confirm: true }), 'Could not create fictional Auth fixture')
  return { id: data.user.id, email, password }
}
async function run() {
  const owner = await user('admin')
  const partner = await user('partner')
  const inviter = await user('inviter')
  const old = await user('existing')
  const role = await service.from('profiles').update({ role: 'admin' }).eq('id', owner.id)
  if (role.error) throw new Error('Could not prepare isolated administrator')
  const ownerLogin = requireData(await anonymous().auth.signInWithPassword({ email: owner.email, password: owner.password }), 'Could not authenticate fixture administrator')
  const code = `OTP_${crypto.randomBytes(6).toString('hex').toUpperCase()}`
  await operation('admin_upsert', { user_id: partner.id, code, status: 'active' }, ownerLogin.session.access_token)
  const savedPartner = requireData(await service.from('affiliate_partners').select('id').eq('user_id', partner.id).single(), 'Could not read saved partner')
  const candidate = await operation('validate_candidate', { code })
  const intent = await operation('prepare_signup', { candidate_token: candidate.token })
  const invitation = requireData(await service.rpc('generate_invite_code', { p_user_id: inviter.id }), 'Could not prepare independent invitation code')
  const email = `auth-otp-new-${crypto.randomUUID()}@example.com`
  const password = crypto.randomBytes(24).toString('base64url')
  // generateLink returns an OTP for custom delivery; this test deliberately does not deliver it.
  const generated = requireData(await service.auth.admin.generateLink({
    type: 'signup', email, password,
    options: { data: { affiliate_intent: intent.intent_token, invite_code: invitation } },
  }), 'Could not generate fictional signup OTP')
  const otp = generated.properties?.email_otp
  check(typeof otp === 'string' && /^(?:[0-9]{6}|[0-9]{8})$/.test(otp) && generated.user && !generated.user.email_confirmed_at,
    'hosted Auth generates an unconfirmed signup and six- or eight-digit OTP without mail delivery')

  const initial = requireData(await service.from('profiles').select('credits,invited_by').eq('id', generated.user.id).single(), 'Could not inspect initial signup state')
  const attribution = requireData(await service.from('affiliate_attributions').select('partner_id,source').eq('user_id', generated.user.id).single(), 'Cash attribution did not bind at signup')
  check(attribution.partner_id === savedPartner.id && attribution.source === 'link' && initial.invited_by === inviter.id && initial.credits === 0,
    'unconfirmed registration fixes cash attribution and independent points inviter without granting credits')

  const beforeLogin = await anonymous().auth.signInWithPassword({ email, password })
  check(Boolean(beforeLogin.error) && !beforeLogin.data.session, 'unconfirmed account cannot sign in with its password')
  const wrong = otp === '0'.repeat(otp.length) ? '1'.repeat(otp.length) : '0'.repeat(otp.length)
  const rejected = await anonymous().auth.verifyOtp({ email, token: wrong, type: 'signup' })
  check(Boolean(rejected.error) && !rejected.data.session, 'incorrect signup OTP cannot establish a session')

  const afterWrong = requireData(await service.auth.admin.getUserById(generated.user.id), 'Could not inspect verification gate')
  const wrongProfile = requireData(await service.from('profiles').select('credits').eq('id', generated.user.id).single(), 'Could not inspect unverified balance')
  check(!afterWrong.user.email_confirmed_at && wrongProfile.credits === 0, 'incorrect OTP leaves email unconfirmed and balance at zero')
  const client = anonymous()
  const verified = requireData(await client.auth.verifyOtp({ email, token: otp, type: 'signup' }), 'Correct signup OTP was rejected')
  check(Boolean(verified.session?.access_token) && verified.user?.id === generated.user.id && Boolean(verified.user?.email_confirmed_at),
    'correct signup OTP verifies the email and establishes the intended user session')
  const resolved = requireData(await client.auth.getUser(), 'Could not validate newly established session')
  check(resolved.user.id === generated.user.id, 'the new session is verified against hosted Auth')

  const replay = await anonymous().auth.verifyOtp({ email, token: otp, type: 'signup' })
  check(Boolean(replay.error) && !replay.data.session, 'a consumed signup OTP cannot establish a second session')

  const firstTrial = requireData(await client.rpc('claim_signup_trial'), 'Could not claim verified signup trial')
  const secondTrial = requireData(await client.rpc('claim_signup_trial'), 'Could not repeat idempotent signup trial')
  const lots = requireData(await service.from('credit_lots').select('id').eq('user_id', generated.user.id).eq('source_kind', 'signup_trial'), 'Could not inspect trial lots')
  const grants = requireData(await service.from('credit_ledger').select('id,delta').eq('user_id', generated.user.id).eq('idempotency_key', `signup-trial-grant:${generated.user.id}`), 'Could not inspect trial grants')
  const balance = requireData(await service.from('profiles').select('credits').eq('id', generated.user.id).single(), 'Could not inspect final balance')
  check(balance.credits === 10 && firstTrial === 10 && secondTrial === 10 && lots.length === 1 && grants.length === 1 && grants[0].delta === 10,
    'verified signup trial grants ten credits exactly once despite a repeated claim')

  const replayIntent = await operation('bind_signup', { intent_token: intent.intent_token }, verified.session.access_token)
  const unchanged = requireData(await service.from('affiliate_attributions').select('partner_id').eq('user_id', generated.user.id).single(), 'Could not inspect immutable signup attribution')
  check(replayIntent.reason === 'already_bound' && unchanged.partner_id === savedPartner.id,
    'post-verification intent retry preserves the registration-time cash attribution')

  const freshIntent = await operation('prepare_signup', { candidate_token: candidate.token })
  const oldLogin = requireData(await anonymous().auth.signInWithPassword({ email: old.email, password: old.password }), 'Could not authenticate existing fixture')
  const oldAttempt = await operation('bind_signup', { intent_token: freshIntent.intent_token }, oldLogin.session.access_token)
  const oldRows = requireData(await service.from('affiliate_attributions').select('user_id').eq('user_id', old.id), 'Could not inspect existing-account attribution')
  check(oldAttempt.bound === false && oldAttempt.reason === 'existing_user' && oldRows.length === 0,
    'an existing account cannot acquire attribution from a newly issued signup intent')

  console.log(`Passed ${count} hosted Auth OTP checks; no email sent, no credentials logged or saved.`)
}
run().catch(error => {
  // Only our fixed operation/assertion labels are exposed. Never dump SDK responses.
  console.error(`Hosted Auth OTP test failed: ${error instanceof Error ? error.message : 'unknown failure'}`)
  process.exitCode = 1
})
