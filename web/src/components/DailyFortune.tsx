import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { Sun, Sparkles, ArrowLeft, MapPin } from 'lucide-react'
import { useDailyBlessing } from '@/hooks/useDailyBlessing'

interface AlmanacData {
  date: string
  ganZhi: string
  animal: string
  yi: string[]
  ji: string[]
  wealthDir: string
  clash: string
}

export default function DailyFortune() {
  const navigate = useNavigate()
  const { language, t } = useLanguage()

  const [almanacLoading, setAlmanacLoading] = useState(true)
  const [almanac, setAlmanac] = useState<AlmanacData | null>(null)
  const [aiFortune, setAiFortune] = useState<string>('')
  const { blessing, isDrawing, hasDrawnToday, fortuneEnabled, drawBlessing } = useDailyBlessing()

  useEffect(() => {
    fetchAlmanacFortune()
  }, [language])

  const fetchAlmanacFortune = async () => {
    setAlmanacLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('daily-almanac', {
        body: { language },
      })
      if (error) throw error
      if (data) {
        setAlmanac(data.almanac)
        setAiFortune(data.fortune)
      }
    } catch (error) {
      console.error('Failed to fetch almanac:', error)
    } finally {
      setAlmanacLoading(false)
    }
  }

  if (!fortuneEnabled) {
    return (
      <div className="min-h-screen py-8 px-4">
        <div className="container mx-auto max-w-3xl text-center text-gray-400 py-20">
          {language === 'zh' ? '每日运势功能暂时关闭' : 'Daily Fortune is temporarily disabled'}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="container mx-auto max-w-3xl">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button variant="ghost" size="icon" onClick={() => navigate('/')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sun className="h-6 w-6 text-yellow-400" />
            {t('dailyFortune.title')}
          </h1>
        </div>

        {almanacLoading ? (
          <div className="rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 p-8">
            <div className="animate-pulse space-y-4">
              <div className="h-5 bg-white/10 rounded w-1/4 mx-auto" />
              <div className="h-20 bg-white/5 rounded" />
              <div className="h-4 bg-white/10 rounded w-2/3 mx-auto" />
            </div>
          </div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="rounded-2xl bg-white/5 backdrop-blur-md border border-yellow-400/20 shadow-lg shadow-yellow-900/10 overflow-hidden">
              {/* Top Header Bar */}
              <div className="px-8 pt-7 pb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Sun className="h-5 w-5 text-yellow-400" />
                  <h2 className="text-xl font-bold text-yellow-100 tracking-wide">
                    {language === 'zh' ? '今日运势' : "Today's Fortune"}
                  </h2>
                </div>
                {almanac && (
                  <span className="text-sm text-yellow-300/60 font-medium">
                    {almanac.date}
                  </span>
                )}
              </div>

              {/* Main Content */}
              <div className="px-8 pb-6 space-y-5">
                {/* Almanac Meta */}
                {almanac && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="px-3 py-1 rounded-full bg-yellow-400/10 border border-yellow-400/20 text-yellow-200 font-medium">
                      {almanac.ganZhi} · {language === 'zh' ? `生肖属${almanac.animal}` : almanac.animal}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-emerald-400/10 border border-emerald-400/20 text-emerald-300 flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {language === 'zh' ? `财神${almanac.wealthDir}` : `Wealth ${almanac.wealthDir}`}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-red-400/10 border border-red-400/20 text-red-300">
                      {almanac.clash}
                    </span>
                  </div>
                )}

                {/* AI Fortune Text */}
                {aiFortune && (
                  <p className="text-gray-200 text-base leading-relaxed font-display">
                    {aiFortune}
                  </p>
                )}

                {/* Yi / Ji */}
                {almanac && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/10">
                    <div className="flex items-start gap-2">
                      <span className="shrink-0 mt-0.5 w-6 h-6 rounded flex items-center justify-center bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                        {language === 'zh' ? '宜' : '✓'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {almanac.yi.map((item) => (
                          <span key={item} className="px-2 py-0.5 bg-emerald-500/10 text-emerald-200 rounded text-sm">
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="shrink-0 mt-0.5 w-6 h-6 rounded flex items-center justify-center bg-red-500/20 text-red-300 text-xs font-bold">
                        {language === 'zh' ? '忌' : '✗'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {almanac.ji.map((item) => (
                          <span key={item} className="px-2 py-0.5 bg-red-500/10 text-red-200 rounded text-sm">
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Blessing Section - Integrated Bottom */}
              <div className="border-t border-white/10 bg-white/[0.03] px-8 py-6">
                {hasDrawnToday && blessing ? (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-center"
                  >
                    <div className="flex items-center justify-center gap-2 mb-3">
                      <Sparkles className="h-4 w-4 text-yellow-400" />
                      <span className="text-sm font-medium text-yellow-300/80">
                        {language === 'zh' ? '今日寄语' : 'Daily Blessing'}
                      </span>
                    </div>
                    <p className="text-yellow-100 text-lg leading-relaxed italic font-display max-w-lg mx-auto">
                      {blessing}
                    </p>
                    <p className="text-gray-500 text-xs mt-3">
                      {language === 'zh' ? '明天再来抽取新的寄语' : 'Come back tomorrow for a new one'}
                    </p>
                  </motion.div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="text-center sm:text-left">
                      <p className="text-yellow-200 font-medium text-sm">
                        {language === 'zh' ? '今日寄语' : 'Daily Blessing'}
                      </p>
                      <p className="text-gray-400 text-xs mt-0.5">
                        {language === 'zh' ? '每天一句话，给今天加点能量' : 'A warm word to brighten your day'}
                      </p>
                    </div>
                    <Button
                      variant="accent"
                      size="lg"
                      onClick={drawBlessing}
                      disabled={isDrawing}
                      className="shrink-0"
                    >
                      {isDrawing ? (
                        <>
                          <Sparkles className="h-4 w-4 mr-1.5 animate-spin" />
                          {language === 'zh' ? '抽取中...' : 'Drawing...'}
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4 mr-1.5" />
                          {language === 'zh' ? '抽取寄语' : 'Draw Blessing'}
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  )
}
