import { describe, it, expect, beforeEach } from 'vitest'
import { setRefCookie, getRefCookie, clearRefCookie } from '@/lib/referral'

describe('Referral Cookie Utility', () => {
  beforeEach(() => {
    // Clear all cookies before each test
    document.cookie.split(';').forEach((c) => {
      document.cookie = c.trim().split('=')[0] + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'
    })
  })

  it('should set and get ref cookie', () => {
    setRefCookie('abc12345')
    expect(getRefCookie()).toBe('abc12345')
  })

  it('should return null when no cookie exists', () => {
    expect(getRefCookie()).toBeNull()
  })

  it('should clear ref cookie', () => {
    setRefCookie('test1234')
    expect(getRefCookie()).toBe('test1234')
    clearRefCookie()
    expect(getRefCookie()).toBeNull()
  })

  it('should handle 8-char alphanumeric codes', () => {
    const codes = ['a1b2c3d4', 'ABCD1234', 'zzzz9999']
    codes.forEach((code) => {
      setRefCookie(code)
      expect(getRefCookie()).toBe(code)
    })
  })

  it('should overwrite existing cookie', () => {
    setRefCookie('first123')
    setRefCookie('second12')
    expect(getRefCookie()).toBe('second12')
  })
})
