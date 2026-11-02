const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('../nextjs/node_modules/typescript')
const source = fs.readFileSync('nextjs/lib/affiliate-batch-csv.ts', 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } })
const context = { exports: {} }
new Function('exports', 'module', compiled.outputText)(context.exports, context)
const { buildAffiliateBatchCsv: csv, formatExactMinor: money, exactMinor, batchCsvFilename } = context.exports
const batchId = 'e9348724-69cf-4e87-9f1b-bb5f563a00a0'
const detail = {
  batch: { id: batchId, partner_id: 'partner', amount_minor: '900719925474099312345', currency: 'USD', status: 'paid_simulated', simulation: true, receipt_reference: '=HYPERLINK("https://example.invalid")', created_at: '2026-10-30T00:00:00Z' },
  items: [
    { ledger_id: 'ledger-1', commission_id: 'commission-1', payment_id: '+CMD', delta_minor: '900719925474099312445', kind: 'commission', currency: 'USD', rule_snapshot: { rate_bps: 4000, note: 'comma, quote" newline\n' } },
    { ledger_id: 'ledger-2', commission_id: 'commission-1', payment_id: '@SUM(A1)', delta_minor: '-100', kind: 'refund', currency: 'USD', rule_snapshot: { mode: 'lifetime' } },
  ],
  composition_complete: true,
}
const output = csv(detail)
assert.ok(output.startsWith('\uFEFF'))
assert.ok(output.endsWith('\r\n'))
assert.equal(output.replace(/\r\n/g, '').includes('\n'), false)
assert.ok(output.includes('"900719925474099312445"'))
assert.ok(output.includes('"-100"'))
assert.ok(output.includes('"\'=HYPERLINK(""https://example.invalid"")"'))
assert.ok(output.includes('"\'+CMD"'))
assert.ok(output.includes('"\'@SUM(A1)"'))
assert.ok(output.includes('"paid_simulated","true","USD"'))
assert.equal(money('900719925474099312345', 'USD'), 'USD 9,007,199,254,740,993,123.45')
assert.equal(money('-100', 'USD'), '-USD 1.00')
assert.equal(money('1234', 'JPY'), 'JPY 1,234')
assert.equal(money('1234', 'KWD'), 'KWD 1.234')
assert.equal(batchCsvFilename(batchId), 'affiliate-batch-' + batchId + '-simulation.csv')
for (const value of ['../private', '=CMD', 'e9348724.csv']) assert.throws(() => batchCsvFilename(value))
for (const value of ['1e3', ' 100', '+100', '1.2', '01', 100, null]) assert.throws(() => exactMinor(value))
for (const text of ['=SUM(A1)', '+CMD', '-CMD', '@SUM(A1)', '\tCMD', '\rCMD', '\nCMD', '  =CMD', '\uFEFF=CMD', '\u00a0=CMD']) {
  const sample = structuredClone(detail)
  sample.batch.receipt_reference = text
  assert.ok(csv(sample).includes('"' + ("'" + text).replaceAll('"', '""') + '"'), JSON.stringify(text))
}
for (const mutate of [
  d => { d.batch.simulation = false },
  d => { d.composition_complete = false },
  d => { d.items = [] },
  d => { d.items[1].currency = 'EUR' },
  d => { d.batch.amount_minor = '1' },
  d => { d.items[0].delta_minor = '=SUM(A1)' },
]) {
  const sample = structuredClone(detail); mutate(sample); assert.throws(() => csv(sample))
}
console.log('Passed batch CSV: exact large integers, signed reversal, RFC4180/BOM, formula guards and incomplete composition rejection')
