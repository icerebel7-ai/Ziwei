const REF_COOKIE_NAME = 'whatsfate_ref'
const REF_COOKIE_DAYS = 7

export function normalizeInviteCode(code: string | null | undefined): string | null {
  const value = code?.trim()
  return value && /^[A-Za-z0-9_-]{4,64}$/.test(value) ? value : null
}

export function setRefCookie(code: string) {
  const valid = normalizeInviteCode(code)
  if (!valid || typeof document === 'undefined') return
  const secure = window.location.protocol === 'https:' ? ';Secure' : ''
  document.cookie = `${REF_COOKIE_NAME}=${encodeURIComponent(valid)};Max-Age=${REF_COOKIE_DAYS * 86400};path=/;SameSite=Lax${secure}`
}

export function getRefCookie(): string | null {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${REF_COOKIE_NAME}=([^;]*)`))
  try { return normalizeInviteCode(match ? decodeURIComponent(match[1]) : null) } catch { return null }
}

export function captureReferralFromUrl(): string | null {
  if (typeof window === 'undefined') return null
  const existing = getRefCookie()
  const code = normalizeInviteCode(new URLSearchParams(window.location.search).get('ref'))
  // Preserve an earlier candidate until a server-validated flow replaces it.
  // This prevents a malformed or unknown `ref` parameter from destroying a
  // valid attribution immediately before sign-up.
  if (code && !existing) setRefCookie(code)
  return existing || code
}

export function clearRefCookie() {
  if (typeof document !== 'undefined') document.cookie = `${REF_COOKIE_NAME}=;Max-Age=0;path=/;SameSite=Lax`
}

export function safeAuthRedirect(value: string | null | undefined): string {
  // Keep authentication return paths on this site, including backslash URL normalization.
  return value && value.startsWith('/') && !value.startsWith('//') && !/[\\\u0000-\u001f]/.test(value) ? value : '/'
}
