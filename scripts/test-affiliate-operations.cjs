// Browser-seam checks for the affiliate operations module. No DOM, network or database.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('../nextjs/node_modules/typescript')

const sourcePath = path.join(__dirname, '../nextjs/lib/affiliate-operations.ts')

function load(globals = {}) {
  const source = fs.readFileSync(sourcePath, 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  })
  const context = { exports: {}, module: { exports: {} }, ...globals }
  context.module.exports = context.exports
  vm.runInNewContext(compiled.outputText, context, { filename: sourcePath })
  return context.exports
}

const overview = { commissions: [], batches: [], summary: [] }
const paymentId = '10000000-0000-4000-8000-000000000001'
const baseInput = {
  paymentId,
  currency: 'usd',
  grossMinor: 10000,
  taxMinor: '100',
  paymentFeeMinor: '500',
  fxFeeMinor: '20',
  evidence: '  SIMULATED: checked against statement  ',
}

function requestIds(...ids) {
  return () => {
    const id = ids.shift()
    if (!id) throw new Error('unexpected request id generation')
    return id
  }
}

function commandResponse(requestId, category, code, data = overview) {
  return { data: { requestId, category, code, data }, error: null }
}

function failure(status, code, message = 'failed') {
  return { data: null, error: { status, code, message } }
}

function apiResponse(transport) {
  return async body => transport(body)
}

let count = 0
async function test(name, run) {
  await run()
  console.log(`ok ${++count} - ${name}`)
}

