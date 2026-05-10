import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useLanguage } from '@/contexts/LanguageContext'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Sparkles, Compass, Shield, Sun, Star, ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

interface Example {
  id: string
  question: string
  interpretation_summary: string
  stars: string[]
}

export default function HomePage() {
  const { t, language } = useLanguage()
  const { user, profile } = useAuth()
  const [examples, setExamples] = useState<Example[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchExamples()
  }, [])

  const fetchExamples = async () => {
    try {
      const { data, error } = await supabase
        .from('examples')
        .select('*')
        .order('display_order', { ascending: true })
        .limit(6)

      if (error) {
        // fallback if display_order column doesn't exist yet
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
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  }

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  }

  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative py-24 md:py-32 px-4 overflow-hidden">
        {/* Background Stars */}
        <div className="absolute inset-0 overflow-hidden">
          {[...Array(20)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute text-yellow-400/20"
              initial={{
                x: Math.random() * 100 + '%',
                y: Math.random() * 100 + '%',
              }}
              animate={{
                opacity: [0.2, 0.5, 0.2],
                scale: [1, 1.2, 1],
              }}
              transition={{
                duration: 3 + Math.random() * 2,
                repeat: Infinity,
                delay: Math.random() * 2,
              }}
            >
              <Star className="h-4 w-4" />
            </motion.div>
          ))}
        </div>

        <div className="container mx-auto text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-yellow-400/10 border border-yellow-400/20 mb-8">
              <Sparkles className="h-4 w-4 text-yellow-400" />
              <span className="text-sm text-yellow-300/90 tracking-wide">
                {language === 'zh' ? 'AI智能解读' : 'AI-Powered Interpretation'}
              </span>
            </div>

            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 via-yellow-100 to-white mb-4 tracking-wide leading-tight">
              {t('home.hero.title')}
            </h1>
            <p className="text-base md:text-lg text-purple-200/80 mb-10 max-w-xl mx-auto font-light tracking-wider leading-relaxed">
              {t('home.hero.subtitle')}
            </p>

            <Link to={user ? '/divination' : '/auth?mode=register'}>
              <Button variant="accent" size="xl" className="text-lg group">
                {t('home.hero.cta')}
                <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Daily Fortune Card */}
      <section className="py-12 px-4">
        <div className="container mx-auto max-w-4xl">
          <Card className="bg-gradient-to-br from-yellow-50 to-orange-50 border-yellow-400/30 overflow-hidden relative">
            <div className="absolute inset-0 bg-gradient-to-br from-yellow-100/50 to-orange-100/50" />
            <CardContent className="relative p-8">
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="p-4 rounded-full bg-gradient-to-br from-yellow-400 to-orange-500">
                    <Sun className="h-8 w-8 text-white" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">
                      {t('home.dailyFortune.title')}
                    </h2>
                    <p className="text-gray-600">{t('home.dailyFortune.subtitle')}</p>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-3">
                  <div className="text-6xl">🌟</div>
                  <Link to={user ? '/daily-fortune' : '/auth?mode=register'}>
                    <Button variant="accent" size="lg">
                      {profile?.daily_fortune_claimed_at
                        ? t('home.dailyFortune.claimed')
                        : t('home.dailyFortune.freeDraw')}
                    </Button>
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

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
                      <div className="flex items-center justify-between">
                        <div className="flex gap-1">
                          {example.stars.slice(0, 3).map((_star, i) => (
                            <span key={i} className="text-lg">
                              ⭐
                            </span>
                          ))}
                        </div>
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
                {language === 'zh'
                  ? '暂无案例展示，敬请期待'
                  : 'No examples yet, stay tuned'}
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
                  <p className="text-gray-600">
                    {t('home.features.aiInterpretationDesc')}
                  </p>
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
                  <p className="text-gray-600">
                    {t('home.features.dailyLuckDesc')}
                  </p>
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
                  <p className="text-gray-600">
                    {t('home.features.privacyFirstDesc')}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-4">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
          >
            <Card className="bg-gradient-to-br from-purple-900/80 to-indigo-900/80 border-purple-500/30">
              <CardContent className="p-12">
                <div className="text-6xl mb-6">🔮</div>
                <h2 className="text-3xl font-bold text-white mb-4">
                  {language === 'zh'
                    ? '准备好探索你的命运了吗？'
                    : 'Ready to explore your destiny?'}
                </h2>
                <p className="text-gray-300 mb-8">
                  {language === 'zh'
                    ? '每一次占卜都是一次与命运对话的机会'
                    : 'Each divination is an opportunity to converse with destiny'}
                </p>
                <Link to={user ? '/divination' : '/auth?mode=register'}>
                  <Button variant="accent" size="xl">
                    {t('home.hero.cta')}
                  </Button>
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
          <p className="text-gray-500 text-sm">
            © {new Date().getFullYear()} WhatsFate.net
          </p>
        </div>
      </div>
    </div>
  )
}
