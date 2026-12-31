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
  await test('sends explicit correction with the reviewed order revision', async () => {
    const { createAffiliateOperations } = load()
    let sent
    const operations = createAffiliateOperations({
      createRequestId: requestIds('review'),
      transport: async body => {
        sent = body.payload
        return commandResponse('review', 'applied', 'NET_VERIFIED')
      },
    })
    await operations.verifyNet({ ...baseInput, correction: true, expectedState: 'verified', expectedVersion: paymentId })
    assert.equal(sent.correction, true)
    assert.equal(sent.expected_version, paymentId)
    assert.equal(sent.expected_state, 'verified')
  })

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

  await test('never refreshes or reports success for an unrecognized success code', async () => {
    const { createAffiliateOperations } = load()
    let refreshes = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('rid-unrecognized'),
      transport: apiResponse(async () => commandResponse('rid-unrecognized', 'applied', 'FUTURE_RESULT')),
    })
    const result = await operations.verifyNet(baseInput, { refresh: async () => { refreshes++ } })
    assert.equal(result.category, 'unknown')
    assert.equal(result.code, 'INVALID_RESPONSE')
    assert.equal(refreshes, 0)
  })

  await test('discards a late response after the initiating account changes', async () => {
    const { createAffiliateOperations } = load()
    let identity = 'old-account'
    let refreshes = 0
    let resolveResponse
    const operations = createAffiliateOperations({
      identity: () => identity,
      createRequestId: requestIds('old-request'),
      transport: () => new Promise(resolve => { resolveResponse = resolve }),
    })
    const pending = operations.verifyNet(baseInput, { refresh: async () => { refreshes++ } })
    identity = 'new-account'
    resolveResponse(commandResponse('old-request', 'applied', 'NET_VERIFIED'))
    const result = await pending
    assert.equal(result.discarded, true)
    assert.equal(refreshes, 0)
  })

  await test('preserves the retry ID through a module reload after an explicit rate limit', async () => {
    const { createAffiliateOperations } = load()
    const requestId = '00000000-0000-4000-8000-000000000012'
    const saved = new Map()
    const deps = {
      identity: () => 'actor',
      storage: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
      digestIntent: async value => value,
    }
    const before = createAffiliateOperations({
      ...deps,
      createRequestId: requestIds(requestId),
      transport: async () => ({ data: null, error: { status: 429, code: 'RATE_LIMITED' } }),
    })
    assert.equal((await before.verifyNet(baseInput)).category, 'retryable')
    const after = createAffiliateOperations({
      ...deps,
      createRequestId: requestIds(),
      transport: async request => commandResponse(request.requestId, 'applied', 'NET_VERIFIED'),
    })
    assert.equal((await after.verifyNet(baseInput)).requestId, requestId)
  })

  await test('keeps the external reference and suppresses both retry and new intent', async () => {
    const { createAffiliateOperations } = load()
    let calls = 0
    const operations = createAffiliateOperations({
      identity: () => 'actor',
      createRequestId: requestIds('pending-reference'),
      transport: async request => {
        calls++
        return commandResponse(request.requestId, 'unknown', 'AWAITING_RECEIPT')
      },
    })
    assert.equal((await operations.verifyNet(baseInput)).category, 'unknown')
    const blocked = await operations.verifyNet({ ...baseInput, evidence: 'changed' }, { newIntent: true })
    assert.equal(blocked.requestId, 'pending-reference')
    assert.equal(blocked.code, 'AWAITING_RECEIPT')
    assert.equal(calls, 1)
  })

  await test('stops transport after 403 until access has been refreshed', async () => {
    const { createAffiliateOperations } = load()
    let calls = 0
    const operations = createAffiliateOperations({
      identity: () => 'actor',
      createRequestId: requestIds('revoked', 'restored'),
      transport: async request => ++calls === 1
        ? { data: null, error: { status: 403, code: 'FORBIDDEN' } }
        : commandResponse(request.requestId, 'applied', 'NET_VERIFIED'),
    })
    assert.equal((await operations.verifyNet(baseInput)).category, 'forbidden')
    assert.equal((await operations.verifyNet(baseInput)).category, 'forbidden')
    assert.equal(calls, 1)
    operations.restoreAccess()
    assert.equal((await operations.verifyNet(baseInput)).requestId, 'restored')
  })

  await test('uses a new ID only on explicit resubmission of a terminal intent', async () => {
    const { createAffiliateOperations } = load()
    const operations = createAffiliateOperations({
      createRequestId: requestIds('first', 'next'),
      transport: async request => commandResponse(request.requestId, 'conflict', 'VERSION_CHANGED'),
    })
    assert.equal((await operations.verifyNet(baseInput)).requestId, 'first')
    assert.equal((await operations.verifyNet(baseInput)).requestId, 'first')
    assert.equal((await operations.verifyNet(baseInput, { newIntent: true })).requestId, 'next')
  })

  await test('401 stops subsequent writes for the same session', async () => {
    const { createAffiliateOperations } = load()
    let calls = 0
    const operations = createAffiliateOperations({
      identity: () => 'session',
      createRequestId: requestIds('expired'),
      transport: async () => {
        calls++
        return { data: null, error: { status: 401, code: 'UNAUTHENTICATED' } }
      },
    })
    assert.equal((await operations.verifyNet(baseInput)).category, 'unauthenticated')
    assert.equal((await operations.verifyNet({ ...baseInput, evidence: 'next' })).category, 'unauthenticated')
    assert.equal(calls, 1)
  })

  await test('refreshes the authorized read model on a version conflict', async () => {
    const { createAffiliateOperations, affiliateOperationMessageKey } = load()
    let refreshes = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('stale'),
      transport: async request => commandResponse(request.requestId, 'conflict', 'VERSION_CHANGED'),
    })
    const result = await operations.verifyNet(baseInput, { refresh: async () => { refreshes++ } })
    assert.equal(result.category, 'conflict')
    assert.equal(affiliateOperationMessageKey(result), 'affiliateOperations.versionChanged')
    assert.equal(refreshes, 1)
  })

  await test('submits fee choices through the same request identity and refresh boundary', async () => {
    const { createAffiliateOperations } = load()
    const requests = []
    let refreshes = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('fee-draft'),
      transport: async request => {
        requests.push(request)
        return commandResponse(request.requestId, 'applied', 'FEE_DRAFT_SAVED')
      },
    })
    const input = { withdrawal: 'company', bank: 'partner', partner_transfer: 'unconfirmed' }
    const options = { refresh: async () => { refreshes++ } }
    assert.equal((await operations.saveFeeDraft(input, options)).category, 'applied')
    await operations.saveFeeDraft(input, options)
    assert.equal(requests[0].action, 'save_settings')
    assert.equal(requests[0].requestId, requests[1].requestId)
    assert.equal(requests[0].payload.feePolicy.bank, 'partner')
    assert.equal(refreshes, 2)
  })

  await test('does not refresh on a denied settings write and blocks subsequent settings commands', async () => {
    const { createAffiliateOperations } = load()
    let calls = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('fee-denied'),
      transport: async () => {
        calls++
        return { data: null, error: { status: 403, code: 'FORBIDDEN' } }
      },
    })
    const settings = { withdrawal: 'company', bank: 'partner', partner_transfer: 'unconfirmed' }
    const refresh = async () => { assert.fail('denied settings triggered refresh') }
    assert.equal((await operations.saveFeeDraft(settings, { refresh })).category, 'forbidden')
    assert.equal((await operations.savePartner({ userId: paymentId, code: 'TEST', status: 'active' }, { refresh })).category, 'forbidden')
    assert.equal(calls, 1)
  })

  await test('normalizes partner and rule drafts and reports conflicts without refreshing', async () => {
    const { createAffiliateOperations } = load()
    const requests = []
    let refreshes = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('partner', 'rule'),
      transport: async request => {
        requests.push(request)
        return request.action === 'admin_upsert'
          ? commandResponse(request.requestId, 'applied', 'PARTNER_SAVED')
          : commandResponse(request.requestId, 'conflict', 'REQUEST_CONFLICT')
      },
    })
    const options = { refresh: async () => { refreshes++ } }
    assert.equal((await operations.savePartner({ userId: paymentId, code: ' abcd ', status: 'active' }, options)).category, 'applied')
    const draft = { partnerId: '', firstPercent: '12.34', repeatPercent: '0.01', mode: 'limited', months: '2' }
    assert.equal((await operations.saveRule(draft, options)).category, 'conflict')
    assert.equal(requests[0].payload.code, 'ABCD')
    assert.equal(requests[1].payload.first_bps, 1234)
    assert.equal(requests[1].payload.repeat_bps, 1)
    assert.equal(requests[1].payload.months, 2)
    assert.equal((await operations.saveRule({ ...draft, firstPercent: '1.001' }, options)).category, 'invalid')
    assert.equal(requests.length, 2)
    assert.equal(refreshes, 1)
  })

  await test('review and release use scoped envelopes and preserve exact minor units', async () => {
    const { createAffiliateOperations } = load()
    const requests = []
    let refreshes = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('review', 'release'),
      transport: async request => {
        requests.push(request)
        if (request.action === 'release_hold') return commandResponse(request.requestId, 'conflict', 'REQUEST_CONFLICT')
        return commandResponse(request.requestId, requests.length === 1 ? 'applied' : 'replayed', 'EVENT_REVIEWED')
      },
    })
    const options = { refresh: async () => { refreshes++ } }
    const draft = { eventId: paymentId, refundedMinor: '0050', evidence: '  simulated review  ' }
    assert.equal((await operations.reviewEvent(draft, options)).category, 'applied')
    assert.equal((await operations.reviewEvent({ ...draft, refundedMinor: '50' }, options)).category, 'replayed')
    assert.equal(requests[0].requestId, requests[1].requestId)
    assert.equal(requests[0].payload.cumulative_refunded_gross_minor, 50)
    assert.equal(requests[0].payload.evidence, 'simulated review')
    assert.equal((await operations.releaseHold({ paymentId, evidence: ' review ' }, options)).category, 'conflict')
    assert.equal((await operations.reviewEvent({ ...draft, refundedMinor: '1.2' })).category, 'invalid')
    assert.equal(refreshes, 2)
    assert.equal(requests.length, 3)
  })

  await test('review scope blocks writes after 403 and discards a late hold response after account switch', async () => {
    const { createAffiliateOperations } = load()
    let identity = 'one'
    let resolve
    const seen = []
    const operations = createAffiliateOperations({
      identity: () => identity,
      createRequestId: requestIds('review-denied', 'hold-late'),
      transport: async request => {
        seen.push(request.action)
        if (request.action === 'review_event') return { data: null, error: { status: 403 } }
        return new Promise(complete => { resolve = complete })
      },
    })
    const hold = { paymentId, evidence: 'simulation' }
    const options = { refresh: async () => assert.fail('stale command refreshed data') }
    assert.equal((await operations.reviewEvent({ eventId: paymentId, refundedMinor: '', evidence: 'simulation' })).category, 'forbidden')
    assert.equal((await operations.releaseHold(hold, options)).category, 'forbidden')
    identity = 'two'
    const pending = operations.releaseHold(hold, options)
    identity = 'three'
    resolve(commandResponse('hold-late', 'applied', 'HOLD_RELEASED'))
    assert.equal((await pending).discarded, true)
    assert.deepEqual(seen, ['review_event', 'release_hold'])
  })

  await test('simulated batches submit integer thresholds and use the reviewed state snapshot', async () => {
    const { createAffiliateOperations } = load()
    const requests = []
    let refreshes = 0
    const operations = createAffiliateOperations({
      createRequestId: requestIds('create-batch', 'next-batch', 'change-batch'),
      transport: async request => {
        requests.push(request)
        return request.action === 'create_batch'
          ? commandResponse(request.requestId, 'applied', 'BATCH_CREATED')
          : commandResponse(request.requestId, 'conflict', 'VERSION_CHANGED')
      },
    })
    const options = { refresh: async () => { refreshes++ } }
    const batch = { partnerId: paymentId, currency: ' usd ', minimumMinor: '050', cutoffUtc: '2025-02-02T00:00', arrivalEvidence: 'Bank statement' }
    await operations.createBatch(batch, options)
    await operations.createBatch(batch, options)
    const result = await operations.changeBatchStatus({
      batchId: paymentId, expectedStatus: 'draft', expectedAmountMinor: 300,
      status: 'approved', receiptReference: '',
    }, options)
    assert.equal(result.category, 'conflict')
    assert.notEqual(requests[0].requestId, requests[1].requestId)
    assert.equal(requests[0].payload.min_amount, 50)
    assert.equal(requests[0].payload.simulation, true)
    assert.equal(requests[2].payload.expected_status, 'draft')
    assert.equal(requests[2].payload.expected_amount_minor, 300)
    assert.equal(refreshes, 3)
  })

  await test('keeps a receipt request ID after a lost response and reauthorizes each detail read', async () => {
    const { createAffiliateOperations } = load()
    const requests = []
    let refreshes = 0
    const operations = createAffiliateOperations({
      identity: () => 'actor',
      createRequestId: requestIds('receipt-request'),
      encodeReceipt: async () => ({ digest: 'fixture', content: 'PDF' }),
      resourceTransport: async (_endpoint, body) => {
        requests.push(body)
        if (requests.length === 1) return failure(503, 'INTERRUPTED')
        if (body.action === 'upload') return { data: { requestId: body.requestId, category: 'applied', code: 'RECEIPT_SAVED', data: { receipt_id: paymentId } }, error: null }
        if (requests.length === 3) return { data: { batch: { id: paymentId } }, error: null }
        return failure(403, 'FORBIDDEN')
      },
    })
    const file = { type: 'application/pdf', size: 3 }
    assert.equal((await operations.uploadReceipt(paymentId, file)).category, 'unknown')
    const responses = await Promise.all([
      operations.uploadReceipt(paymentId, file, async () => { refreshes++ }),
      operations.uploadReceipt(paymentId, file, async () => { refreshes++ }),
    ])
    assert.deepEqual(responses.map(response => response.category), ['applied', 'applied'])
    assert.equal(refreshes, 1)
    assert.equal(requests[0].requestId, requests[1].requestId)
    assert.equal((await operations.batchDetail(paymentId)).category, 'applied')
    assert.equal((await operations.batchDetail(paymentId)).category, 'forbidden')
    assert.equal(requests.length, 4)
  })

  await test('statement and private receipt responses cannot follow a session switch', async () => {
    const { createAffiliateOperations } = load()
    let generation = 0
    const operations = createAffiliateOperations({
      identity: () => String(generation),
      resourceTransport: async () => {
        generation++
        return { data: { private: true }, error: null }
      },
    })
    for (const request of [operations.statement(false), operations.statement(true), operations.downloadReceipt(paymentId)]) {
      const response = await request
      assert.equal(response.discarded, true)
      assert.equal(response.data, undefined)
    }
  })

  await test('CSV export reauthorizes and does not export a denied or stale detail', async () => {
    const { createAffiliateOperations } = load()
    let scope = 'actor'
    let calls = 0
    let exports = 0
    const operations = createAffiliateOperations({
      identity: () => scope,
      buildCsv: () => { exports++; return 'fixture csv' },
      resourceTransport: async () => {
        if (++calls === 2) return failure(403, 'FORBIDDEN')
        if (calls === 3) scope = 'different-account'
        return { data: { batch: { id: paymentId } }, error: null }
      },
    })
    assert.equal((await operations.batchDetail(paymentId)).category, 'applied')
    assert.equal((await operations.exportBatch(paymentId)).category, 'forbidden')
    operations.restoreAccess()
    assert.equal((await operations.exportBatch(paymentId)).discarded, true)
    assert.equal((await operations.exportBatch(paymentId)).data.csv, 'fixture csv')
    assert.equal(exports, 1)
    assert.equal(calls, 4)
  })

  await test('receipt conflicts retain the attempted request and do not refresh', async () => {
    const { createAffiliateOperations } = load()
    const operations = createAffiliateOperations({
      createRequestId: requestIds('existing-receipt'),
      encodeReceipt: async () => ({ digest: 'fixture', content: 'PNG' }),
      resourceTransport: async () => failure(409, 'REQUEST_CONFLICT'),
    })
    const result = await operations.uploadReceipt(paymentId, { type: 'image/png', size: 3 }, async () => assert.fail('conflict refreshed'))
    assert.equal(result.category, 'conflict')
    assert.equal(result.requestId, 'existing-receipt')
  })

  await test('reconciliation and pilot actions use command identity rather than direct writes', async () => {
    const { createAffiliateOperations } = load()
    const actions = []
    const success = {
      sync_payments: 'PAYMENTS_SYNCED', pilot_scenario: 'PILOT_SCENARIO_CREATED',
      pilot_event: 'PILOT_EVENT_SIMULATED', pilot_mature: 'PILOT_MATURITY_SIMULATED',
    }
    const scenario = { payment_id: paymentId, partner_id: paymentId, occurred_at: '2026-12-25T00:00:00.000Z', simulation: true }
    const operations = createAffiliateOperations({
      createRequestId: requestIds('sync', 'scenario', 'event', 'mature'),
      transport: async request => {
        actions.push(request)
        return commandResponse(request.requestId, 'applied', success[request.action], scenario)
      },
    })
    await operations.syncPayments()
    assert.equal((await operations.createPilotScenario(paymentId)).data.payment_id, paymentId)
    const event = { paymentId, kind: 'dispute', amountMinor: 5000, occurredAt: scenario.occurred_at,
      eventType: 'dispute.opened', resourceId: 'pilot_sim_fixture' }
    await operations.sendPilotEvent(event)
    await operations.sendPilotEvent(event)
    await operations.maturePilotScenario(paymentId)
    assert.deepEqual(actions.map(x => x.action), ['sync_payments', 'pilot_scenario', 'pilot_event', 'pilot_event', 'pilot_mature'])
    assert.equal(actions[2].requestId, actions[3].requestId)
    assert.equal(actions[3].payload.event_type, 'dispute.opened')
  })

  console.log(`Passed ${count} affiliate operations checks`)
})().catch(error => {
  console.error(error.message)
  process.exit(1)
})