;(async () => {
  await test('normalizes domain values and returns an applied command with one refresh', async () => {
    const { createAffiliateOperations } = load()
    const calls = []
    let refreshed = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-1'),
      transport: apiResponse(async body => {
        calls.push(body)
        return commandResponse('rid-1', 'applied', 'NET_VERIFIED')
      }),
    })
    const result = await operations.verifyNet(baseInput, { refresh: async () => { refreshed++ } })
    assert.equal(result.category, 'applied')
    assert.equal(result.code, 'NET_VERIFIED')
    assert.equal(result.requestId, 'rid-1')
    assert.equal(result.data, overview)
    assert.equal(refreshed, 1)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].action, 'verify_net')
    assert.equal(calls[0].requestId, 'rid-1')
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0].payload)), {
      payment_id: paymentId,
      currency: 'USD',
      gross_minor: 10000,
      tax_minor: 100,
      payment_fee_minor: 500,
      fx_fee_minor: 20,
      evidence: 'SIMULATED: checked against statement',
      simulation: true,
    })
  })

  await test('reuses the request id only while the intent is unchanged', async () => {
    const { createAffiliateOperations } = load()
    const calls = []
    let refreshed = 0
    const responses = [
      commandResponse('rid-1', 'applied', 'NET_VERIFIED'),
      commandResponse('rid-1', 'replayed', 'NET_VERIFIED'),
      commandResponse('rid-2', 'applied', 'NET_VERIFIED'),
    ]
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-1', 'rid-2'),
      transport: apiResponse(async body => {
        calls.push(body)
        return responses.shift()
      }),
    })
    const refresh = async () => { refreshed++ }
    const first = await operations.verifyNet(baseInput, { refresh })
    const same = await operations.verifyNet(baseInput, { refresh })
    const changed = await operations.verifyNet({ ...baseInput, evidence: 'a different note' }, { refresh })
    assert.equal(first.category, 'applied')
    assert.equal(same.category, 'replayed')
    assert.equal(changed.category, 'applied')
    assert.equal(calls[0].requestId, 'rid-1')
    assert.equal(calls[1].requestId, 'rid-1')
    assert.equal(calls[2].requestId, 'rid-2')
    assert.equal(refreshed, 3)
  })

  await test('keeps the request id for a retry after the response is lost', async () => {
    const { createAffiliateOperations } = load()
    const calls = []
    let refreshed = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-lost'),
      transport: apiResponse(async body => {
        calls.push(body)
        if (calls.length === 1) return { data: null, error: { message: 'Network error', code: 'NETWORK_ERROR' } }
        return commandResponse('rid-lost', 'applied', 'NET_VERIFIED')
      }),
    })
    const first = await operations.verifyNet(baseInput, { refresh: async () => { refreshed++ } })
    const retry = await operations.verifyNet(baseInput, { refresh: async () => { refreshed++ } })
    assert.equal(first.category, 'unknown')
    assert.equal(first.code, 'NETWORK_ERROR')
    assert.equal(retry.category, 'applied')
    assert.equal(calls[0].requestId, calls[1].requestId)
    assert.equal(refreshed, 1)
  })

  await test('shares one in-flight request for a double click', async () => {
    const { createAffiliateOperations } = load()
    let release
    let calls = 0
    let refreshed = 0
    const pending = new Promise(resolve => { release = resolve })
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-double'),
      transport: apiResponse(async () => {
        calls++
        await pending
        return commandResponse('rid-double', 'applied', 'NET_VERIFIED')
      }),
    })
    const refresh = async () => { refreshed++ }
    const first = operations.verifyNet(baseInput, { refresh })
    const second = operations.verifyNet(baseInput, { refresh })
    await Promise.resolve()
    assert.equal(calls, 1)
    release()
    const results = await Promise.all([first, second])
    assert.deepEqual(results.map(result => result.category), ['applied', 'applied'])
    assert.equal(calls, 1)
    assert.equal(refreshed, 1)
  })

  await test('returns field-level invalid results without sending a request', async () => {
    const { createAffiliateOperations } = load()
    let calls = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-invalid'),
      transport: apiResponse(async () => { calls++; throw new Error('transport must not run') }),
    })
    const result = await operations.verifyNet({ ...baseInput, taxMinor: '-1', evidence: '  ' })
    assert.equal(result.category, 'invalid')
    assert.equal(result.code, 'INVALID_INPUT')
    assert.ok(result.fieldErrors.taxMinor)
    assert.ok(result.fieldErrors.evidence)
    assert.equal(calls, 0)
  })

  await test('preserves field-level reasons returned by the server', async () => {
    const { createAffiliateOperations } = load()
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-server-invalid'),
      transport: apiResponse(async () => ({
        data: null,
        error: {
          status: 400,
          code: 'INVALID_INPUT',
          message: 'invalid fields',
          fieldErrors: { gross_minor: 'GROSS_MISMATCH', tax_minor: 'FEES_EXCEED_GROSS' },
        },
      })),
    })
    const result = await operations.verifyNet(baseInput)
    assert.equal(result.category, 'invalid')
    assert.equal(result.fieldErrors.grossMinor, 'GROSS_MISMATCH')
    assert.equal(result.fieldErrors.taxMinor, 'FEES_EXCEED_GROSS')
  })

  await test('maps a request conflict without refreshing or treating it as applied', async () => {
    const { createAffiliateOperations } = load()
    let refreshed = 0
    let calls = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-conflict'),
      transport: apiResponse(async () => {
        calls++
        if (calls === 1) return commandResponse('rid-conflict', 'applied', 'NET_VERIFIED')
        return failure(409, 'REQUEST_CONFLICT', 'same request id with different parameters')
      }),
    })
    const refresh = async () => { refreshed++ }
    await operations.verifyNet(baseInput, { refresh })
    const conflict = await operations.verifyNet(baseInput, { refresh })
    assert.equal(conflict.category, 'conflict')
    assert.equal(conflict.code, 'REQUEST_CONFLICT')
    assert.equal(conflict.requestId, 'rid-conflict')
    assert.equal(refreshed, 1)
  })

  await test('maps session and permission failures to their own categories', async () => {
    for (const [status, category, code] of [[401, 'unauthenticated', 'UNAUTHENTICATED'], [403, 'forbidden', 'FORBIDDEN']]) {
      const { createAffiliateOperations } = load()
      const operations = createAffiliateOperations({
        createRequestId: requestIds('rid-auth'),
        transport: apiResponse(async () => failure(status, code)),
      })
      const result = await operations.verifyNet(baseInput)
      assert.equal(result.category, category)
      assert.equal(result.code, code)
    }
  })

  await test('keeps a committed result when the post-success refresh fails', async () => {
    const { createAffiliateOperations } = load()
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-refresh'),
      transport: apiResponse(async () => commandResponse('rid-refresh', 'applied', 'NET_VERIFIED')),
    })
    const result = await operations.verifyNet(baseInput, { refresh: async () => { throw new Error('refresh failed') } })
    assert.equal(result.category, 'applied')
    assert.equal(result.refreshFailed, true)
  })

  await test('rejects a response that does not match the command request id', async () => {
    const { createAffiliateOperations } = load()
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-expected'),
      transport: apiResponse(async () => commandResponse('rid-other', 'applied', 'NET_VERIFIED')),
    })
    const result = await operations.verifyNet(baseInput)
    assert.equal(result.category, 'unknown')
    assert.equal(result.code, 'INVALID_RESPONSE')
  })

  await test('maps stable result and field codes to translation keys', async () => {
    const { affiliateOperationMessageKey, affiliateFieldMessageKey } = load()
    const conflict = { category: 'conflict', code: 'REQUEST_CONFLICT', message: 'raw', requestId: 'rid' }
    assert.equal(affiliateOperationMessageKey(conflict), 'affiliateOperations.requestConflict')
    assert.equal(affiliateFieldMessageKey('INVALID_AMOUNT'), 'affiliateOperations.invalidAmount')
  })

  console.log(`Passed ${count} affiliate operations checks`)
})().catch(error => {
  console.error(error.message)
  process.exit(1)
})
