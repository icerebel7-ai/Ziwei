import { bindAffiliateSignup, type AffiliateCommandEnvelopeResponse } from './affiliate-operations'

// These are candidates only. The server decides eligibility and fixes attribution at registration.
const CANDIDATE_KEY = 'whatsfate_affiliate_candidate'
const INTENT_KEY = 'whatsfate_affiliate_signup_intent'
const REQUEST_TIMEOUT_MS = 5000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const affiliateAttributionEnabled = process.env.NEXT_PUBLIC_AFFILIATE_ENABLED === 'true' && process.env.NEXT_PUBLIC_AFFILIATE_PILOT_ONLY !== 'true'

export interface AffiliateCandidate {
  token: string
  expires_at: string
  code: string
  captured_at: number
}

interface SignupIntent { token: string; expires_at: number }
let memoryCandidate: AffiliateCandidate | null = null
let memoryIntent: SignupIntent | null = null
let captureSequence = 0
let acceptedSequence = 0
let captureGeneration = 0
let latestRequestedCode: string | null = null
let lastObservedVisit: string | null = null
let lastVisitSucceeded = false
const pendingCaptures = new Map<string, Promise<AffiliateCandidate | null>>()

function browserVisitorId() {
  const key = 'whatsfate_affiliate_visitor'
  try {
    const saved = window.localStorage.getItem(key)
    if (saved && UUID.test(saved)) return saved
    const id = crypto.randomUUID()
    window.localStorage.setItem(key, id)
    return id
  } catch {
    // Storage or secure randomness unavailable. Still accept the link.
    return undefined
  }
}

function normalizeCode(value: string | null | undefined): string | null {
  const code = value?.trim().toUpperCase()
  return code && /^[A-Z0-9_-]{4,64}$/.test(code) ? code : null
}

