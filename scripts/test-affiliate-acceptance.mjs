import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {test} from 'node:test'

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
  const row=attempt.cases.A07
  const cases=Object.fromEntries(Array.from({length:24},(_,i)=>[
    'A'+String(i+1).padStart(2,'0'),{...row,actual:{commission:38}}
  ]))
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
