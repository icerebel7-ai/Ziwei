const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('../nextjs/node_modules/typescript')
const source = fs.readFileSync('server/supabase/functions/_shared/provider-event-time.ts', 'utf8')
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
const moduleContext = { exports: {} }
new Function('exports', 'module', output)(moduleContext.exports, moduleContext)
const parse = moduleContext.exports.parseProviderOccurredAt
const now = Date.parse('2026-10-30T10:00:00Z')
assert.equal(parse('2026-10-30T10:00:00Z', now), '2026-10-30T10:00:00.000Z')
assert.equal(parse('2026-10-30T18:00:00+08:00', now), '2026-10-30T10:00:00.000Z')
assert.equal(parse('2024-02-29T10:00:00.123456Z', now), '2024-02-29T10:00:00.123Z')
assert.equal(parse('2026-10-30T10:05:00Z', now), '2026-10-30T10:05:00.000Z')
for (const invalid of [null, 1793354400, '', '2026-10-30T10:00:00', '2026-02-30T10:00:00Z',
  '2025-02-29T10:00:00Z', '2026-13-01T10:00:00Z', '2026-10-30T24:00:00Z',
  '2026-10-30T10:60:00Z', '2026-10-30T10:00:00+25:00', '2026-10-30T10:05:01Z']) {
  assert.equal(parse(invalid, now), null, String(invalid))
}
console.log('Passed provider occurrence timestamp checks: UTC/offset/leap/fractional dates, malformed and future instants')
