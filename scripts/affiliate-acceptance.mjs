// One complete snapshot per attempt. Read JSON from stdin, write the report to stdout.
import {readFileSync} from 'node:fs'

const runs = JSON.parse(readFileSync(0,'utf8'))
const template = JSON.parse(readFileSync(new URL('../docs/affiliate-acceptance-local.json',import.meta.url))).at(-1).cases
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
    const required = template[id].expected
    const expected = record(row.expected) ? row.expected : {}
    const actual = record(row.actual) ? row.actual : {}
    row.missing = []
    for (const key of new Set([...Object.keys(required),...Object.keys(expected),...Object.keys(actual)])) {
      const extra = !Object.hasOwn(required,key) && !Object.hasOwn(expected,key)
      if (!text(key) || !observed(actual[key]) || (!extra && !observed(expected[key]))) {
        row.missing.push(key)
      } else if (extra || expected[key]!==actual[key]) {
        row.differences[key]={expected:extra ? null : expected[key],actual:actual[key]}
      }
    }
    if (row.skipped || !text(run.environment) || !/^[a-f0-9]{40}$/.test(run.sha) ||
        !text(run.at) || !Number.isFinite(Date.parse(run.at)) || !text(row.parameters) ||
        !text(row.evidence) || /^(pending|todo|待测|待验)$/i.test(row.evidence.trim())) continue
    if (Object.keys(row.differences).length) row.status='failed'
    else if (!row.missing.length) row.status='passed'
  }
}
console.log(JSON.stringify(runs,null,2))
if (Object.values(runs.at(-1).cases).some(row=>row.status!=='passed')) process.exitCode=1
