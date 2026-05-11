import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { supabase } from '@/lib/supabase'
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
  const { language } = useLanguage()
  const navigate = useNavigate()

  const [blessing, setBlessing] = useState('')
  const [isDrawing, setIsDrawing] = useState(false)
  const [hasDrawnToday, setHasDrawnToday] = useState(false)
  const [fortuneEnabled, setFortuneEnabled] = useState(true)

  useEffect(() => {
    const checkEnabled = async () => {
      const { data: configData } = await supabase
        .from('ai_configs')
        .select('value')
        .eq('key', 'fortune_enabled')
        .single()
      if (configData) {
        setFortuneEnabled(configData.value === 'true')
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
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const { data } = await supabase
        .from('daily_fortunes')
        .select('message, claimed_at')
        .eq('user_id', user.id)
        .gte('claimed_at', today.toISOString())
        .limit(1)
        .single()
      if (data) {
        setBlessing(data.message)
        setHasDrawnToday(true)
      }
    } catch {
      // no blessing today
    }
  }

  const drawBlessing = async () => {
    if (!user) {
      navigate('/auth?mode=login')
      return
    }
    setIsDrawing(true)
    try {
      const { data: allBlessings } = await supabase
        .from('blessings')
        .select('content_zh, content_en')
        .eq('is_active', true)

      if (!allBlessings || allBlessings.length === 0) {
        toast.error(language === 'zh' ? '暂无可用寄语' : 'No blessings available')
        return
      }

      const picked = allBlessings[Math.floor(Math.random() * allBlessings.length)]
      const message = language === 'zh' ? picked.content_zh : picked.content_en

      await supabase.from('daily_fortunes').insert({
        user_id: user.id,
        stars: [],
        message,
      })

      setBlessing(message)
      setHasDrawnToday(true)
      toast.success(language === 'zh' ? '寄语已抽取！' : 'Blessing drawn!')
    } catch (error) {
      console.error('Error drawing blessing:', error)
      toast.error(language === 'zh' ? '抽取失败，请重试' : 'Failed, please try again')
    } finally {
      setIsDrawing(false)
    }
  }

  return { blessing, isDrawing, hasDrawnToday, fortuneEnabled, drawBlessing }
}
