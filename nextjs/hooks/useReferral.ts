'use client'

import { useState, useRef } from 'react'
import { referralApi } from '@/api'
import { createClient } from '@/lib/supabase/client'

interface ReferralRecord {
  id: string
  invitee_id: string
  credits_awarded: number
  created_at: string
}

interface ReferralStats {
  invite_code: string | null
  total_referrals: number
  total_credits_earned: number
  referrals: ReferralRecord[]
}

let cachedInviteCode: string | null = null

export function useReferral() {
  const [inviteCode, setInviteCode] = useState<string | null>(cachedInviteCode)
  const [inviteUrl, setInviteUrl] = useState<string | null>(
    cachedInviteCode ? `https://whatsfate.net/?ref=${cachedInviteCode}` : null
  )
  const [stats, setStats] = useState<ReferralStats | null>(null)
  const [loading, setLoading] = useState(false)
  const fetchingRef = useRef(false)

  const fetchInviteCode = async () => {
    if (cachedInviteCode) {
      setInviteCode(cachedInviteCode)
      setInviteUrl(`https://whatsfate.net/?ref=${cachedInviteCode}`)
      return { invite_code: cachedInviteCode, invite_url: `https://whatsfate.net/?ref=${cachedInviteCode}` }
    }
    if (fetchingRef.current) return null
    fetchingRef.current = true
    setLoading(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return null

      const { data, error } = await referralApi.generateInviteCode(user.id)

      if (error) throw new Error(error.message)

      cachedInviteCode = data
      setInviteCode(data)
      setInviteUrl(`https://whatsfate.net/?ref=${data}`)
      return { invite_code: data, invite_url: `https://whatsfate.net/?ref=${data}` }
    } catch (err) {
      console.error('Failed to fetch invite code:', err)
      return null
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }

  const fetchReferralStats = async () => {
    setLoading(true)
    try {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return null

      const { data: profileData } = await referralApi.getInviteCodeFromProfile(user.id)
      const { data: referrals, error } = await referralApi.getReferralHistory(user.id)

      if (error) throw new Error(error.message)

      const totalCredits = (referrals || []).reduce((sum, r) => sum + r.credits_awarded, 0)
      const result: ReferralStats = {
        invite_code: profileData?.invite_code || null,
        total_referrals: referrals?.length || 0,
        total_credits_earned: totalCredits,
        referrals: referrals || [],
      }

      setStats(result)
      if (profileData?.invite_code) {
        cachedInviteCode = profileData.invite_code
        setInviteCode(profileData.invite_code)
        setInviteUrl(`https://whatsfate.net/?ref=${profileData.invite_code}`)
      }
      return result
    } catch (err) {
      console.error('Failed to fetch referral stats:', err)
      return null
    } finally {
      setLoading(false)
    }
  }

  return { inviteCode, inviteUrl, stats, loading, fetchInviteCode, fetchReferralStats }
}