async function request<T>(body: Record<string, unknown>, accessToken?: string): Promise<T | null> {
  if (!affiliateAttributionEnabled || typeof window === 'undefined') return null
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    // Public attribution failures must never trigger the site's global sign-out handler.
    const endpoint = body.action === 'bind_signup' ? 'affiliate-commands' : 'affiliate'
    const response = await fetch(`${url}/functions/v1/${endpoint}`, {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${accessToken || key}` },
      body: JSON.stringify(body),
    })
    return response.ok ? await response.json() as T : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function validCandidate(value: unknown): value is AffiliateCandidate {
  if (!value || typeof value !== 'object') return false
  const candidate = value as AffiliateCandidate
  return typeof candidate.token === 'string' && UUID.test(candidate.token)
    && typeof candidate.expires_at === 'string' && Date.parse(candidate.expires_at) > Date.now()
    && normalizeCode(candidate.code) !== null && Number.isFinite(candidate.captured_at)
}

export function getStoredAffiliate(): AffiliateCandidate | null {
  if (!affiliateAttributionEnabled || typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(CANDIDATE_KEY)
    if (raw) {
      const candidate: unknown = JSON.parse(raw)
      if (validCandidate(candidate)) return candidate
      window.localStorage.removeItem(CANDIDATE_KEY)
    }
  } catch { /* Storage may be unavailable or contain an older format. */ }
  return validCandidate(memoryCandidate) ? memoryCandidate : null
}

export function captureAffiliateFromUrl(): Promise<AffiliateCandidate | null> {
  if (!affiliateAttributionEnabled || typeof window === 'undefined') return Promise.resolve(null)
  const code = normalizeCode(new URLSearchParams(window.location.search).get('partner'))
  const visit = `${window.location.pathname || '/'}${window.location.search}`
  // Preparing signup is not a new click. A genuine navigation/reload can create
  // a new visit, but repeated calls on the same landing page cannot renew it.
  if (lastObservedVisit !== visit) {
    lastObservedVisit = visit
    lastVisitSucceeded = false
  }
  if (lastVisitSucceeded) return Promise.resolve(getStoredAffiliate())
  if (!code) {
    lastVisitSucceeded = true
    return Promise.resolve(getStoredAffiliate())
  }
  const pending = pendingCaptures.get(code)
  if (pending && latestRequestedCode === code) return pending
  latestRequestedCode = code
  const sequence = ++captureSequence
  const generation = captureGeneration
  const observedAt = Date.now()
  const promise = (async () => {
    const result = await request<{ token: string | null; expires_at: string | null }>({ action: 'validate_candidate', code, visitor_id: browserVisitorId() })
    if (result && generation === captureGeneration && sequence === captureSequence && lastObservedVisit === visit) lastVisitSucceeded = true
    if (!result?.token || !result.expires_at || generation !== captureGeneration || sequence < acceptedSequence) return getStoredAffiliate()
    const candidate = { token: result.token, expires_at: result.expires_at, code, captured_at: observedAt }
    const stored = getStoredAffiliate()
    if (!validCandidate(candidate) || (stored && stored.captured_at > observedAt)) return stored
    acceptedSequence = sequence
    memoryCandidate = candidate
    try { window.localStorage.setItem(CANDIDATE_KEY, JSON.stringify(candidate)) } catch { /* Same-page fallback. */ }
    return candidate
  })().finally(() => { if (pendingCaptures.get(code) === promise) pendingCaptures.delete(code) })
  pendingCaptures.set(code, promise)
  return promise
}

export function clearStoredAffiliate(): void {
  captureGeneration++
  pendingCaptures.clear()
  latestRequestedCode = null
  memoryCandidate = null
  if (typeof window === 'undefined') return
  try { window.localStorage.removeItem(CANDIDATE_KEY) } catch { /* Browser storage may be disabled. */ }
}

function clearSignupIntent(): void {
  memoryIntent = null
  if (typeof window === 'undefined') return
  try { window.sessionStorage.removeItem(INTENT_KEY) } catch { /* Browser storage may be disabled. */ }
}

function getSignupIntent(): SignupIntent | null {
  if (typeof window === 'undefined') return null
  let intent = memoryIntent
  try {
    const raw = window.sessionStorage.getItem(INTENT_KEY)
    if (raw) intent = JSON.parse(raw) as SignupIntent
  } catch { /* Use the same-page fallback. */ }
  if (intent && typeof intent.token === 'string' && UUID.test(intent.token) && intent.expires_at > Date.now()) return intent
  clearSignupIntent()
  return null
}

export async function prepareAffiliateSignup(manualCode?: string, language: 'zh' | 'en' = 'zh'): Promise<string | null> {
  if (!affiliateAttributionEnabled || typeof window === 'undefined') return null
  clearSignupIntent()
  await captureAffiliateFromUrl()
  // Wait for a validation already started by a landing-page navigation.
  await Promise.allSettled([...pendingCaptures.values()])
  const candidate = getStoredAffiliate()
  const manual = normalizeCode(manualCode)
  if (!candidate && !manual) return null
  const result = await request<{ intent_token: string | null; code?: string; source?: string }>({
    action: 'prepare_signup', candidate_token: candidate?.token || null, manual_code: manual,
  })
  if (!result?.intent_token || !UUID.test(result.intent_token)) return null
  const code = normalizeCode(result.code)
  if (!code || (result.source !== 'manual' && result.source !== 'link')) return null
  const link = result.source === 'link'
  const message = language === 'zh'
    ? `新账号将永久绑定${link ? '推广链接' : '手填推广码'} ${code}。确定绑定吗？取消将继续注册，不绑定来源。`
    : `Bind your new account to ${link ? 'referral link' : 'partner code'} ${code}? This cannot be changed. Cancel to continue without a referral.`
  if (!window.confirm(message)) return null
  const intent = { token: result.intent_token, expires_at: Date.now() + 30 * 60 * 1000 }
  memoryIntent = intent
  try { window.sessionStorage.setItem(INTENT_KEY, JSON.stringify(intent)) } catch { /* Email metadata still carries the intent. */ }
  return intent.token
}

export async function bindStoredAffiliate(accessToken: string): Promise<void> {
  if (!affiliateAttributionEnabled || !accessToken || typeof window === 'undefined') return
  const intent = getSignupIntent()
  if (!intent) return
  const result = await bindAffiliateSignup(intent.token, command =>
    request<AffiliateCommandEnvelopeResponse<{ bound: boolean; reason: string }>>(command, accessToken))
  if (result && ['bound', 'already_bound', 'existing_user', 'invalid_intent', 'partner_unavailable'].includes(result.reason)) {
    // Do not clear a different flow that may have started while this request was pending.
    if (getSignupIntent()?.token !== intent.token) return
    clearSignupIntent()
    clearStoredAffiliate()
  }
}

export function clearAffiliateRegistration(): void {
  clearSignupIntent()
  clearStoredAffiliate()
}
