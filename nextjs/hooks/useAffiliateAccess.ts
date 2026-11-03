'use client'

import { useEffect, useState } from 'react'
import { affiliateEnabled, getAffiliatePilotAccess } from '@/api/affiliate'
import { useAuth } from '@/contexts/AuthContext'

// This controls presentation only; every operation is authorized again by Edge.
export function useAffiliateAccess() {
  const { user, loading } = useAuth()
  const identity = user?.id
  const [access, setAccess] = useState<{ userId: string; enabled: boolean } | null>(null)
  useEffect(() => {
    if (!affiliateEnabled || loading || !identity) return
    let current = true
    let sequence = 0
    const check = async () => {
      const request = ++sequence
      const result = await getAffiliatePilotAccess()
      if (current && request === sequence) setAccess({ userId: identity, enabled: !result.error && result.data?.enabled === true })
    }
    void check()
    const refresh = () => { if (document.visibilityState === 'visible') void check() }
    document.addEventListener('visibilitychange', refresh)
    return () => { current = false; sequence++; document.removeEventListener('visibilitychange', refresh) }
  }, [identity, loading])
  return {
    enabled: affiliateEnabled && !loading && !!identity && access?.userId === identity && access.enabled,
    checking: affiliateEnabled && (loading || (!!identity && access?.userId !== identity)),
  }
}
