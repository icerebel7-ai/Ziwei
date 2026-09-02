'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { paymentApi } from '@/api'
import type { PaymentStatusResponse } from '@/api/payment'
import type { AppProfile } from '@/types/profile'

export type ReconciliationState = 'idle' | 'checking' | 'delayed' | 'paid_syncing' | 'failed'

const paymentKey = (userId: string) => `pending-payment:${userId}`
const toastKey = (paymentId: string) => `payment-success-shown:${paymentId}`

function readPending(userId: string): string | null {
  try { return localStorage.getItem(paymentKey(userId)) } catch { return null }
}

function writePending(userId: string, paymentId: string | null) {
  try {
    if (paymentId) localStorage.setItem(paymentKey(userId), paymentId)
    else localStorage.removeItem(paymentKey(userId))
  } catch { /* storage is only a recovery hint */ }
}

export function usePaymentReconciliation({
  userId,
  language,
  updateProfileLocal,
}: {
  userId: string
  language: string
  updateProfileLocal: (updates: Partial<AppProfile>) => void
}) {
  const [paymentId, setPaymentId] = useState<string | null>(null)
  const [state, setState] = useState<ReconciliationState>('idle')
  const [offline, setOffline] = useState(false)
  const startedAt = useRef(0)
  const requestGeneration = useRef(0)
  const inFlight = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const languageRef = useRef(language)
  const updateProfileRef = useRef(updateProfileLocal)
  languageRef.current = language
  updateProfileRef.current = updateProfileLocal

  const stop = useCallback(() => {
    requestGeneration.current += 1
    inFlight.current = false
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])

  const finish = useCallback((snapshot: PaymentStatusResponse) => {
    stop()
    updateProfileRef.current({ credits: snapshot.profileCredits })
    writePending(userId, null)
    setPaymentId(null)
    setState('idle')
    try {
      if (!localStorage.getItem(toastKey(snapshot.paymentId))) {
        localStorage.setItem(toastKey(snapshot.paymentId), '1')
        toast.success(languageRef.current === 'zh' ? '支付成功，积分已到账' : 'Payment confirmed and credits added', {
          id: `payment-success-${snapshot.paymentId}`,
        })
      }
    } catch {
      toast.success(languageRef.current === 'zh' ? '支付成功，积分已到账' : 'Payment confirmed and credits added', {
        id: `payment-success-${snapshot.paymentId}`,
      })
    }
  }, [stop, userId])

  const check = useCallback(async (manual = false) => {
    if (!paymentId || inFlight.current) return
    if (!navigator.onLine) {
      setOffline(true)
      setState('delayed')
      return
    }
    inFlight.current = true
    const generation = ++requestGeneration.current
    if (manual) setState('checking')
    const { data, error } = await paymentApi.getPaymentStatus(paymentId)
    inFlight.current = false
    if (generation !== requestGeneration.current || !data && !error) return
    if (error || !data) {
      setState('delayed')
    } else if (data.status === 'completed' && data.fulfillmentStatus === 'fulfilled') {
      finish(data)
      return
    } else if (data.status === 'completed') {
      setState('paid_syncing')
    } else if (data.status === 'failed' || data.status === 'cancelled') {
      stop()
      writePending(userId, null)
      setPaymentId(null)
      setState('failed')
      return
    } else if (Date.now() - startedAt.current >= 15_000) {
      setState('delayed')
    } else {
      setState('checking')
    }
    const elapsed = Date.now() - startedAt.current
    const delay = document.hidden ? 30_000 : elapsed < 30_000 ? 3_000 : elapsed < 120_000 ? 5_000 : 15_000
    timer.current = setTimeout(() => { void check() }, delay)
  }, [finish, paymentId, stop, userId])

  useEffect(() => {
    if (!userId) return
    const params = new URLSearchParams(window.location.search)
    const returnedId = params.get('payment_id')
    const returnState = params.get('payment')
    const recoveredId = returnedId || readPending(userId)
    window.history.replaceState({}, '', '/recharge')
    if (returnState === 'cancelled' && !recoveredId) {
      setState('failed')
      return
    }
    if (!recoveredId) return
    startedAt.current = Date.now()
    writePending(userId, recoveredId)
    setPaymentId(recoveredId)
    setState('checking')
  }, [userId])

  useEffect(() => {
    if (!paymentId) return
    void check()
    const wake = () => {
      setOffline(!navigator.onLine)
      if (navigator.onLine && !document.hidden) void check(true)
    }
    const storageWake = (event: StorageEvent) => {
      if (event.key === paymentKey(userId)) void check(true)
    }
    window.addEventListener('online', wake)
    window.addEventListener('focus', wake)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('storage', storageWake)
    return () => {
      stop()
      window.removeEventListener('online', wake)
      window.removeEventListener('focus', wake)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('storage', storageWake)
    }
  }, [check, paymentId, stop])

  return { paymentId, state, offline, retry: () => check(true) }
}
