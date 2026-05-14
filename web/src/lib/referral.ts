const REF_COOKIE_NAME = 'whatsfate_ref'
const REF_COOKIE_DAYS = 7

export function setRefCookie(code: string) {
  const expires = new Date()
  expires.setDate(expires.getDate() + REF_COOKIE_DAYS)
  document.cookie = `${REF_COOKIE_NAME}=${code};expires=${expires.toUTCString()};path=/;SameSite=Lax`
}

export function getRefCookie(): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${REF_COOKIE_NAME}=([^;]*)`))
  return match ? match[1] : null
}

export function clearRefCookie() {
  document.cookie = `${REF_COOKIE_NAME}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;SameSite=Lax`
}
