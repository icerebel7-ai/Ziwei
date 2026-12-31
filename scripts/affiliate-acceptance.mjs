// One complete snapshot per attempt. Read JSON from stdin, write the report to stdout.
import {readFileSync} from 'node:fs'

const runs = JSON.parse(readFileSync(0,'utf8'))
const ids = Array.from({length:24},(_,i)=> 'A'+String(i+1).padStart(2,'0'))
const text = value => typeof value==='string' && value.trim().length>0
const record = value => value && typeof value==='object' && !Array.isArray(value)
const observed = value => text(value) || typeof value==='number' || typeof value==='boolean'
if (!Array.isArray(runs) || !runs.length) throw Error('Expected at least one run')
for (const run of runs) {
  if (!record(run.cases) || Object.keys(run.cases).some(id=>!ids.includes(id))) throw Error('Expected A01–A24')
  for (const id of ids) {
    const row = run.cases[id] ??= {}
    if (!record(row)) throw Error(id)
    row.status = 'untested'
    row.differences = Object.create(null)
    if (!text(run.environment) || !/^[a-f0-9]{40}$/.test(run.sha) || !text(run.at) || !Number.isFinite(Date.parse(run.at)) ||
        row.skipped || !text(row.parameters) || !text(row.evidence) ||
        !record(row.expected) || !record(row.actual) || !Object.keys(row.expected).length ||
        !Object.entries(row.expected).every(([key,value])=>text(key) && observed(value) && observed(row.actual[key]))) continue
    for (const key of new Set([...Object.keys(row.expected),...Object.keys(row.actual)])) {
      const expected = Object.hasOwn(row.expected,key) ? row.expected[key] : null
      const actual = row.actual[key]
      if (expected!==actual || !Object.hasOwn(row.expected,key)) row.differences[key]={expected,actual}
    }
    row.status = Object.keys(row.differences).length ? 'failed' : 'passed'
  }
}
console.log(JSON.stringify(runs,null,2))
if (Object.values(runs.at(-1).cases).some(row=>row.status!=='passed')) process.exitCode=1
