import type { AffiliateBatchDetail, AffiliateOverview, LookupResult } from '@/types/affiliate'
import type { TranslationKey } from '@/i18n'

export type AffiliateCommandCategory =
  | 'applied'
  | 'replayed'
  | 'invalid'
  | 'conflict'
  | 'unauthenticated'
  | 'forbidden'
  | 'retryable'
  | 'unknown'

export interface AffiliateOperationError {
  message: string
  code?: string
  status?: number
  requestId?: string
  fieldErrors?: Record<string, string>
}

export interface AffiliateTransportResponse<T> {
  data: T | null
  error: AffiliateOperationError | null
}

type AffiliateAction = 'propose_policy' | 'approve_policy' | 'verify_net' | 'save_settings' | 'admin_upsert' | 'save_rules' | 'review_event' | 'release_hold' | 'create_batch' | 'batch_status' | 'sync_payments' | 'pilot_scenario' | 'pilot_event' | 'pilot_mature'
const SUCCESS_CODE: Record<AffiliateAction, string> = {
  verify_net: 'NET_VERIFIED',
  save_settings: 'FEE_DRAFT_SAVED',
  admin_upsert: 'PARTNER_SAVED',
  save_rules: 'RULE_SAVED',
  propose_policy: 'RULE_SAVED',
  approve_policy: 'RULE_SAVED',
  review_event: 'EVENT_REVIEWED',
  release_hold: 'HOLD_RELEASED',
  create_batch: 'BATCH_CREATED',
  batch_status: 'BATCH_STATUS_SAVED',
  sync_payments: 'PAYMENTS_SYNCED',
  pilot_scenario: 'PILOT_SCENARIO_CREATED',
  pilot_event: 'PILOT_EVENT_SIMULATED',
  pilot_mature: 'PILOT_MATURITY_SIMULATED',
}

export interface AffiliateCommandEnvelope {
  action: AffiliateAction
  requestId: string
  payload: Record<string, unknown>
}

export interface AffiliateCommandEnvelopeResponse<T = unknown> {
  requestId: string
  category: 'applied' | 'replayed' | 'conflict' | 'unknown'
  code: string
  data?: T
}

export type AffiliateOperationTransport = (
  body: AffiliateCommandEnvelope,
) => Promise<AffiliateTransportResponse<AffiliateCommandEnvelopeResponse<unknown>>>

export type VerifyNetField =
  | 'paymentId'
  | 'currency'
  | 'grossMinor'
  | 'taxMinor'
  | 'paymentFeeMinor'
  | 'fxFeeMinor'
  | 'evidence'

export interface VerifyNetInput {
  paymentId: string
  currency: string
  grossMinor: number | string
  taxMinor: number | string
  paymentFeeMinor: number | string
  fxFeeMinor: number | string
  evidence: string
  correction?: boolean
  expectedVersion?: string
  expectedState?: 'pending_net' | 'verified' | 'held'
}

export interface AffiliateCommandResult<T = unknown> {
  category: AffiliateCommandCategory
  code: string
  message: string
  requestId: string
  data?: T
  fieldErrors?: Partial<Record<VerifyNetField, string>>
  refreshFailed?: boolean
  discarded?: boolean
}

export interface VerifyNetOptions {
  refresh?: () => Promise<void>
  newIntent?: boolean
}

export interface AffiliateReceipt {
  id: string
  mime: string
  size: number
  created_at: string
}

type ResourceEndpoint = 'affiliate' | 'affiliate-receipts'

export interface AffiliateOperationsDeps {
  resourceTransport?: <T>(endpoint: ResourceEndpoint, body: Record<string, unknown>) => Promise<AffiliateTransportResponse<T>>
  encodeReceipt?: (file: File) => Promise<{ digest: string; content: string }>
  buildCsv?: (detail: AffiliateBatchDetail) => string
  transport: AffiliateOperationTransport
  createRequestId?: () => string
  identity?: () => string | null
  storageIdentity?: () => string | null
  storage?: Pick<Storage, 'getItem' | 'setItem'>
  removeStoredRequest?: (key: string) => void
  digestIntent?: (intent: string) => Promise<string>
}

interface RuleDraft {
  partnerId: string
  firstPercent: string
  repeatPercent: string
  mode: string
  months: string
}

interface PartnerDraft {
  userId: string
  code: string
  status: string
}

interface ReviewEventDraft {
  eventId: string
  refundedMinor: string
  evidence: string
}

interface ReleaseHoldDraft {
  paymentId: string
  evidence: string
}

interface BatchDraft {
  partnerId: string
  currency: string
  minimumMinor: string
  cutoffUtc: string
  arrivalEvidence: string
}

