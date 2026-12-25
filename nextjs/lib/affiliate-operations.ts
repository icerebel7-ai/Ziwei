import type { AffiliateOverview } from '@/types/affiliate'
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

export interface AffiliateCommandEnvelope {
  action: 'verify_net'
  requestId: string
  payload: Record<string, unknown>
}

export interface AffiliateCommandEnvelopeResponse<T = unknown> {
  requestId: string
  category: 'applied' | 'replayed' | 'conflict'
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
}

export interface AffiliateCommandResult<T = unknown> {
  category: AffiliateCommandCategory
  code: string
  message: string
  requestId: string
  data?: T
  fieldErrors?: Partial<Record<VerifyNetField, string>>
  refreshFailed?: boolean
}

export interface VerifyNetOptions {
  refresh?: () => Promise<void>
}

export interface AffiliateOperationsDeps {
  transport: AffiliateOperationTransport
  createRequestId?: () => string
}

export interface AffiliateOperations {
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
    },
    fieldErrors,
  }
}

function resultFromEnvelope(
  requestId: string,
  envelope: AffiliateCommandEnvelopeResponse<unknown>,
): AffiliateCommandResult<AffiliateOverview> {
  if (!envelope || envelope.requestId !== requestId || typeof envelope.code !== 'string') {
    return {
      category: 'unknown',
      code: 'INVALID_RESPONSE',
      message: '',
      requestId,
    }
  }
  if (envelope.category === 'conflict') {
    return { category: 'conflict', code: envelope.code, message: '', requestId }
  }
  if (envelope.category !== 'applied' && envelope.category !== 'replayed') {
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

function resultFromError(
  requestId: string,
  error: AffiliateOperationError,
): AffiliateCommandResult<AffiliateOverview> {
  const status = error.status
  if (status === 401) {
    return { category: 'unauthenticated', code: error.code || 'UNAUTHENTICATED', message: error.message, requestId }
  }
  if (status === 403) {
    return { category: 'forbidden', code: error.code || 'FORBIDDEN', message: error.message, requestId }
  }
  if (status === 409) {
    return { category: 'conflict', code: error.code || 'REQUEST_CONFLICT', message: error.message, requestId }
  }
  if (status === 429) {
    return { category: 'retryable', code: error.code || 'RATE_LIMITED', message: error.message, requestId }
  }
  if (status === undefined || status >= 500) {
    return {
      category: 'unknown',
      code: error.code || 'RESPONSE_UNCONFIRMED',
      message: error.message,
      requestId,
    }
  }
  const result: AffiliateCommandResult<AffiliateOverview> = {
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
  if (result.category === 'conflict') return 'affiliateOperations.requestConflict'
  if (result.category === 'invalid') return 'affiliateOperations.invalidInput'
  if (result.category === 'unknown') {
    if (result.code === 'NETWORK_ERROR') return 'affiliateOperations.networkError'
    if (result.code === 'INVALID_RESPONSE') return 'affiliateOperations.invalidResponse'
    return 'affiliateOperations.responseUnconfirmed'
  }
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

    const intentKey = JSON.stringify(payload)
    let requestId = requestIds.get(intentKey)
    if (!requestId) {
      requestId = createRequestId()
      requestIds.set(intentKey, requestId)
    }
    const running = inFlight.get(intentKey)
    if (running) return running

    const pending = (async (): Promise<AffiliateCommandResult<AffiliateOverview>> => {
      let response: AffiliateTransportResponse<AffiliateCommandEnvelopeResponse<unknown>>
      try {
        response = await deps.transport({
          action: 'verify_net',
          requestId,
          payload,
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return {
          category: 'unknown',
          code: 'NETWORK_ERROR',
          message,
          requestId,
        }
      }

      if (response.error) return resultFromError(requestId, response.error)
      if (!response.data) {
        return { category: 'unknown', code: 'INVALID_RESPONSE', message: '', requestId }
      }

      const result = resultFromEnvelope(requestId, response.data)
      if ((result.category === 'applied' || result.category === 'replayed') && options.refresh) {
        try {
          await options.refresh()
        } catch {
          return { ...result, refreshFailed: true }
        }
      }
      return result
    })()

    inFlight.set(intentKey, pending)
    try {
      return await pending
    } finally {
      if (inFlight.get(intentKey) === pending) inFlight.delete(intentKey)
    }
  }

  return { verifyNet }
}
