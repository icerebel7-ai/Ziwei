import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {test} from 'node:test'

const sample=JSON.parse(readFileSync('docs/affiliate-acceptance-local.json')).at(-1)
const attempt = {
  environment:'local', sha:'a'.repeat(40), at:'2026-12-31T12:00:00Z',
  cases:{A07:{parameters:'USD 100, fee 5',expected:{commission:38},actual:{commission:37},evidence:'receipt.json'}}
}
function exportRuns(...runs) {
  const result = spawnSync(process.execPath,['scripts/affiliate-acceptance.mjs'],{
    input:JSON.stringify(runs), encoding:'utf8'
  })
  assert.equal(result.stderr,'')
  return {code:result.status, runs:JSON.parse(result.stdout)}
}
test('an observed commission mismatch fails with the exact difference',()=>{
  const {code,runs}=exportRuns(attempt)
  assert.equal(code,1)
  assert.equal(runs[0].cases.A07.status,'failed')
  assert.deepEqual(runs[0].cases.A07.differences,{commission:{expected:38,actual:37}})
})

test('absent cases and incomplete or skipped observations never pass',()=>{
  const row = attempt.cases.A07
  for (const patch of [{actual:{}},{expected:{}},{evidence:' '},{skipped:true},{actual:null}]) {
    const {code,runs}=exportRuns({...attempt,cases:{A07:{...row,actual:row.expected,...patch}}})
    assert.equal(code,1)
    assert.equal(Object.keys(runs[0].cases).length,24)
    assert.equal(runs[0].cases.A01.status,'untested')
    assert.equal(runs[0].cases.A07.status,'untested')
  }
})

test('a complete rerun preserves prior failures and identifies its deployment',()=>{
  const cases=sample.cases
  const retry={...attempt,environment:'Preview test-id / Edge v2',sha:'b'.repeat(40),cases}
  const {code,runs}=exportRuns(attempt,retry)
  assert.equal(code,0)
  assert.equal(runs[0].cases.A07.status,'failed')
  assert.equal(runs[1].cases.A07.status,'passed')
  assert.equal(runs[1].sha,retry.sha)
  for(const patch of [{sha:'HEAD'},{environment:''},{at:null}])
    assert.equal(exportRuns({...retry,...patch}).code,1)
})

test('an unexpected extra payout is a difference even when the amount matches',()=>{
  const row=attempt.cases.A07
  const {runs}=exportRuns({...attempt,cases:{A07:{...row,actual:{commission:38,secondPayout:38}}}})
  assert.equal(runs[0].cases.A07.status,'failed')
  assert.deepEqual(runs[0].cases.A07.differences.secondPayout,{expected:null,actual:38})
})

test('a partial observation preserves both the wrong amount and missing observations',()=>{
  const row={...attempt.cases.A07,expected:{commission:38,mixed:'CURRENCY_MISMATCH'}}
  const {runs}=exportRuns({...attempt,cases:{A07:row}})
  assert.equal(runs[0].cases.A07.status,'failed')
  assert.equal(runs[0].cases.A07.differences.commission.actual,37)
  assert.ok(runs[0].cases.A07.missing.includes('mixed'))
})

test('generic checks and absent lookup or exact freeze boundaries cannot pass',()=>{
  const run=structuredClone(sample)
  for(const row of Object.values(run.cases)) Object.assign(row,{expected:{ok:true},actual:{ok:true},evidence:'pending'})
  assert.equal(exportRuns(run).code,1)
  for(const [id,key] of [['A11','processingLocked'],['A11','mismatchLocked'],['A15','before720'],['A15','at720']]){
    const copy=structuredClone(sample)
    delete copy.cases[id].actual[key]
    delete copy.cases[id].expected[key]
    assert.equal(exportRuns(copy).runs[0].cases[id].status,'untested')
  }
})

test('every scenario has required observations even with non-placeholder evidence',()=>{
  const copy=structuredClone(sample)
  for(const row of Object.values(copy.cases)) row.expected=row.actual={ok:true}
  const result=exportRuns(copy)
  assert.equal(result.code,1)
  for(const row of Object.values(result.runs[0].cases)) {
    assert.equal(row.status,'untested')
    assert.ok(row.missing.length)
  }
  const missing=structuredClone(sample)
  for(const [id,key] of [['A04','receiptChanged'],['A16','lookupWhileStopped'],['A17','februaryCutoff'],['A18','deviceRebindsRejected'],['A21','outsideCommission']]){
    delete missing.cases[id].actual[key]
    assert.equal(exportRuns(missing).runs[0].cases[id].status,'untested')
  }
})
