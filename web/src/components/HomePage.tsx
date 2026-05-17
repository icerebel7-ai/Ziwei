import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useLanguage } from '@/contexts/LanguageContext'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Sparkles, Compass, Shield, Sun, Star, ArrowRight, MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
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

interface Example {
  id: string
  question: string
  interpretation_summary: string
  stars: string[]
}

export default function HomePage() {
  const { t, language } = useLanguage()
  const { user } = useAuth()
  const [examples, setExamples] = useState<Example[]>([])
  const [loading, setLoading] = useState(true)
  const [aiFortune, setAiFortune] = useState<string>('')
  const [almanac, setAlmanac] = useState<AlmanacData | null>(null)
  const [fortuneLoading, setFortuneLoading] = useState(true)
  const { blessing, isDrawing, hasDrawnToday, fortuneEnabled, drawBlessing } = useDailyBlessing()

  useEffect(() => {
    fetchExamples()
  }, [])

  useEffect(() => {
    fetchTodayFortune()
  }, [language])

  const fetchTodayFortune = async () => {
    setFortuneLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('daily-almanac', {
        body: { language },
      })
      if (!error && data) {
        setAiFortune(data.fortune)
        setAlmanac(data.almanac)
      }
    } catch {
      // silently fail
    } finally {
      setFortuneLoading(false)
    }
  }

  const fetchExamples = async () => {
    try {
      const { data, error } = await supabase
        .from('examples')
        .select('*')
        .order('display_order', { ascending: true })
        .limit(6)

      if (error) {
        const { data: fallbackData } = await supabase
          .from('examples')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(6)
        setExamples(fallbackData || [])
        return
      }
      setExamples(data || [])
    } catch (error) {
      console.error('Error fetching examples:', error)
    } finally {
      setLoading(false)
    }
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
  }

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  }

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative py-10 md:py-14 px-4 overflow-hidden">
        <div className="absolute inset-0 overflow-hidden">
          {[...Array(20)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute text-yellow-400/20"
              initial={{ x: Math.random() * 100 + '%', y: Math.random() * 100 + '%' }}
              animate={{ opacity: [0.2, 0.5, 0.2], scale: [1, 1.2, 1] }}
              transition={{ duration: 3 + Math.random() * 2, repeat: Infinity, delay: Math.random() * 2 }}
            >
              <Star className="h-4 w-4" />
            </motion.div>
          ))}
        </div>

        <div className="container mx-auto text-center relative z-10">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-yellow-400/10 border border-yellow-400/20 mb-4">
              <Sparkles className="h-4 w-4 text-yellow-400" />
              <span className="text-sm text-yellow-300/90 tracking-wide">
                {language === 'zh' ? 'AI智能解读' : 'AI-Powered Interpretation'}
              </span>
            </div>

            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-yellow-100 to-white mb-4 tracking-wide leading-tight">
              {t('home.hero.title')}
            </h1>
            <p className="text-base md:text-lg text-purple-200/80 mb-6 max-w-xl mx-auto font-light tracking-wider leading-relaxed">
              {t('home.hero.subtitle')}
            </p>

            <Link to={user ? '/divination' : '/auth?mode=login&redirect=/divination'}>
              <Button variant="accent" size="xl" className="text-lg group">
                {t('home.hero.cta')}
                <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Today's Fortune & Blessing - Unified */}
      {fortuneEnabled && (
      <section className="py-6 px-4">
        <div className="container mx-auto max-w-3xl">
          {fortuneLoading ? (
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
                <div className="px-6 pt-5 pb-3 flex items-center justify-between">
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
                <div className="px-6 pb-4 space-y-3">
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
                <div className="border-t border-white/10 bg-white/[0.03] px-6 py-4">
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
      </section>
      )}

      {/* Examples Showcase */}
      <section className="py-16 px-4">
        <div className="container mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-bold text-white">
              {t('home.examples.title')}
            </h2>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...Array(6)].map((_, i) => (
                <Card key={i} className="animate-pulse">
                  <CardContent className="p-6">
                    <div className="h-4 bg-gray-200 rounded w-1/4 mb-4" />
                    <div className="h-8 bg-gray-200 rounded mb-4" />
                    <div className="h-20 bg-gray-200 rounded" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <motion.div
              variants={containerVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {examples.map((example) => (
                <motion.div key={example.id} variants={itemVariants}>
                  <Card className="h-full bg-white/95 border-purple-500/20 hover:border-purple-500/40 transition-all hover:shadow-xl hover:-translate-y-1">
                    <CardContent className="p-6">
                      <div className="flex items-center gap-2 text-sm text-gray-500 mb-3">
                        <Sparkles className="h-4 w-4 text-yellow-500" />
                        {t('home.examples.question')}
                      </div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-3 line-clamp-2">
                        {example.question}
                      </h3>
                      <p className="text-gray-600 text-sm line-clamp-3 mb-4">
                        {example.interpretation_summary}
                      </p>
                      <div className="flex gap-1">
                        {example.stars.slice(0, 3).map((_star, i) => (
                          <span key={i} className="text-lg">⭐</span>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </motion.div>
          )}

          {examples.length === 0 && !loading && (
            <div className="text-center py-12">
              <p className="text-gray-400">
                {language === 'zh' ? '暂无案例展示，敬请期待' : 'No examples yet, stay tuned'}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Features */}
      <section className="py-16 px-4">
        <div className="container mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-12">
            {t('home.features.title')}
          </h2>
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="grid grid-cols-1 md:grid-cols-3 gap-8"
          >
            <motion.div variants={itemVariants}>
              <Card className="h-full bg-white/95 border-purple-500/20 hover:border-purple-500/40 transition-colors">
                <CardContent className="p-6 text-center">
                  <div className="inline-flex p-4 rounded-full bg-gradient-to-br from-purple-100 to-indigo-100 mb-4">
                    <Compass className="h-8 w-8 text-purple-600" />
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    {t('home.features.aiInterpretation')}
                  </h3>
                  <p className="text-gray-600">{t('home.features.aiInterpretationDesc')}</p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div variants={itemVariants}>
              <Card className="h-full bg-white/95 border-purple-500/20 hover:border-purple-500/40 transition-colors">
                <CardContent className="p-6 text-center">
                  <div className="inline-flex p-4 rounded-full bg-gradient-to-br from-yellow-100 to-orange-100 mb-4">
                    <Sun className="h-8 w-8 text-orange-600" />
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    {t('home.features.dailyLuck')}
                  </h3>
                  <p className="text-gray-600">{t('home.features.dailyLuckDesc')}</p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div variants={itemVariants}>
              <Card className="h-full bg-white/95 border-purple-500/20 hover:border-purple-500/40 transition-colors">
                <CardContent className="p-6 text-center">
                  <div className="inline-flex p-4 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 mb-4">
                    <Shield className="h-8 w-8 text-emerald-600" />
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    {t('home.features.privacyFirst')}
                  </h3>
                  <p className="text-gray-600">{t('home.features.privacyFirstDesc')}</p>
                </CardContent>
              </Card>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-4">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div initial={{ opacity: 0, scale: 0.9 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}>
            <Card className="bg-gradient-to-br from-purple-900/80 to-indigo-900/80 border-purple-500/30">
              <CardContent className="p-12">
                <div className="text-6xl mb-6">🔮</div>
                <h2 className="text-3xl font-bold text-white mb-4">
                  {language === 'zh' ? '准备好探索你的命运了吗？' : 'Ready to explore your destiny?'}
                </h2>
                <p className="text-gray-300 mb-8">
                  {language === 'zh' ? '每一次占卜都是一次与命运对话的机会' : 'Each divination is an opportunity to converse with destiny'}
                </p>
                <Link to={user ? '/divination' : '/auth?mode=login&redirect=/divination'}>
                  <Button variant="accent" size="xl">{t('home.hero.cta')}</Button>
                </Link>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </section>

      {/* Bottom Bar */}
      <div className="border-t border-white/10 py-8 px-4">
        <div className="container mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-gray-400 text-sm">
            <Star className="h-4 w-4 text-purple-400" />
            <span>{language === 'zh' ? '紫微斗数 · 卡牌占卜' : 'Ziwei Doushu · Card Divination'}</span>
          </div>
          <p className="text-gray-500 text-sm">© {new Date().getFullYear()} WhatsFate.net</p>
        </div>
      </div>
    </div>
  )
}
