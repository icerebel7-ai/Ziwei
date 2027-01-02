// Isolated PostgreSQL and loopback HTTP contract test. See the pilot validation record.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const requireRepo = createRequire(import.meta.url)
const ts = requireRepo('../nextjs/node_modules/typescript')
const localApi = process.env.ZIWEI_PILOT_LOCAL_API
const dockerHost = 'unix://' + resolve(homedir(), '.colima/ziwei-pilot-acceptance/docker.sock')
const dbContainer = 'supabase_db_ziwei-pilot-acceptance'
if (localApi) {
  assert.equal(localApi, 'http://127.0.0.1:55321')
  assert.equal(process.env.DOCKER_HOST, dockerHost)
  assert(process.env.ZIWEI_PILOT_LOCAL_SERVICE_KEY && process.env.ZIWEI_PILOT_LOCAL_ANON_KEY)
}

function localSql(sql) {
  return execFileSync('docker', ['exec', '-i', '-e', 'PGOPTIONS=-c search_path=public,extensions', dbContainer, 'psql', '-X', '-qAt', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'], {
    input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
  })
}

async function openDatabase() {
  if (localApi) {
    assert.equal(localSql("SELECT to_regclass('public.profiles') IS NULL;").trim(), 't', 'Local fixture must use a fresh database.')
    return {
      exec: async sql => localSql(sql),
      async query(sql, params) {
        const values = params.map(value => {
          assert.match(value, /^[a-zA-Z0-9@._-]+$/)
          return "'" + value + "'"
        })
        const statement = sql.replace(/\$(\d+)/g, (_, pos) => values[Number(pos) - 1])
        if (statement.startsWith('SELECT')) {
          return { rows: JSON.parse(localSql("SELECT coalesce(json_agg(q), '[]') FROM (" + statement + ') q;')) }
        }
        localSql(statement + ';')
      },
      async close() {},
    }
  }
  const scratch = process.env.ZIWEI_PILOT_TEST_DIR
  if (!scratch) throw new Error('Set ZIWEI_PILOT_TEST_DIR to a disposable npm prefix.')
  const requireScratch = createRequire(resolve(scratch, 'package.json'))
  const { PGlite } = requireScratch('@electric-sql/pglite')
  const { vector } = requireScratch('@electric-sql/pglite-pgvector')
  const { uuid_ossp } = requireScratch('@electric-sql/pglite/contrib/uuid_ossp')
  const { pgcrypto } = requireScratch('@electric-sql/pglite/contrib/pgcrypto')
  return new PGlite({ extensions: { vector, uuid_ossp, pgcrypto } })
}

const p = await openDatabase()
const root = fileURLToPath(new URL('../server/supabase', import.meta.url))
if (localApi) await p.exec('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role; ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;')
if (!localApi) await p.exec(`
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

CREATE TABLE auth.users (id uuid PRIMARY KEY,email text,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now(),email_confirmed_at timestamptz,banned_until timestamptz,raw_user_meta_data jsonb DEFAULT '{}');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('request.jwt.claim.role',true) $$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
CREATE SCHEMA extensions; CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
SET search_path TO public,extensions;
`)
// The schema snapshot already includes the examples table's later constraints.
// Exclude that independent content migration and replace only duplicated baseline
// policies in this disposable database. Execute the affiliate assertion unchanged.
const migrations = readdirSync(resolve(root, 'migrations'))
  .filter(name => name.endsWith('.sql') && name !== '20260904150609_replace_examples_with_bilingual_daily_cases.sql')
  .sort((a, b) => a.split('_')[0].padEnd(14, '0').localeCompare(b.split('_')[0].padEnd(14, '0')))