interface BatchStatusDraft {
  expectedDigest?: string
  changeAccount?: boolean
  batchId: string
  expectedStatus: string
  expectedAmountMinor: number
  status: string
  lookup?: { reference: string; version: number; result: LookupResult; amount_minor?: number; currency?: string }
  receiptReference: string
}

export interface PilotScenario {
  payment_id: string
  partner_id: string
  occurred_at: string
  simulation: true
}

interface PilotEventDraft {
  paymentId: string
  kind: 'succeeded' | 'refund' | 'dispute'
  amountMinor: number
  occurredAt: string
  eventType?: string
  resourceId?: string
}

export interface AffiliateOperations {
  syncPayments(options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  createPilotScenario(partnerId: string, options?: VerifyNetOptions): Promise<AffiliateCommandResult<PilotScenario>>
  sendPilotEvent(event: PilotEventDraft, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  maturePilotScenario(paymentId: string, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  statement(admin: boolean): Promise<AffiliateCommandResult<Record<string, unknown>>>
  batchDetail(batchId: string): Promise<AffiliateCommandResult<AffiliateBatchDetail>>
  exportBatch(batchId: string): Promise<AffiliateCommandResult<{ detail: AffiliateBatchDetail; csv: string }>>
  reconcileReceipt(input: {
    batch_id: string; receipt_id: string; channel_id: string; amount_minor: number; currency: string; receipt_reference: string
  }): Promise<AffiliateCommandResult<{ channel_id: string }>>
  listReceipts(batchId: string): Promise<AffiliateCommandResult<{ receipts: AffiliateReceipt[] }>>
  downloadReceipt(receiptId: string): Promise<AffiliateCommandResult<Blob>>
  uploadReceipt(batchId: string, file: File, refresh?: () => Promise<void>): Promise<AffiliateCommandResult<{ receipt_id: string }>>
  createBatch(input: BatchDraft, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  changeBatchStatus(input: BatchStatusDraft, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  reviewEvent(input: ReviewEventDraft, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  releaseHold(input: ReleaseHoldDraft, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  savePartner(input: PartnerDraft, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  changePolicy(action: 'propose_policy' | 'approve_policy', input: Record<string, unknown>, options: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  saveRule(input: RuleDraft, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  restoreAccess(): void
  saveFeeDraft(input: Record<string, string>, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
  verifyNet(input: VerifyNetInput, options?: VerifyNetOptions): Promise<AffiliateCommandResult<AffiliateOverview>>
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CURRENCY = /^[A-Z]{3}$/

function defaultCreateRequestId(): string {
  if (!globalThis.crypto || typeof globalThis.crypto.randomUUID !== 'function') {
    throw new Error('A request ID generator is required in this environment')
  }
  return globalThis.crypto.randomUUID()
}

function amount(value: number | string): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? value : null
  }
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!/^\d+$/.test(text)) return null
  const parsed = Number(text)
  return Number.isSafeInteger(parsed) ? parsed : null
}

function normalizeVerifyNet(input: VerifyNetInput): {
  payload: Record<string, unknown> | null
  fieldErrors: Partial<Record<VerifyNetField, string>>
} {
  const fieldErrors: Partial<Record<VerifyNetField, string>> = {}
  const paymentId = typeof input.paymentId === 'string' ? input.paymentId.trim() : ''
  const currency = typeof input.currency === 'string' ? input.currency.trim().toUpperCase() : ''
  const evidence = typeof input.evidence === 'string' ? input.evidence.trim() : ''
  const taxMinor = amount(input.taxMinor)
  const paymentFeeMinor = amount(input.paymentFeeMinor)
  const fxFeeMinor = amount(input.fxFeeMinor)
  const grossMinor = amount(input.grossMinor)

  if (!paymentId) fieldErrors.paymentId = 'REQUIRED'
  else if (!UUID.test(paymentId)) fieldErrors.paymentId = 'INVALID_PAYMENT_ID'
  if (!currency) fieldErrors.currency = 'REQUIRED'
  else if (!CURRENCY.test(currency)) fieldErrors.currency = 'INVALID_CURRENCY'
  if (grossMinor === null) fieldErrors.grossMinor = input.grossMinor === '' ? 'REQUIRED' : 'INVALID_AMOUNT'
  if (taxMinor === null) fieldErrors.taxMinor = input.taxMinor === '' ? 'REQUIRED' : 'INVALID_AMOUNT'
  if (paymentFeeMinor === null) fieldErrors.paymentFeeMinor = input.paymentFeeMinor === '' ? 'REQUIRED' : 'INVALID_AMOUNT'
  if (fxFeeMinor === null) fieldErrors.fxFeeMinor = input.fxFeeMinor === '' ? 'REQUIRED' : 'INVALID_AMOUNT'
  if (!evidence) fieldErrors.evidence = 'REQUIRED'
  else if (evidence.length < 3) fieldErrors.evidence = 'EVIDENCE_TOO_SHORT'

  if (Object.keys(fieldErrors).length > 0) return { payload: null, fieldErrors }

  return {
    payload: {
      payment_id: paymentId.toLowerCase(),
      currency,
      gross_minor: grossMinor,
      tax_minor: taxMinor,
      payment_fee_minor: paymentFeeMinor,
      fx_fee_minor: fxFeeMinor,
      evidence,
      simulation: true,
      ...(input.correction ? { correction: true } : {}),
      ...(input.expectedVersion ? { expected_version: input.expectedVersion } : {}),
      ...(input.expectedState ? { expected_state: input.expectedState } : {}),
    },
    fieldErrors,
  }
}

function resultFromEnvelope(
  requestId: string,
  envelope: AffiliateCommandEnvelopeResponse<unknown>,
  action: AffiliateAction,
): AffiliateCommandResult<AffiliateOverview> {
  if (!envelope || envelope.requestId !== requestId || typeof envelope.code !== 'string') {
    return {
      category: 'unknown',
      code: 'INVALID_RESPONSE',
      message: '',
      requestId,
    }
  }
  if (envelope.category === 'unknown' && envelope.code === 'AWAITING_RECEIPT') {
    return { category: 'unknown', code: envelope.code, message: '', requestId }
  }
  if (envelope.category === 'conflict') {
    return { category: 'conflict', code: envelope.code, message: '', requestId }
  }
  if (envelope.code !== SUCCESS_CODE[action] || (envelope.category !== 'applied' && envelope.category !== 'replayed')) {
    return { category: 'unknown', code: 'INVALID_RESPONSE', message: '', requestId }
  }
  return {
    category: envelope.category,
    code: envelope.code,
    message: '',
    requestId,
    data: envelope.data as AffiliateOverview | undefined,
  }
}

const SERVER_FIELD_NAMES: Record<string, VerifyNetField> = {
  payment_id: 'paymentId',
  currency: 'currency',
  gross_minor: 'grossMinor',
  tax_minor: 'taxMinor',
  payment_fee_minor: 'paymentFeeMinor',
  fx_fee_minor: 'fxFeeMinor',
  evidence: 'evidence',
}

function fieldErrorsFromServer(source?: Record<string, string>): Partial<Record<VerifyNetField, string>> | undefined {
  if (!source) return undefined
  const errors: Partial<Record<VerifyNetField, string>> = {}
  for (const [serverField, code] of Object.entries(source)) {
    const field = SERVER_FIELD_NAMES[serverField]
    if (field && typeof code === 'string') errors[field] = code
  }
  return Object.keys(errors).length > 0 ? errors : undefined
}

function resultFromError<T = AffiliateOverview>(
  requestId: string,
  error: AffiliateOperationError,
): AffiliateCommandResult<T> {
  const status = error.status
  if (error.code === 'AWAITING_RECEIPT' && error.requestId === requestId) {
    return { category: 'unknown', code: error.code, message: '', requestId }
  }
  if (status === 401) {
    return { category: 'unauthenticated', code: error.code || 'UNAUTHENTICATED', message: error.message, requestId }
  }
  if (status === 403) {
    return { category: 'forbidden', code: error.code || 'FORBIDDEN', message: error.message, requestId }
  }
  if (status === 409) {
    return { category: 'conflict', code: error.code || 'REQUEST_CONFLICT', message: error.message, requestId }
  }
  if (status === 429 && error.code === 'RATE_LIMITED') {
    return { category: 'retryable', code: error.code || 'RATE_LIMITED', message: error.message, requestId }
  }
  if (status === undefined || status === 429 || status >= 500) {
    return {
      category: 'unknown',
      code: error.code || 'RESPONSE_UNCONFIRMED',
      message: error.message,
      requestId,
    }
  }
  const result: AffiliateCommandResult<T> = {
    category: 'invalid',
    code: error.code || 'INVALID_INPUT',
    message: error.message,
    requestId,
  }
  const fieldErrors = fieldErrorsFromServer(error.fieldErrors)
  if (fieldErrors) result.fieldErrors = fieldErrors
  return result
}

export function affiliateOperationMessageKey(result: AffiliateCommandResult): TranslationKey {
  if (result.category === 'unauthenticated') return 'affiliateOperations.unauthenticated'
  if (result.category === 'forbidden') return 'affiliateOperations.forbidden'
  if (result.category === 'retryable') return 'affiliateOperations.rateLimited'
  if (result.category === 'conflict') {
    if (result.code === 'BATCH_TRANSITION_REJECTED') return 'affiliateOperations.batchTransitionRejected'
    return result.code === 'VERSION_CHANGED' ? 'affiliateOperations.versionChanged' : 'affiliateOperations.requestConflict'
  }
  if (result.code === 'INVALID_RECEIPT_FILE') return 'affiliateOperations.invalidReceiptFile'
  if (result.category === 'invalid') return 'affiliateOperations.invalidInput'
  if (result.category === 'unknown') {
    if (result.code === 'AWAITING_RECEIPT') return 'affiliateOperations.awaitingReceipt'
    if (result.code === 'NETWORK_ERROR') return 'affiliateOperations.networkError'
    if (result.code === 'INVALID_RESPONSE') return 'affiliateOperations.invalidResponse'
    return 'affiliateOperations.responseUnconfirmed'
  }
  if (result.code === 'RECEIPT_SAVED') return 'affiliateOperations.receiptSaved'
  if (result.code === 'PAYMENTS_SYNCED') return 'affiliateOperations.paymentsSynced'
  if (['PILOT_SCENARIO_CREATED', 'PILOT_EVENT_SIMULATED', 'PILOT_MATURITY_SIMULATED'].includes(result.code)) return 'affiliateOperations.pilotApplied'
  if (result.code === 'BATCH_CREATED') return 'affiliateOperations.batchCreated'
  if (result.code === 'BATCH_STATUS_SAVED') return 'affiliateOperations.batchStatusSaved'
  if (result.code === 'EVENT_REVIEWED') return 'affiliateOperations.eventReviewed'
  if (result.code === 'HOLD_RELEASED') return 'affiliateOperations.holdReleased'
  if (result.code === 'PARTNER_SAVED') return 'affiliateOperations.partnerSaved'
  if (result.code === 'RULE_SAVED') return 'affiliateOperations.ruleSaved'
  if (result.code === 'FEE_DRAFT_SAVED') return 'affiliateOperations.feeDraftSaved'
  if (result.code === 'NET_VERIFIED') {
    return result.category === 'replayed'
      ? 'affiliateOperations.replayedNet'
      : 'affiliateOperations.netVerified'
  }
  return 'affiliateOperations.invalidResponse'
}

const FIELD_MESSAGE_KEYS: Record<string, TranslationKey> = {
  REQUIRED: 'affiliateOperations.required',
  INVALID_PAYMENT_ID: 'affiliateOperations.invalidPaymentId',
  INVALID_CURRENCY: 'affiliateOperations.invalidCurrency',
  INVALID_AMOUNT: 'affiliateOperations.invalidAmount',
  EVIDENCE_TOO_SHORT: 'affiliateOperations.evidenceTooShort',
  PAYMENT_NOT_FOUND: 'affiliateOperations.paymentNotFound',
  NOT_TEST_ORDER: 'affiliateOperations.notTestOrder',
  UNSUPPORTED_CURRENCY: 'affiliateOperations.unsupportedCurrency',
  CURRENCY_MISMATCH: 'affiliateOperations.currencyMismatch',
  GROSS_MISMATCH: 'affiliateOperations.grossMismatch',
  FEES_EXCEED_GROSS: 'affiliateOperations.feesExceedGross',
}

export function affiliateFieldMessageKey(code: string | undefined): TranslationKey {
  return (code && FIELD_MESSAGE_KEYS[code]) || 'affiliateOperations.invalidInput'
}

export function createAffiliateOperations(deps: AffiliateOperationsDeps): AffiliateOperations {
  const createRequestId = deps.createRequestId || defaultCreateRequestId
  const requestIds = new Map<string, string>()
  const terminal = new Set<string>()
  const awaiting = new Map<string, string>()
  const blocked = new Map<string | null | undefined, AffiliateCommandResult<never>>()
  const inFlight = new Map<string, Promise<AffiliateCommandResult<AffiliateOverview>>>()

  async function verifyNet(
    input: VerifyNetInput,
    options: VerifyNetOptions = {},
  ): Promise<AffiliateCommandResult<AffiliateOverview>> {
    const normalized = normalizeVerifyNet(input)
    const payload = normalized.payload
    if (!payload) {
      return {
        category: 'invalid',
        code: 'INVALID_INPUT',
        message: '',
        requestId: createRequestId(),
        fieldErrors: normalized.fieldErrors,
      }
    }

    return submit('verify_net', payload, options)
  }

  const invalidDraft = (): AffiliateCommandResult<AffiliateOverview> => ({
    category: 'invalid', code: 'INVALID_INPUT', message: '', requestId: '',
  })

  function percentToBps(input: string): number | null {
    const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(input.trim())
    if (!match) return null
    const bps = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
    return bps <= 10000 ? bps : null
  }

  async function savePartner(input: PartnerDraft, options: VerifyNetOptions = {}) {
    const userId = input.userId.trim().toLowerCase()
    const code = input.code.trim().toUpperCase()
    if (!UUID.test(userId) || !/^[A-Z0-9_-]{4,64}$/.test(code)
      || !['pending', 'active', 'suspended', 'terminated'].includes(input.status)) return invalidDraft()
    return submit('admin_upsert', { user_id: userId, code, status: input.status }, options)
  }

  async function saveRule(input: RuleDraft, options: VerifyNetOptions = {}) {
    const partnerId = input.partnerId.trim().toLowerCase()
    const firstBps = percentToBps(input.firstPercent)
    const repeatBps = percentToBps(input.repeatPercent)
    const months = input.mode === 'limited' ? amount(input.months) : null
    if ((partnerId && !UUID.test(partnerId)) || firstBps === null || repeatBps === null
      || !['first_only', 'limited', 'lifetime'].includes(input.mode)
      || (input.mode === 'limited' && (months === null || months < 1 || months > 120))) return invalidDraft()
    return submit('save_rules', {
      partner_id: partnerId || null, first_bps: firstBps, repeat_bps: repeatBps,
      mode: input.mode, months,
    }, options)
  }

  async function reviewEvent(input: ReviewEventDraft, options: VerifyNetOptions = {}) {
    const eventId = input.eventId.trim().toLowerCase()
    const evidence = input.evidence.trim()
    const hasAmount = input.refundedMinor.trim() !== ''
    const refundedMinor = hasAmount ? amount(input.refundedMinor) : null
    if (!UUID.test(eventId) || evidence.length < 3 || (hasAmount && refundedMinor === null)) return invalidDraft()
    return submit('review_event', {
      event_id: eventId, evidence, simulation: true,
      ...(hasAmount ? { cumulative_refunded_gross_minor: refundedMinor } : {}),
    }, options)
  }

  async function releaseHold(input: ReleaseHoldDraft, options: VerifyNetOptions = {}) {
    const paymentId = input.paymentId.trim().toLowerCase()
    const evidence = input.evidence.trim()
    if (!UUID.test(paymentId) || evidence.length < 3) return invalidDraft()
    return submit('release_hold', { payment_id: paymentId, evidence, simulation: true }, options)
  }

  async function createBatch(input: BatchDraft, options: VerifyNetOptions = {}) {
    const partnerId = input.partnerId.trim().toLowerCase()
    const currency = input.currency.trim().toUpperCase()
    const minimum = amount(input.minimumMinor)
    const evidence = input.arrivalEvidence.trim()
    const cutoff = Date.parse(input.cutoffUtc + 'Z')
    if (!UUID.test(partnerId) || currency !== 'USD' || minimum === null
      || !Number.isFinite(cutoff) || cutoff > Date.now() || evidence.length < 3 || evidence.length > 500) return invalidDraft()
    return submit('create_batch', { partner_id: partnerId, currency, min_amount: minimum,
      cutoff_at: new Date(cutoff).toISOString(), arrival_evidence: evidence, simulation: true }, options)
  }

  async function changeBatchStatus(input: BatchStatusDraft, options: VerifyNetOptions = {}) {
    const batchId = input.batchId.trim().toLowerCase()
    const statuses = ['draft', 'approved', 'submitted', 'unknown', 'failed', 'paid_simulated']
    if (!UUID.test(batchId) || !statuses.includes(input.expectedStatus) || !statuses.includes(input.status)
      || amount(input.expectedAmountMinor) === null) return invalidDraft()
    return submit('batch_status', {
      ...(input.lookup && { lookup: input.lookup }),
      expected_digest: input.expectedDigest ?? null, change_account: !!input.changeAccount,
      batch_id: batchId, expected_status: input.expectedStatus, expected_amount_minor: input.expectedAmountMinor,
      status: input.status, receipt_reference: input.receiptReference.trim(), simulation: true,
    }, options)
  }

  async function saveFeeDraft(input: Record<string, string>, options: VerifyNetOptions = {}) {
    const feePolicy = {
      withdrawal: input.withdrawal,
      bank: input.bank,
      partner_transfer: input.partner_transfer,
    }
    if (Object.values(feePolicy).some(value => !['company', 'partner', 'unconfirmed'].includes(value))) {
      return invalidDraft()
    }
    return submit('save_settings', { feePolicy }, options)
  }

  async function submit(
    action: AffiliateAction,
    payload: Record<string, unknown>,
    options: VerifyNetOptions,
  ): Promise<AffiliateCommandResult<AffiliateOverview>> {
    const identity = deps.identity?.()
    const scopeChanged = () => deps.identity?.() !== identity || blocked.has(identity)
    const discard = (requestId: string): AffiliateCommandResult<AffiliateOverview> => ({
      category: 'unknown', code: 'SCOPE_CHANGED', message: '', requestId, discarded: true,
    })
    if (identity === null) return discard('')
    const accessFailure = blocked.get(identity)
    if (accessFailure) return accessFailure
    const intentKey = JSON.stringify([identity, action, payload])
    const targetKey = JSON.stringify(action === 'verify_net'
      ? [deps.storageIdentity?.() ?? identity, payload.payment_id]
      : [deps.storageIdentity?.() ?? identity, action, payload.payment_id])
    let pendingKey: string | undefined
    let storageKey: string | undefined
    if (deps.storage && deps.digestIntent) {
      try {
        pendingKey = 'affiliate.awaiting-receipt.' + await deps.digestIntent(targetKey)
        storageKey = 'affiliate.verify-net.' + await deps.digestIntent(JSON.stringify(action === 'verify_net'
          ? [deps.storageIdentity?.() ?? identity, payload]
          : [deps.storageIdentity?.() ?? identity, action, payload]))
      } catch {
        // Keep the in-memory request ID if storage or hashing is unavailable.
      }
      if (scopeChanged()) return discard('')
    }
    let awaitingId = awaiting.get(targetKey)
    if (!awaitingId && pendingKey) {
      try {
        awaitingId = deps.storage?.getItem(pendingKey) ?? undefined
      } catch {
        // In-memory reservations still block resubmission.
      }
    }
    if (awaitingId) return { category: 'unknown', code: 'AWAITING_RECEIPT', message: '', requestId: awaitingId }
    const lostAccess = blocked.get(identity)
    if (lostAccess) return lostAccess
    const running = inFlight.get(intentKey)
    if (running) return running
    let requestId = requestIds.get(intentKey)
    if (!requestId && storageKey) {
      try {
        const stored = deps.storage?.getItem(storageKey)
        if (stored && UUID.test(stored)) requestId = stored
      } catch {
        // Storage can be disabled by the browser.
      }
    }
    if (!requestId || (options.newIntent && terminal.delete(intentKey))) {
      requestId = createRequestId()
      if (storageKey) {
        try {
          deps.storage?.setItem(storageKey, requestId)
        } catch {
          // In-memory retries can still retain the request ID.
        }
      }
    }
    requestIds.set(intentKey, requestId)

    const pending = (async (): Promise<AffiliateCommandResult<AffiliateOverview>> => {
      let response: AffiliateTransportResponse<AffiliateCommandEnvelopeResponse<unknown>>
      try {
        response = await deps.transport({
          action,
          requestId,
          payload,
        })
      } catch (error) {
        if (scopeChanged()) return discard(requestId)
        const message = error instanceof Error ? error.message : String(error)
        return {
          category: 'unknown',
          code: 'NETWORK_ERROR',
          message,
          requestId,
        }
      }

      if (scopeChanged()) return discard(requestId)
      const result = response.error
        ? resultFromError(requestId, response.error)
        : response.data
          ? resultFromEnvelope(requestId, response.data, action)
          : { category: 'unknown' as const, code: 'INVALID_RESPONSE', message: '', requestId }
      if (result.code === 'AWAITING_RECEIPT') {
        awaiting.set(targetKey, requestId)
        if (pendingKey) {
          try {
            deps.storage?.setItem(pendingKey, requestId)
          } catch {
            // In-memory reservations still block resubmission.
          }
        }
      }
      if (result.category === 'unauthenticated' || result.category === 'forbidden') {
        blocked.set(identity, { category: result.category, code: result.code, message: result.message, requestId })
        const prefix = JSON.stringify([identity]).slice(0, -1) + ','
        for (const key of requestIds.keys()) {
          if (key.startsWith(prefix)) {
            requestIds.delete(key)
            terminal.delete(key)
          }
        }
        return result
      }
      if (result.category === 'applied' || result.category === 'replayed' || result.category === 'conflict' || result.category === 'invalid') {
        terminal.add(intentKey)
      }
      if (action === 'create_batch' && (result.category === 'applied' || result.category === 'replayed')) {
        requestIds.delete(intentKey)
        terminal.delete(intentKey)
        if (storageKey) {
          try { deps.removeStoredRequest?.(storageKey) } catch { /* The server receipt remains replayable. */ }
        }
      }
      const shouldRefresh = result.category === 'applied' || result.category === 'replayed'
        || (result.category === 'conflict' && result.code === 'VERSION_CHANGED')
      if (shouldRefresh && options.refresh) {
        try {
          await options.refresh()
        } catch {
          return scopeChanged() ? discard(requestId) : { ...result, refreshFailed: true }
        }
      }
      return scopeChanged() ? discard(requestId) : result
    })()

    inFlight.set(intentKey, pending)
    try {
      return await pending
    } finally {
      if (inFlight.get(intentKey) === pending) inFlight.delete(intentKey)
    }
  }

  async function createPilotScenario(partnerId: string, options: VerifyNetOptions = {}): Promise<AffiliateCommandResult<PilotScenario>> {
    if (!UUID.test(partnerId)) return { category: 'invalid', code: 'INVALID_INPUT', message: '', requestId: '' }
    const { data, ...result } = await submit('pilot_scenario', { partner_id: partnerId.toLowerCase() }, options)
    if (!data) return result
    const scenario = data as unknown as PilotScenario
    if (scenario.simulation !== true || !UUID.test(scenario.payment_id) || typeof scenario.occurred_at !== 'string') {
      return { ...result, category: 'unknown', code: 'INVALID_RESPONSE' }
    }
    return { ...result, data: scenario }
  }

  async function sendPilotEvent(event: PilotEventDraft, options: VerifyNetOptions = {}) {
    const occurred = Date.parse(event.occurredAt)
    if (!UUID.test(event.paymentId) || !amount(event.amountMinor) || !Number.isFinite(occurred)
      || !['succeeded', 'refund', 'dispute'].includes(event.kind)) return invalidDraft()
    if (event.kind !== 'succeeded' && (!event.eventType || !event.resourceId?.startsWith('pilot_sim_'))) return invalidDraft()
    return submit('pilot_event', {
      payment_id: event.paymentId.toLowerCase(), event_action: event.kind, amount_minor: event.amountMinor,
      occurred_at: new Date(occurred).toISOString(),
      ...(event.kind === 'succeeded' ? {} : { event_type: event.eventType, provider_event_id: event.resourceId }),
    }, options)
  }

  const receiptUploads = new Map<string, Promise<AffiliateCommandResult<{ receipt_id: string }>>>()
  const receiptRequests = new Map<string, string>()

  function discarded<T>(requestId = ''): AffiliateCommandResult<T> {
    return { category: 'unknown', code: 'SCOPE_CHANGED', message: '', discarded: true, requestId }
  }

  async function resource<T>(
    endpoint: ResourceEndpoint, body: Record<string, unknown>, code: string,
    requestId = '', scope = deps.identity?.(),
  ): Promise<AffiliateCommandResult<T>> {
    if (scope === null || scope !== deps.identity?.()) return discarded(requestId)
    const denied = blocked.get(scope)
    if (denied) return denied
    try {
      const response = await deps.resourceTransport?.<T>(endpoint, body)
      if (scope !== deps.identity?.() || blocked.has(scope)) return discarded(requestId)
      if (response?.error) {
        const result = resultFromError<never>(requestId, response.error)
        if (result.category === 'unauthenticated' || result.category === 'forbidden') blocked.set(scope, result)
        return result
      }
      if (response?.data != null) return { category: 'applied', code, requestId, message: '', data: response.data }
    } catch {
      if (scope !== deps.identity?.() || blocked.has(scope)) return discarded(requestId)
    }
    return { category: 'unknown', code: 'RESPONSE_UNCONFIRMED', message: '', requestId }
  }

  async function batchDetail(batchId: string): Promise<AffiliateCommandResult<AffiliateBatchDetail>> {
    const result = await resource<AffiliateBatchDetail>('affiliate', { action: 'batch_detail', batch_id: batchId }, 'BATCH_DETAIL')
    if (result.data && result.data.batch?.id !== batchId) {
      return { category: 'unknown', code: 'INVALID_RESPONSE', message: '', requestId: '' }
    }
    return result
  }

  async function exportBatch(batchId: string): Promise<AffiliateCommandResult<{ detail: AffiliateBatchDetail; csv: string }>> {
    const scope = deps.identity?.()
    const { data, ...result } = await batchDetail(batchId)
    if (scope !== deps.identity?.()) return discarded()
    if (!data) return result
    try {
      if (!deps.buildCsv) throw new Error('CSV unavailable')
      return { ...result, data: { detail: data, csv: deps.buildCsv(data) } }
    } catch {
      return { category: 'invalid', code: 'INCOMPLETE_BATCH', message: '', requestId: '' }
    }
  }

  async function uploadReceipt(batchId: string, file: File, refresh?: () => Promise<void>): Promise<AffiliateCommandResult<{ receipt_id: string }>> {
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
      return { category: 'invalid', code: 'INVALID_RECEIPT_FILE', message: '', requestId: '' }
    }
    const scope = deps.identity?.()
    const actor = deps.storageIdentity?.() ?? scope
    if (scope === null) return discarded()
    const denied = blocked.get(scope)
    if (denied) return denied
    let encoded
    try { encoded = await deps.encodeReceipt?.(file) } catch { /* The file could not be read. */ }
    if (scope !== deps.identity?.()) return discarded()
    if (blocked.has(scope)) return discarded()
    if (!encoded) return { category: 'invalid', code: 'INVALID_RECEIPT_FILE', message: '', requestId: '' }
    const key = `affiliate-receipt:${actor}:${batchId}:${encoded.digest}`
    const uploadKey = JSON.stringify([scope, key])
    const running = receiptUploads.get(uploadKey)
    if (running) return running
    let requestId = receiptRequests.get(key)
    try { requestId ||= deps.storage?.getItem(key) ?? undefined } catch { /* Use the in-memory request. */ }
    requestId ||= createRequestId()
    receiptRequests.set(key, requestId)
    try { deps.storage?.setItem(key, requestId) } catch { /* Use the in-memory request. */ }
    const upload = (async (): Promise<AffiliateCommandResult<{ receipt_id: string }>> => {
      const result = await resource<{ requestId: string; category: 'applied' | 'replayed'; code: string; data: { receipt_id: string } }>('affiliate-receipts', {
        action: 'upload', requestId, payload: { batch_id: batchId, mime: file.type, content: encoded.content },
      }, 'RECEIPT_SAVED', requestId, scope)
      if (result.data?.requestId !== requestId || result.data.code !== 'RECEIPT_SAVED' || !['applied', 'replayed'].includes(result.data.category) || !UUID.test(result.data.data?.receipt_id)) {
        return result.category === 'applied' ? { category: 'unknown', code: 'INVALID_RESPONSE', message: '', requestId } : { ...result, data: undefined }
      }
      const saved = { ...result, category: result.data.category, data: result.data.data }
      receiptRequests.delete(key)
      try { deps.removeStoredRequest?.(key) } catch { /* The committed receipt remains replayable. */ }
      try { await refresh?.() } catch { return scope !== deps.identity?.() ? discarded(requestId) : { ...saved, refreshFailed: true } }
      return scope !== deps.identity?.() ? discarded(requestId) : saved
    })()
    receiptUploads.set(uploadKey, upload)
    try {
      return await upload
    } finally {
      receiptUploads.delete(uploadKey)
    }
  }

  return {
    syncPayments: options => submit('sync_payments', {}, options ?? {}),
    createPilotScenario,
    sendPilotEvent,
    maturePilotScenario: (paymentId, options) => UUID.test(paymentId)
      ? submit('pilot_mature', { payment_id: paymentId.toLowerCase() }, options ?? {})
      : Promise.resolve(invalidDraft()),
    batchDetail, exportBatch, uploadReceipt,
    statement: admin => resource('affiliate', { action: admin ? 'audit_statement' : 'partner_statement' }, 'STATEMENT'),
    reconcileReceipt: input => resource('affiliate-receipts', { ...input, action: 'reconcile' }, 'RECONCILED'),
    listReceipts: batchId => resource('affiliate-receipts', { action: 'list', batch_id: batchId }, 'RECEIPTS_LISTED'),
    downloadReceipt: receiptId => resource('affiliate-receipts', { action: 'download', receipt_id: receiptId }, 'RECEIPT_DOWNLOADED'),
    changePolicy: submit, verifyNet, saveFeeDraft, savePartner, saveRule, reviewEvent, releaseHold, createBatch, changeBatchStatus, restoreAccess: () => { blocked.delete(deps.identity?.()) } }
}


export async function bindAffiliateSignup(
  intentToken: string,
  transport: (command: { action: 'bind_signup'; requestId: string; payload: { intent_token: string } }) => Promise<AffiliateCommandEnvelopeResponse<{ bound: boolean; reason: string }> | null>,
) {
  if (!UUID.test(intentToken)) return null
  const requestId = intentToken.toLowerCase()
  const result = await transport({ action: 'bind_signup', requestId, payload: { intent_token: requestId } })
  return result?.requestId === requestId && result.code === 'SIGNUP_BINDING_CHECKED'
    && (result.category === 'applied' || result.category === 'replayed') ? result.data ?? null : null
}
