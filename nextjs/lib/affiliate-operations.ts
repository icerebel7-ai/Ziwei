import type { AffiliateOverview } from '@/types/affiliate'

export type AffiliateCommandCategory =
  | 'applied'
  | 'replayed'
  | 'invalid'
  | 'conflict'
  | 'unauthenticated'
  | 'forbidden'
  | 'retryable'
  | 'unknown'

export type AffiliateLanguage = 'zh' | 'en'

export interface AffiliateOperationError {
  message: string
  code?: string
  status?: number
  requestId?: string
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
  return { category: 'invalid', code: error.code || 'INVALID_INPUT', message: error.message, requestId }
}

const MESSAGES: Record<AffiliateLanguage, Record<string, string>> = {
  zh: {
    NET_VERIFIED: '净额已核实，订单和批次已重新读取。',
    REQUEST_CONFLICT: '请求冲突：同一请求号的参数与服务端记录不同；没有任何修改。请重新读取后再操作。',
    INVALID_INPUT: '请检查标记的字段后重试。',
    INVALID_RESPONSE: '服务端返回了无法核对的结果；没有据此修改本地数据。',
    UNAUTHENTICATED: '登录已失效，请重新登录后再试。',
    FORBIDDEN: '当前账号没有权限，已停止重试。',
    RATE_LIMITED: '请求暂时受限；没有发生变更，可稍后用同一请求重试。',
    RESPONSE_UNCONFIRMED: '服务端结果尚未确认；请用同一请求重试。',
    NETWORK_ERROR: '没有收到响应；服务端是否已生效尚未确认。可以重试同一请求。',
    INVALID_AMOUNT: '请输入非负的整数金额。',
    INVALID_PAYMENT_ID: '订单标识无效。',
    INVALID_CURRENCY: '币种必须是三个字母的代码。',
    REQUIRED: '此项必填。',
    EVIDENCE_TOO_SHORT: '凭据说明至少需要 3 个字符。',
  },
  en: {
    NET_VERIFIED: 'The net amount is verified and the order and batch were reloaded.',
    REQUEST_CONFLICT: 'Request conflict: this request id was already used with different values; nothing changed. Reload before trying again.',
    INVALID_INPUT: 'Check the marked fields and try again.',
    INVALID_RESPONSE: 'The server response could not be reconciled; local data was not changed.',
    UNAUTHENTICATED: 'Your session has expired. Sign in again before retrying.',
    FORBIDDEN: 'This account no longer has permission; retrying stopped.',
    RATE_LIMITED: 'The request is temporarily limited; nothing changed. Retry the same request later.',
    RESPONSE_UNCONFIRMED: 'The server outcome is unconfirmed; retry the same request to confirm it.',
    NETWORK_ERROR: 'No response arrived, so we cannot confirm whether the server changed anything. Retry the same request.',
    INVALID_AMOUNT: 'Enter a non-negative whole amount in minor units.',
    INVALID_PAYMENT_ID: 'The order identifier is invalid.',
    INVALID_CURRENCY: 'Use a three-letter currency code.',
    REQUIRED: 'This field is required.',
    EVIDENCE_TOO_SHORT: 'Evidence must be at least 3 characters.',
  },
}

export function affiliateOperationMessage(
  result: AffiliateCommandResult,
  language: AffiliateLanguage,
): string {
  const messages = MESSAGES[language]
  const code = result.code === 'NET_VERIFIED_REPLAYED' ? 'NET_VERIFIED' : result.code
  let text = messages[code]
  if (!text) {
    if (result.category === 'replayed') text = language === 'zh' ? '已返回原结果；没有再次执行。' : 'The original result was returned; nothing ran again.'
    else if (result.category === 'conflict') text = messages.REQUEST_CONFLICT
    else if (result.category === 'forbidden') text = messages.FORBIDDEN
    else if (result.category === 'unauthenticated') text = messages.UNAUTHENTICATED
    else if (result.category === 'retryable') text = messages.RATE_LIMITED
    else if (result.category === 'unknown') text = messages.RESPONSE_UNCONFIRMED
    else if (result.category === 'invalid') text = messages.INVALID_INPUT
    else text = result.message || (language === 'zh' ? '操作未完成。' : 'The operation did not complete.')
  }
  if (result.category === 'replayed' && code === 'NET_VERIFIED') {
    text = language === 'zh' ? '原结果重放：净额已核实，没有再次执行。' : 'Original result replayed: the net amount was already verified; nothing ran again.'
  }
  if (result.refreshFailed) {
    text += language === 'zh' ? ' 结果已生效，但重新读取失败，请手动刷新。' : ' The result was applied, but reloading failed; refresh manually.'
  }
  return text
}

export function affiliateFieldMessage(code: string | undefined, language: AffiliateLanguage): string {
  if (!code) return ''
  return MESSAGES[language][code] || code
}

export function createAffiliateOperations(deps: AffiliateOperationsDeps): AffiliateOperations {
  const createRequestId = deps.createRequestId || defaultCreateRequestId
  const requestIds = new Map<string, string>()

  async function verifyNet(
    input: VerifyNetInput,
    options: VerifyNetOptions = {},
  ): Promise<AffiliateCommandResult<AffiliateOverview>> {
    const normalized = normalizeVerifyNet(input)
    if (!normalized.payload) {
      return {
        category: 'invalid',
        code: 'INVALID_INPUT',
        message: '',
        requestId: createRequestId(),
        fieldErrors: normalized.fieldErrors,
      }
    }

    const intentKey = JSON.stringify(normalized.payload)
    let requestId = requestIds.get(intentKey)
    if (!requestId) {
      requestId = createRequestId()
      requestIds.set(intentKey, requestId)
    }

    let response: AffiliateTransportResponse<AffiliateCommandEnvelopeResponse<unknown>>
    try {
      response = await deps.transport({
        action: 'verify_net',
        requestId,
        payload: normalized.payload,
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
  }

  return { verifyNet }
}
