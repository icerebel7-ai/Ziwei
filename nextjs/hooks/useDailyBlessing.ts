'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { fortuneApi } from '@/api'
import { toast } from 'sonner'

interface UseDailyBlessingReturn {
  blessing: string
  isDrawing: boolean
  hasDrawnToday: boolean
  fortuneEnabled: boolean
  drawBlessing: () => Promise<void>
}

export function useDailyBlessing(): UseDailyBlessingReturn {
  const { user } = useAuth()
  const { language, t } = useLanguage()
  const router = useRouter()

  const [blessingBilingual, setBlessingBilingual] = useState<{ zh: string; en: string } | null>(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [hasDrawnToday, setHasDrawnToday] = useState(false)
  const [fortuneEnabled, setFortuneEnabled] = useState(true)

  const blessing = blessingBilingual
    ? (language === 'zh' ? blessingBilingual.zh : blessingBilingual.en)
    : ''

  useEffect(() => {
    const checkEnabled = async () => {
      const { data } = await fortuneApi.checkFortuneEnabled()
      if (data !== null) {
        setFortuneEnabled(data)
      }
    }
    checkEnabled()
  }, [])

  useEffect(() => {
    if (user) checkTodayBlessing()
  }, [user])

  const checkTodayBlessing = async () => {
    if (!user) return
    try {
      const { data } = await fortuneApi.getTodayBlessing(user.id)
      if (data) {
        try {
          const parsed = JSON.parse(data.message)
          setBlessingBilingual({ zh: parsed.zh, en: parsed.en })
        } catch {
          setBlessingBilingual({ zh: data.message, en: data.message })
        }
        setHasDrawnToday(true)
      }
    } catch {
      // no blessing today
    }
  }

  const drawBlessing = async () => {
    if (!user) {
      router.push('/auth?mode=login')
      return
    }
    setIsDrawing(true)
    try {
      const { data: allBlessings } = await fortuneApi.getActiveBlessings()

      if (!allBlessings || allBlessings.length === 0) {
        toast.error(t('toast.noBlessings'))
        return
      }

      const picked = allBlessings[Math.floor(Math.random() * allBlessings.length)]
      const message = JSON.stringify({ zh: picked.content_zh, en: picked.content_en })

      await fortuneApi.claimDailyBlessing(user.id, message)

      setBlessingBilingual({ zh: picked.content_zh, en: picked.content_en })
      setHasDrawnToday(true)
      toast.success(t('toast.blessingDrawn'))
    } catch (error) {
      console.error('Error drawing blessing:', error)
      toast.error(t('toast.blessingFailed'))
    } finally {
      setIsDrawing(false)
    }
  }

  return { blessing, isDrawing, hasDrawnToday, fortuneEnabled, drawBlessing }
}
