'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { referralApi } from '@/api'
import type { ReferralStats } from '@/api/referral'
import { useAuth } from '@/contexts/AuthContext'

const inviteLink = (code: string) => `https://www.whatsfate.net/auth?mode=register&redirect=%2Fdivination&ref=${encodeURIComponent(code)}`

export function useReferral() {
  const { user } = useAuth()
  const userId = user?.id
  const [inviteCode, setInviteCode] = useState<string | null>(null)
  const [stats, setStats] = useState<ReferralStats | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const currentUser = useRef(userId)
  currentUser.current = userId
  const inflight = useRef<Promise<{ invite_code: string; invite_url: string } | null> | null>(null)

  useEffect(() => {
    setInviteCode(null)
    setStats(null)
    setError(null)
    setLoading(false)
    inflight.current = null
  }, [userId])

  const fetchInviteCode = useCallback(async () => {
    if (!userId) return null
    if (inviteCode) return { invite_code: inviteCode, invite_url: inviteLink(inviteCode) }
    if (inflight.current) return inflight.current
    const requestUser = userId
    const request = (async () => {
      setLoading(true)
      setError(null)
      try {
        const { data, error } = await referralApi.generateInviteCode(requestUser)
        if (error || !data) throw new Error(error?.message || 'Unable to create invite link')
        if (currentUser.current !== requestUser) return null
        setInviteCode(data)
        return { invite_code: data, invite_url: inviteLink(data) }
      } catch (err) {
        if (currentUser.current === requestUser) setError(err instanceof Error ? err.message : 'Unable to create invite link')
        return null
      } finally {
        if (currentUser.current === requestUser) { setLoading(false); inflight.current = null }
      }
    })()
    inflight.current = request
    return request
  }, [userId, inviteCode])

  const fetchReferralStats = useCallback(async () => {
    if (!userId) return null
    const requestUser = userId
    setLoading(true)
    setError(null)
    try {
      const { data: result, error } = await referralApi.getReferralStats()
      if (error || !result) throw new Error(error?.message || 'Unable to load referral history')
      if (currentUser.current !== requestUser) return null
      setStats({ ...result, total_referrals: result.completed_referrals })
      setInviteCode(result.invite_code)
      return result
    } catch (err) {
      if (currentUser.current === requestUser) setError(err instanceof Error ? err.message : 'Unable to load referral history')
      return null
    } finally {
      if (currentUser.current === requestUser) setLoading(false)
    }
  }, [userId])

  return { inviteCode, inviteUrl: inviteCode ? inviteLink(inviteCode) : null, stats, loading, error, fetchInviteCode, fetchReferralStats }
}
