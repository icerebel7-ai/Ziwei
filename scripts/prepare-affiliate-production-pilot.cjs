// Generate a reviewed, atomic installation bundle. This script NEVER executes SQL.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const [cohortFile,output,mode]=process.argv.slice(2)
assert(cohortFile && output && ['rollback','commit'].includes(mode),'Usage: node scripts/prepare-affiliate-production-pilot.cjs COHORT.json OUTPUT.sql rollback|commit')
const cohort=JSON.parse(fs.readFileSync(cohortFile,'utf8'))
assert.equal(cohort.project_ref,'mpcrbdljwxnpqlddhdbn')
assert.equal(cohort.user_ids.length,3);assert.equal(new Set(cohort.user_ids).size,3)
for(const id of cohort.user_ids) assert(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
const dir=path.join(__dirname,'../server/supabase/migrations')
const files=fs.readdirSync(dir).filter(name=>/^\d+_affiliate_.*\.sql$/.test(name)).sort()
assert(files.includes('20261103010000_affiliate_pilot_isolation.sql'))
const ids=cohort.user_ids.map(id=>`'${id}'::uuid`).join(',')
let sql=`-- Target project: ${cohort.project_ref}. Generated only, not executed.\nBEGIN;\nSET LOCAL lock_timeout='5s';\nDO $$ BEGIN\n IF to_regclass('public.affiliate_partners') IS NOT NULL THEN RAISE EXCEPTION 'Affiliate schema already exists; do not reinstall'; END IF;\n IF (SELECT count(*) FROM auth.users u JOIN public.profiles p ON p.id=u.id WHERE u.id IN (${ids}) AND u.email_confirmed_at IS NOT NULL AND p.role='admin')<>3 THEN RAISE EXCEPTION 'Pilot identities require review'; END IF;\nEND $$;\n`
for(const name of files){const source=fs.readFileSync(path.join(dir,name),'utf8');sql+=`\n-- ${name} sha256=${crypto.createHash('sha256').update(source).digest('hex')}\n${source}\n`}
sql+=`\nINSERT INTO private.affiliate_pilot_members(user_id) SELECT unnest(ARRAY[${ids}]);\nUPDATE private.affiliate_pilot_settings SET restricted=true WHERE id;\nSELECT public.affiliate_identity('${cohort.user_ids[0]}'::uuid,'admin_upsert',jsonb_build_object('user_id',u,'code','PILOT_'||upper(left(replace(u::text,'-',''),8)),'status','active')) FROM unnest(ARRAY[${ids}]) u;\nDO $$ BEGIN\n IF NOT private.affiliate_pilot_restricted() THEN RAISE EXCEPTION 'Pilot must be restricted'; END IF;\nEND $$;\n${mode==='rollback'?'ROLLBACK':'COMMIT'};\n`
fs.writeFileSync(output,sql,{mode:0o600});console.log(`Generated ${files.length} migrations, three reviewed members, ${mode}: ${output}`)