const productionBaseline = process.argv.includes('--production-baseline')
const baseline = 'ef42ba1be15a115fc7baf86a7093bab47098dd56'
const legacySource = path => execFileSync('git', ['show', `${baseline}:server/supabase/${path}`], { encoding: 'utf8' })
const historyActor = randomUUID()
const historyKey = randomUUID()
let historical
const scenarios = process.argv.includes('--all-sql')
  ? readdirSync(resolve(root, 'tests')).filter(name => /^affiliate_.*\.test\.sql$/.test(name)).sort()
  : ['affiliate_pilot_scenarios.test.sql']
for (const name of ['schema.sql', ...migrations.map(name => 'migrations/' + name), ...scenarios.map(name => 'tests/' + name)]) {
  try {
    if (productionBaseline && name.startsWith('migrations/20261225142538')) continue
    if (productionBaseline && name.startsWith('migrations/20261225120000')) {
      await p.exec(legacySource('migrations/20261225143852_affiliate_rehearsal_only.sql'))
      await p.exec(`INSERT INTO auth.users(id,email) VALUES ('${historyActor}','${historyActor}@example.invalid');
        UPDATE public.profiles SET role='admin' WHERE id='${historyActor}';
        INSERT INTO private.affiliate_rehearsal_members VALUES ('${historyActor}',gen_random_uuid());`)
      const { rows: [record] } = await p.query(
        "SELECT public.affiliate_rehearsal_command($1,'create',$2,'{\"mode\":\"solo\"}') AS result",[historyActor,historyKey])
      historical = record.result.data
      await p.exec(legacySource('migrations/20261227110000_affiliate_rehearsal_follow_up.sql'))
    }
    if (productionBaseline && /^migrations\/(20261225120009|20261227110000)/.test(name)) continue
    const sql=readFileSync(root+'/'+name,'utf8')
    if (name.startsWith('migrations/202605')) {
      for(const [,policy,table] of sql.matchAll(/CREATE POLICY ("[^"]+"|\w+) ON ([a-z_.]+)/gi)) {
        await p.exec(`DO $$ BEGIN IF to_regclass('${table}') IS NOT NULL THEN DROP POLICY IF EXISTS ${policy} ON ${table}; END IF; END $$;`)
      }
    }
    await p.exec(localApi && name.startsWith('migrations/') && !/^BEGIN;/mi.test(sql) ? 'BEGIN;\n' + sql + '\nCOMMIT;' : sql)
    if (name === 'migrations/20261225120006_affiliate_remaining_commands.sql') {
      await p.exec('UPDATE private.affiliate_pilot_settings SET restricted=false')
    }
    console.log('PASS', name) }
  catch(error){ throw new Error(name + ': ' + error.message, { cause: error }) }
}

if (productionBaseline) {
  const { rows: [record] } = await p.query(
    "SELECT public.affiliate_rehearsal_command($1,'create',$2,'{\"mode\":\"solo\"}') AS result",[historyActor,historyKey])
  assert.equal(record.result.category,'replayed')
  assert.deepEqual(record.result.data,historical)
  console.log('PASS production baseline preserved dedicated historical rehearsal replay')
}

let actor = randomUUID()
const partner = randomUUID()
let token = randomUUID()
let reviewer = randomUUID(), reviewerToken = randomUUID()
const stageIdentifier = productionBaseline ? 'https://mpcrbdljwxnpqlddhdbn.supabase.co' : 'https://nxugldclbeeuhkwoyewg.supabase.co'
const secret = 'whsec_' + randomBytes(32).toString('base64')
const env = {
  SUPABASE_URL: stageIdentifier,
  SUPABASE_SERVICE_ROLE_KEY: 'local adapter only',
  SUPABASE_ANON_KEY: process.env.ZIWEI_PILOT_LOCAL_ANON_KEY,
  AFFILIATE_PILOT_WEBHOOK_KEY: secret,
}
const rpcNames = new Set(['affiliate_remaining_command', 'affiliate_pilot_simulate',
  'affiliate_verify_net_command', 'affiliate_batch_command', 'affiliate_pilot_simulate_v2',
  'affiliate_pilot_create_scenario', 'affiliate_identity', 'affiliate_pilot_mature', 'affiliate_finance'])
const localClientOptions = {
  auth: { persistSession: false, autoRefreshToken: false },
  global: {
    fetch(input, options) {
      assert.equal(new URL(input instanceof Request ? input.url : input).origin, localApi)
      return fetch(input, { ...options, redirect: 'error', signal: AbortSignal.timeout(15000) })
    },
  },
}
const client = localApi ? requireRepo('../nextjs/node_modules/@supabase/supabase-js').createClient(
  localApi, process.env.ZIWEI_PILOT_LOCAL_SERVICE_KEY, localClientOptions,
) : {
  auth: { getUser: async key => ({ data: { user: key === token ? { id: actor } : key === reviewerToken ? { id: reviewer } : null } }) },
  async rpc(name, args) {
    assert(rpcNames.has(name), 'Unexpected RPC: ' + name)
    const types = { p_actor_id: 'uuid', p_partner_id: 'uuid', p_payment_id: 'uuid', p_request_id: 'uuid', p_action: 'text', p_payload: 'jsonb' }
    const entries = Object.entries(args)
    const params = entries.map(([key], i) => {
      assert(key in types)
      return key + ' => $' + (i + 1) + '::' + types[key]
    })
    const asService = name === 'affiliate_batch_command' || name === 'affiliate_finance'
    if (asService) await p.exec('SET ROLE service_role')
    try {
      const { rows } = await p.query('SELECT public.' + name + '(' + params.join(',') + ') AS result',
        entries.map(([, value]) => value))
      return { data: rows[0].result, error: null }
    } catch (error) {
      return { data: null, error: { code: error.code, message: error.message } }
    } finally {
      if (asService) await p.exec('RESET ROLE')
    }
  },
}

const handlers = new Map()
const modules = new Map()
let origin
function loadEdge(filename, route, source = readFileSync(filename, 'utf8')) {
  if (modules.has(filename)) return modules.get(filename)
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  modules.set(filename, exports)
  const localFetch = (input, options) => {
    const url = new URL(input)
    assert.equal(url.origin, stageIdentifier)
    assert.match(url.pathname, /^\/functions\/v1\/affiliate-pilot-events(?:-v2)?$/)
    assert.equal(url.search, '')
    return fetch(origin + url.pathname, { ...options, redirect: 'error', signal: AbortSignal.timeout(15000) })
  }
  vm.runInNewContext(compiled.outputText, {
    exports, Request, Response, TextEncoder, TextDecoder, crypto, atob, btoa, console, fetch: localFetch,
    Deno: { env: { get: key => env[key] } },
    require(specifier) {
      if (specifier.startsWith('https://deno.land/')) return { serve: handler => handlers.set(route, handler) }
      if (specifier.startsWith('https://esm.sh/')) return { createClient: () => client }
      assert(specifier.startsWith('.'))
      return loadEdge(resolve(dirname(filename), specifier), route)
    },
  }, { filename })
  return exports
}

async function admin(actor, token) {
  if (localApi) {
    await p.exec("NOTIFY pgrst, 'reload schema'")
    const email = actor + '@example.com'
    const password = randomBytes(24).toString('base64url')
    const created = await client.auth.admin.createUser({ email, password, email_confirm: true })
    if (created.error) throw created.error
    actor = created.data.user.id
    const authClient = requireRepo('../nextjs/node_modules/@supabase/supabase-js').createClient(
      localApi, process.env.ZIWEI_PILOT_LOCAL_ANON_KEY, localClientOptions,
    )
    const signedIn = await authClient.auth.signInWithPassword({ email, password })
    if (signedIn.error) throw signedIn.error
    token = signedIn.data.session.access_token
  } else {
    await p.query('INSERT INTO auth.users(id,email) VALUES($1,$2)', [actor, actor + '@example.invalid'])
  }
  await p.query("UPDATE public.profiles SET role='admin' WHERE id=$1", [actor])
  await p.query('INSERT INTO private.affiliate_pilot_members(user_id) VALUES($1)', [actor])
  return [actor, token]
}
;[actor, token] = await admin(actor, token)
;[reviewer, reviewerToken] = await admin(reviewer, reviewerToken)
env.AFFILIATE_PILOT_USER_IDS = [actor,reviewer].join(',')
await p.query("INSERT INTO public.affiliate_partners(id,user_id,code,status) VALUES($1,$2,'PILOT_LOCAL','active')", [partner, actor])
await p.exec('UPDATE private.affiliate_pilot_settings SET restricted=true')

for (const route of ['affiliate-commands', 'affiliate-pilot-events-v2']) {
  loadEdge(resolve(root, 'functions', route, 'index.ts'), '/functions/v1/' + route)
}
for (const route of ['affiliate', 'affiliate-pilot-events']) {
  const path = `functions/${route}/index.ts`
  loadEdge(resolve(root, path), '/functions/v1/' + route, legacySource(path))
}
const server = createServer(async (req, res) => {
  try {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const handler = handlers.get(req.url)
    if (!handler) { res.writeHead(404).end(); return }
    const response = await handler(new Request(origin + req.url, {
      method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
    }))
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(Buffer.from(await response.arrayBuffer()))
  } catch (error) {
    console.error(error)
    res.writeHead(500).end()
  }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
origin = 'http://127.0.0.1:' + server.address().port

async function command(action, payload, requestId = randomUUID(), expectedStatus = 200, session = token) {
  const response = await fetch(origin + '/functions/v1/affiliate-commands', {
    method: 'POST', headers: { authorization: 'Bearer ' + session, 'content-type': 'application/json' },
    body: JSON.stringify({ action, payload, requestId }), signal: AbortSignal.timeout(20000),
  })
  const result = await response.json()
  assert.equal(response.status, expectedStatus, JSON.stringify(result))
  return result
}

async function assertNoCreditsGranted(payment) {
  const { rows: [paymentFact] } = await p.query('SELECT p.credits, p.credited_at, pr.credits AS customer_credits FROM public.payment_logs p JOIN public.profiles pr ON pr.id=p.user_id WHERE p.id=$1', [payment])
  assert.equal(paymentFact.credits, 0)
  assert.equal(paymentFact.credited_at, null)
  assert.equal(paymentFact.customer_credits, 0)
}

async function legacy(action, payload) {
  const response = await fetch(origin + '/functions/v1/affiliate', {
    method:'POST', headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    body:JSON.stringify({action,...payload}), signal:AbortSignal.timeout(15000),
  })
  const result=await response.json()
  assert.equal(response.status,200,JSON.stringify(result))
  return result
}

async function checkLegacyWrite() {
  const request = randomUUID()
  const scenario = await legacy('pilot_scenario',{partner_id:partner,request_id:request})
  assert.equal((await legacy('pilot_scenario',{partner_id:partner,request_id:request})).payment_id,scenario.payment_id)
  const event = {request_id:randomUUID(),payment_id:scenario.payment_id,event_action:'succeeded',
    amount_minor:10000,occurred_at:scenario.occurred_at}
  assert.equal((await legacy('pilot_event',event)).credits_granted,false)
  assert.equal((await legacy('pilot_event',event)).duplicate,true)
  await assertNoCreditsGranted(scenario.payment_id)
}

try {
  await checkLegacyWrite()
  const probe=await command('pilot_scenario',{partner_id:partner})
  await (await import('./affiliate-signed.mjs')).exercise(origin,token,'local',secret,probe.data.payment_id,probe.data.occurred_at)
  await assertNoCreditsGranted(probe.data.payment_id)
  const settings=(await command('admin_overview',{})).settings
  assert.equal(settings.payoutsEnabled,false)
  assert.equal(settings.simulationOnly,true)
  console.log('Live payout default off, simulation only')
  const scenarioId = randomUUID()
  const scenario = await command('pilot_scenario', { partner_id: partner }, scenarioId)
  const payment = scenario.data.payment_id
  assert.equal((await command('pilot_scenario', { partner_id: partner }, scenarioId)).data.payment_id, payment)
  const success = { event_action: 'succeeded', payment_id: payment, amount_minor: 10000, occurred_at: scenario.data.occurred_at }
  const invalid = await fetch(origin + '/functions/v1/affiliate-pilot-events-v2', {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'webhook-id': 'pilot_sim_invalid',
      'webhook-timestamp': String(Math.floor(Date.now() / 1000)), 'webhook-signature': 'v1,invalid' },
    body: JSON.stringify(success), signal: AbortSignal.timeout(15000),
  })
  assert.equal(invalid.status, 401)
  const eventId = randomUUID()
  assert.equal((await command('pilot_event', success, eventId)).data.credits_granted, false)
  await assertNoCreditsGranted(payment)
  assert.equal((await command('pilot_event', success, eventId)).category, 'replayed')
  const equivalentOccurrence = success.occurred_at.endsWith('Z')
    ? success.occurred_at.replace(/Z$/, '+00:00')
    : success.occurred_at.replace(/\+00:00$/, 'Z')
  assert.equal((await command('pilot_event', { ...success, occurred_at: equivalentOccurrence,
    payment_id: payment.toUpperCase() }, eventId)).category, 'replayed')
  assert.equal((await fetch(origin + '/functions/v1/affiliate-pilot-events-v2', { method: 'OPTIONS' })).status, 200)
  assert.equal((await command('pilot_event', { ...success, amount_minor: 9999 }, eventId, 409)).error.code, 'REQUEST_CONFLICT')
  await command('verify_net', { payment_id: payment, currency: 'USD', gross_minor: 10000, tax_minor: 0,
    payment_fee_minor: 1000, fx_fee_minor: 0, simulation: true, evidence: 'Local fictional receipt' })
  const maturityId = randomUUID()
  assert.equal((await command('pilot_mature', { payment_id: payment }, maturityId)).category, 'applied')
  assert.equal((await command('pilot_mature', { payment_id: payment }, maturityId)).category, 'replayed')
  const draft = { partner_id: partner, currency: 'USD', min_amount: 1, simulation: true }
  await command('create_batch', draft, randomUUID(), 400)
  await command('create_batch',{...draft,simulation:false,cutoff_at:new Date().toISOString(),arrival_evidence:'Local refusal check'},randomUUID(),400)
  assert.equal((await command('admin_overview',{})).batches.length,0)
  console.log('Live batch refused with no batch created')
  await command('create_batch', { ...draft, cutoff_at: new Date().toISOString(), arrival_evidence: 'Synthetic deposit' })
  const batch = (await command('admin_overview', {}, randomUUID(), 200, reviewerToken)).batches.find(row=>row.partner_id===partner)
  assert.match(batch.review_digest,/^[a-f0-9]{64}$/)
  const transition = { batch_id: batch.id, expected_amount_minor: Number(batch.amount_minor), simulation: true, expected_digest: batch.review_digest }
  const rejected = randomUUID()
  const submit = { ...transition, expected_status: 'approved', status: 'submitted' }
  const conflict = await command('batch_status', submit, rejected, 409)
  assert.equal(conflict.error.code, 'VERSION_CHANGED')
  const approval = { ...transition, expected_status: 'draft', status: 'approved' }
  await command('batch_status', approval, randomUUID(), 403)
  await command('batch_status', {...approval, status:'failed', receipt_reference:'  '}, randomUUID(), 400, reviewerToken)
  await command('batch_status', {...approval, status:'failed', receipt_reference:true}, randomUUID(), 400, reviewerToken)
  await command('batch_status', {...approval, expected_digest:undefined}, randomUUID(), 409, reviewerToken)
  await command('batch_status', approval, randomUUID(), 200, reviewerToken)
  await command('batch_status', {...submit,expected_digest:'stale'}, randomUUID(),409)
  assert.deepEqual(await command('batch_status', submit, rejected, 409), conflict)
  const instruction = await command('batch_status', submit)
  assert.equal(instruction.category, 'applied')
  assert.equal(instruction.data.paymentReference,batch.id)
  const lookup = { ...transition, expected_status:'submitted', status:'failed', receipt_reference:'unverified' }
  await command('batch_status',lookup,randomUUID(),400)
  const check = { reference:batch.id, version:0, result:'processing' }
  const pending = { ...lookup, status:'unknown', lookup:check }
  const key = randomUUID()
  await command('batch_status',pending,key)
  assert.equal((await command('batch_status',pending,key)).category,'replayed')
  await command('batch_status',{...pending,lookup:{...check,result:'mismatch'}},key,409)
  const refresh = async () => (await command('admin_overview',{})).batches.find(row=>row.id===batch.id)
  assert.equal((await refresh()).lookup_result,'processing')
  await command('batch_status',submit,randomUUID(),409)
  const mismatch = { ...pending, expected_status:'unknown', lookup:{...check,version:1,result:'mismatch'} }
  await command('batch_status',mismatch)
  assert.equal((await refresh()).lookup_result,'mismatch')
  await command('batch_status',mismatch,randomUUID(),409)
  const proof = {...check,version:2,result:'not_debited',currency:'USD',amount_minor:Number(batch.amount_minor)}
  const close = {...lookup,expected_status:'unknown',receipt_reference:'Synthetic bank non-debit 20',lookup:proof}
  for (const change of [{reference:randomUUID()},{amount_minor:1},{currency:'EUR'},{result:'processing'}])
    await command('batch_status',{...close,lookup:{...proof,...change}},randomUUID(),400)
  await command('batch_status',{...close,receipt_reference:''},randomUUID(),400)
  assert.equal((await refresh()).status,'unknown')
  await command('batch_status',close)
  assert.equal((await refresh()).status,'failed')
  console.log('A11 original reference, replay, processing, mismatch, stale lookup and confirmed non-debit passed')
  await command('create_batch', { ...draft, cutoff_at:new Date().toISOString(), arrival_evidence:'Synthetic reissue deposit' })
  const replacement = (await command('admin_overview',{})).batches.find(row=>row.partner_id===partner && row.status==='draft')
  assert.notEqual(replacement.id,batch.id)
  const reissue = { batch_id:replacement.id, expected_digest:replacement.review_digest }
  await command('batch_status',{...approval,...reissue},randomUUID(),200,reviewerToken)
  assert.equal((await command('batch_status',{...submit,...reissue})).data.paymentReference,replacement.id)
  const refundId = randomUUID()
  const refund = { ...success, event_action: 'refund', amount_minor: 5000,
    event_type: 'refund.succeeded', provider_event_id: 'pilot_sim_refund_' + payment }
  assert.equal((await command('pilot_event', refund, refundId)).category, 'applied')
  assert.equal((await command('pilot_event', refund, refundId)).category, 'replayed')
  const dispute = { ...success, event_action: 'dispute', event_type: 'dispute.opened',
    provider_event_id: 'pilot_sim_dispute_' + payment }
  assert.equal((await command('pilot_event', dispute)).category, 'applied')
  await assertNoCreditsGranted(payment)
  await checkLegacyWrite()
  console.log('PASS original Web signed writes before and after command route and on Web rollback')
  console.log('PASS loopback signed HTTP scenario, conflict, replay, net, maturity, batch, refund, dispute and no credit grant')
} finally {
  await new Promise(resolve => server.close(resolve))
  await p.close()
}
