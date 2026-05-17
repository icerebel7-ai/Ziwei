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

  const [blessingBilingual, setBlessingBilingual] = useState<{ zh: string; en: string } | null>(null)
  const [isDrawing, setIsDrawing] = useState(false)
  const [hasDrawnToday, setHasDrawnToday] = useState(false)
  const [fortuneEnabled, setFortuneEnabled] = useState(true)

  const blessing = blessingBilingual
    ? (language === 'zh' ? blessingBilingual.zh : blessingBilingual.en)
    : ''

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
        try {
          const parsed = JSON.parse(data.message)
          setBlessingBilingual({ zh: parsed.zh, en: parsed.en })
        } catch {
          const { data: match } = await supabase
            .from('blessings')
            .select('content_zh, content_en')
            .eq('content_zh', data.message)
            .limit(1)
            .single()
          if (match) {
            setBlessingBilingual({ zh: match.content_zh, en: match.content_en })
          } else {
            setBlessingBilingual({ zh: data.message, en: data.message })
          }
        }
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
      const message = JSON.stringify({ zh: picked.content_zh, en: picked.content_en })

      await supabase.from('daily_fortunes').insert({
        user_id: user.id,
        stars: [],
        message,
      })

      setBlessingBilingual({ zh: picked.content_zh, en: picked.content_en })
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
