import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {dirname,join} from 'node:path'
import {lstatSync,readFileSync,writeFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {createRequire} from 'node:module'
import {createInterface} from 'node:readline/promises'
import {edges} from './affiliate-edge.mjs'
import {browserActors,consumerActor,secondConsumerBrowser} from './affiliate-actors.mjs'
import {verify,openWorkspace} from './affiliate-preview.mjs'
import {consumerTrace,checkSessions,checkUsers,grant,restore,snapshot} from './affiliate-access.mjs'
import {authenticate,contracts,requests} from './affiliate-hosted-checks.mjs'

import targetConfig from './affiliate-target.cjs'
const {ref}=targetConfig
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const [mode,file,secrets,journal]=process.argv.slice(2)
function validate(p) {
  assert.equal(p.ref,ref)
  assert.ok(p.source===undefined||['git','files'].includes(p.source))
  assert.match(p.publishableSha256,/^[a-f0-9]{64}$/)
  assert.equal(p.sha,git('rev-parse','HEAD'))
  assert.match(p.preview,/^https:\/\/[a-z0-9-]+\.vercel\.app$/)
  assert.match(p.team,/^team_[a-zA-Z0-9]+$/)
  assert.match(p.project,/^prj_[a-zA-Z0-9]+$/)
  assert.match(p.deployment,/^dpl_[a-zA-Z0-9]+$/)
  assert.equal(p.migration,'20261231050000')
  for (const name of edges) assert.ok(Number.isSafeInteger(p.edge[name]) && p.edge[name]>0)
  assert.equal(p.ids.length,5)
  assert.equal(new Set(p.ids).size,5)
  for (const id of p.ids) assert.match(id,/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/)
}

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const template=read('docs/affiliate-acceptance-local.json').at(-1).cases
function channels(id) {
  const names=['browser']
  if ([5,6,7,8,9,10,16,21,24].includes(+id.slice(1))) names.push('http')
  if ([2,4,9,10,16,22,24].includes(+id.slice(1))) names.push('pg')
  if (id==='A18') names.push('device2')
  if (id==='A17') names.push('registration2')
  return names
}
function blank(plan) {
  const cases={}
  for (const [id,row] of Object.entries(template)) cases[id]={
    parameters:row.parameters,expected:row.expected,actual:{},evidence:'',
    files:Object.fromEntries(channels(id).map(name=>[name,'']))
  }
  return {plan,environment:ref,sha:plan.sha,at:new Date().toISOString(),cases}
}
function report(runs) {
  assert.ok(Array.isArray(runs) && runs.length)
  for (const run of runs) {
    let valid=false
    try {
      validate(run.plan)
      assert.equal(new Date(run.at).toISOString(),run.at)
      valid=run.environment===ref && run.sha===run.plan.sha && run.at===run.session.at &&
        isDeepStrictEqual(run.plan,run.session.plan) && run.session.restored===true &&
        run.session.payoutsEnabled===false && run.session.revoked===true
    } catch {}
    for (const [id,row] of Object.entries(run.cases)) {
      try {
        assert.ok(valid && isDeepStrictEqual(row.expected,template[id].expected))
        assert.equal(row.parameters,template[id].parameters)
        for (const name of channels(id)) {
          const path=join(dirname(file),run.plan.deployment,run.at,id+'-'+name+'.txt')
          assert.ok(lstatSync(path).isFile())
          const bytes=readFileSync(path)
          assert.equal(hash(bytes),row.files[name])
          const prefix=[run.sha,run.at,id,name].join(' ')+'\n'
          assert.ok(bytes.toString().startsWith(prefix) && bytes.toString().slice(prefix.length).trim())
        }
      } catch { row.evidence='' }
    }
  }
  const result=spawnSync(process.execPath,['scripts/affiliate-acceptance.mjs'],{input:JSON.stringify(runs),encoding:'utf8'})
  process.stdout.write(result.stdout)
  process.exitCode=result.status??1
}


function privateFile(path) {
  const stat=lstatSync(path)
  assert.ok(stat.isFile() && stat.uid===process.getuid() && (stat.mode&0o077)===0)
  return read(path)
}
async function connect(s) {
  const {Client}=createRequire(import.meta.url)('pg')
  assert.ok(s.password && s.ca && !Object.keys(process.env).some(k=>k.startsWith('PG')))
  const host='db.'+ref+'.supabase.co'
  const db=new Client({host,user:'postgres',database:'postgres',port:5432,password:s.password,
    ssl:{ca:s.ca,rejectUnauthorized:true,servername:host},connectionTimeoutMillis:10000,statement_timeout:20000})
  await db.connect()
  return db
}

async function acl(db) {
  return (await db.query(`select p.oid::regprocedure::text name,p.proacl::text,
    has_function_privilege('service_role',p.oid,'execute') service,
    has_function_privilege('authenticated',p.oid,'execute') signed_in,
    has_function_privilege('anon',p.oid,'execute') anonymous
    from pg_proc p where pronamespace='public'::regnamespace and proname like 'affiliate_%' order by 1`)).rows
}
async function logout(s,ids) {
  const results=await Promise.allSettled(s.tokens.map(async token=>{
    const r=await fetch('https://'+ref+'.supabase.co/auth/v1/logout?scope=global',{method:'POST',redirect:'error',
      signal:AbortSignal.timeout(10000),headers:{apikey:s.publishable,authorization:'Bearer '+token}})
    assert.ok(r.ok)
  }))
  assert.ok(results.every(r=>r.status==='fulfilled'),'verify session revocation')
  const db=await connect(s)
  try { assert.equal((await db.query('select id from auth.sessions where user_id=any($1::uuid[])',[ids])).rowCount,0) }
  finally { await db.end() }
}

async function recover(s) {
  const record=privateFile(journal)
  assert.equal(record.ref,ref)
  const db=await connect(s)
  try { await restore(db,record) } finally { await db.end() }
  const check=await connect(s)
  try {
    assert.deepEqual(await snapshot(check,record.ids),record.before)
    assert.deepEqual(await acl(check),record.acl)
    console.log('Independent access and RPC ACL comparison clean')
  } finally { await check.end() }
}

async function run(attempt,s,browser) {
  const p=attempt.plan
  validate(p)
  assert.equal(process.env.WF27_AUTHORIZED,p.deployment)
  assert.ok(process.stdin.isTTY && git('status','--porcelain')==='')
  assert.ok(s.signing && s.publishable && s.management && p.legacy!==p.payment)
  assert.equal(hash(s.publishable),p.publishableSha256)
  assert.equal(attempt.sha,p.sha)
  assert.equal(attempt.environment,ref)
  assert.equal(new Date(attempt.at).toISOString(),attempt.at)
  assert.ok(/^sb_publishable_[A-Za-z0-9_-]+$/.test(s.publishable))
  assert.equal(s.browserTokens.length,browserActors.length)
  const pages=[]
  for(let i=0;i<browserActors.length;i++){
    const context=await browser.newContext({serviceWorkers:'block'})
    pages.push(await verify(p,s,context))
  }
  const prompt=createInterface({input:process.stdin,output:process.stderr})
  try {
    const answer=await prompt.question('Confirm authorized isolated Preview, staging-only runtime, no live integrations. Type deployment ID: ')
    assert.equal(answer,p.deployment)
  } finally { prompt.close() }
  const sessions=await authenticate(p,s)
  const browsers=await authenticate({ids:browserActors.map(actor=>p.ids[actor])},{publishable:s.publishable,tokens:s.browserTokens})
  assert.deepEqual(browsers,[...s.browserSessions,s.deviceSession])
  const db=await connect(s)
  const recheck=[]
  let recorded=false
  try {
    const privileges=await acl(db)
    await checkUsers(db,p.ids)
    await checkSessions(db,p.ids,sessions,s.browserSessions,s.deviceSession)
    assert.ok(privileges.some(r=>r.name.startsWith('affiliate_rehearsal_command(') && r.service && !r.signed_in && !r.anonymous))
    assert.equal((await db.query('select max(version) v from supabase_migrations.schema_migrations')).rows[0].v,p.migration)
    assert.equal((await db.query("select public from storage.buckets where id='affiliate-simulation-receipts'")).rows[0].public,false)
    const fixture=await db.query(`select p.id from payment_logs p join affiliate_attributions t on t.user_id=p.user_id
      join affiliate_partners a on a.id=t.partner_id join auth.users u on u.id=p.user_id
      where p.id=any($1::uuid[]) and p.user_id=$2 and a.user_id=$3 and a.status='active'
      and p.environment='test_mode' and p.provider='dodo' and left(p.provider_payment_id,10)='pilot_sim_'
      and p.amount=100 and p.currency='USD' and p.credits=0 and p.status='pending' and p.credited_at is null
      and p.package_id='pilot-simulation' and $4::timestamptz>=u.created_at and $4::timestamptz<u.created_at+interval '720 hours'
      and $4::timestamptz<=now() and exists(select from affiliate_batches b where b.id=$5 and b.simulation and b.partner_id=a.id)`,
      [[p.payment,p.legacy],p.ids[2],p.ids[3],p.occurred,p.batch])
    assert.equal(fixture.rowCount,2)
    const trace=await consumerTrace(db,p,false)
    const deadline=Date.now()+1200000
    await grant(db,p.ids,async data=>{
      await db.query('select private.assert_affiliate_pilot_dataset()')
      writeFileSync(journal,JSON.stringify({...data,ref,acl:privileges}),{mode:0o600,flag:'wx',flush:true})
      recorded=true
    })
    await Promise.all(pages.map((page,i)=>openWorkspace(page,p,s,i,trace)))
    const consent=pages[consumerActor].locator('[data-confirm-pilot]')
    await consent.check()
    assert.ok(await consent.isChecked())
    assert.deepEqual(await consumerTrace(db,p,false),trace)
    await contracts(db,p,s,recheck)
    Object.assign(trace,await consumerTrace(db,p,true))
    for(const i of [consumerActor,secondConsumerBrowser]){
      const page=pages[i]
      await page.reload()
      const receipt=page.locator('output[data-state=fulfilled]')
      assert.ok((await receipt.innerText({timeout:15000})).includes(p.payment))
    }
    assert.deepEqual(await consumerTrace(db,p,true),trace)
    const tty=createInterface({input:process.stdin,output:process.stderr})
    try {
      const answer=await tty.question('Complete protected browser checks, sign out, then type DONE within 20 minutes: ',{signal:AbortSignal.timeout(Math.max(0,deadline-Date.now()))})
      assert.equal(answer,'DONE')
    } finally { tty.close() }
    for(const page of pages)await verify(p,s,page.context())
    assert.equal((await db.query('select max(version) v from supabase_migrations.schema_migrations')).rows[0].v,p.migration)
    validate(p)
  } finally {
    try {
      try { await db.end() } finally { if (recorded) await recover(s) }
      if (recorded) for (const [route,body] of recheck) await requests(s)(route,0,body,403)
    } finally { if (recorded) await logout(s,p.ids) }
  }
  writeFileSync(journal+'.session',JSON.stringify({plan:p,at:attempt.at,payoutsEnabled:false,restored:true,revoked:true}),{mode:0o600,flag:'wx'})
}

async function main() {
  if (mode==='recover') {
    const s=privateFile(secrets)
    const record=privateFile(journal)
    const plan=read(file).plan
    assert.equal(plan.ref,ref)
    assert.equal(hash(s.publishable),plan.publishableSha256)
    assert.deepEqual(record.ids,plan.ids)
    try { await recover(s) } finally {
      await authenticate(record,s)
      await logout(s,record.ids)
    }
    return
  }
  if (mode==='run') {
    const browser=await createRequire(import.meta.url)('playwright-core').chromium.launch({channel:'chrome',headless:false})
    try { return await run(read(file),privateFile(secrets),browser) } finally { await browser.close() }
  }
  if (mode==='report') return report(read(file))
  const p=read(file)
  validate(p)
  if (mode==='blank') return console.log(JSON.stringify(blank(p),null,2))
  if (mode==='plan') return console.log('Offline input shape only. Hosted checks pending.')
  throw Error()
}
main().catch(()=>{ console.error('Blocked. Verify plan, access and recovery journal.'); process.exitCode=1 })
