'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { useLanguage } from '@/contexts/LanguageContext'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Sparkles, Compass, Shield, Sun, ArrowRight, MapPin, Star } from 'lucide-react'
import { useEffect, useState, useMemo, useRef } from 'react'
import { fortuneApi, referralApi } from '@/api'
import { useDailyBlessing } from '@/hooks/useDailyBlessing'
import { getCardById } from '@/lib/cards-data'
import { setRefCookie } from '@/lib/referral'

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
  locale: 'zh' | 'en'
  pair_id: string
  question: string
  interpretation_summary: string
  stars: string[]
}

interface HomePageClientProps {
  examples: Example[]
}

const PALACE_GRADIENTS = [
  'from-purple-900/70 to-indigo-900/70',
  'from-amber-900/70 to-yellow-900/70',
  'from-teal-900/70 to-emerald-900/70',
  'from-rose-900/70 to-pink-900/70',
  'from-blue-900/70 to-sky-900/70',
  'from-violet-900/70 to-purple-900/70',
]

export default function HomePageClient({ examples: initialExamples }: HomePageClientProps) {
  const { t, language } = useLanguage()
  const { user, loading: authLoading } = useAuth()
  const searchParams = useSearchParams()
  const ref = searchParams.get('ref')
  const examples = useMemo(
    () => initialExamples.filter((example) => example.locale === language),
    [initialExamples, language],
  )
  const [loading] = useState(false)
  const [aiFortune, setAiFortune] = useState<string>('')
  const [almanac, setAlmanac] = useState<AlmanacData | null>(null)
  const [fortuneLoading, setFortuneLoading] = useState(true)
  const { blessing, isDrawing, hasDrawnToday, fortuneEnabled, drawBlessing } = useDailyBlessing()
  const [showZwds, setShowZwds] = useState(false)
  const [inviterName, setInviterName] = useState<string | null>(null)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const refHandledRef = useRef(false)

  // Save referral cookie and fetch inviter name — only for unauthenticated visitors
  useEffect(() => {
    if (!ref || refHandledRef.current) return
    if (authLoading) return  // wait for auth state to resolve
    if (user) return         // already logged in: no action (PRD §2.2)

    refHandledRef.current = true
    setRefCookie(ref)
    referralApi.getInviterByCode(ref).then(result => {
      if (result.data) setInviterName(result.data as string)
    })
  }, [ref, user, authLoading])

  /* Gold starfield — Poisson disk sampling ensures no two stars overlap */
  const starParticles = useMemo(() => {
    let s = 42
    const rand = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }

    const minDist = 2.2
    const cellSize = minDist / Math.SQRT2
    const gridW = Math.ceil(100 / cellSize)
    const gridH = Math.ceil(100 / cellSize)
    const grid: (number | null)[] = new Array(gridW * gridH).fill(null)
    const points: { x: number; y: number }[] = []
    const active: number[] = []

    const gridIdx = (x: number, y: number) => Math.floor(x / cellSize) + Math.floor(y / cellSize) * gridW

    const tooClose = (x: number, y: number) => {
      const ci = Math.floor(x / cellSize)
      const cj = Math.floor(y / cellSize)
      for (let di = -2; di <= 2; di++) {
        for (let dj = -2; dj <= 2; dj++) {
          const ni = ci + di, nj = cj + dj
          if (ni < 0 || ni >= gridW || nj < 0 || nj >= gridH) continue
          const idx = grid[ni + nj * gridW]
          if (idx === null) continue
          const dx = points[idx].x - x, dy = points[idx].y - y
          if (dx * dx + dy * dy < minDist * minDist) return true
        }
      }
      return false
    }

    const addPoint = (x: number, y: number) => {
      const i = points.length
      points.push({ x, y })
      active.push(i)
      grid[gridIdx(x, y)] = i
    }

    addPoint(rand() * 100, rand() * 100)

    const maxAttempts = 16
    while (active.length > 0 && points.length < 1200) {
      const ai = Math.floor(rand() * active.length)
      const pt = points[active[ai]]
      let found = false
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const angle = rand() * Math.PI * 2
        const dist = minDist + rand() * minDist
        const nx = pt.x + Math.cos(angle) * dist
        const ny = pt.y + Math.sin(angle) * dist
        if (nx < 0 || nx >= 100 || ny < 0 || ny >= 100) continue
        if (tooClose(nx, ny)) continue
        addPoint(nx, ny)
        found = true
        break
      }
      if (!found) active.splice(ai, 1)
    }

    return points.map((p, i) => {
      let type: 'dot' | 'bright' | 'cross' = 'dot'
      if (i % 14 === 0) type = 'cross'
      else if (i % 6 === 0) type = 'bright'
      return {
        x: p.x, y: p.y, type,
        opacity: type === 'cross' ? 0.3 : type === 'bright' ? 0.2 : 0.1 + rand() * 0.15,
        duration: 3 + rand() * 4,
        delay: rand() * 3,
      }
    })
  }, [])

  /* Zodiac ring — deterministic golden-angle star distribution */
  const zodiacSegments = useMemo(() =>
    [...Array(12)].map((_, i) => {
      const angle = (i * 30) * (Math.PI / 180)
      return {
        x1: 400 + 190 * Math.cos(angle),
        y1: 400 + 190 * Math.sin(angle),
        x2: 400 + 360 * Math.cos(angle),
        y2: 400 + 360 * Math.sin(angle),
      }
    }), [])

  const zodiacDots = useMemo(() =>
    [...Array(48)].map((_, i) => {
      const angle = i * (137.508 * Math.PI / 180)
      const r = 70 + (i % 22) * 14
      return {
        cx: 400 + r * Math.cos(angle),
        cy: 400 + r * Math.sin(angle),
        r: i % 4 === 0 ? 1.8 : i % 2 === 0 ? 1.1 : 0.55,
        opacity: 0.12 + (i % 6) * 0.07,
      }
    }), [])

  useEffect(() => { fetchTodayFortune() }, [language])

  const fetchTodayFortune = async () => {
    setFortuneLoading(true)
    try {
      const { data, error } = await fortuneApi.getDailyAlmanac(language)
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

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
  }

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  }

  return (
    <div className="min-h-screen relative">

      {/* Gold particle starfield — full page */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        {starParticles.map((p, i) => (
          <motion.div
            key={i}
            className="absolute"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            animate={{ opacity: [p.opacity, p.opacity + 0.6, p.opacity] }}
            transition={{ duration: p.duration, repeat: Infinity, delay: p.delay }}
          >
            {p.type === 'cross' ? (
              <svg width="18" height="18" viewBox="0 0 18 18" className="text-[#D4AF37]">
                <line x1="9" y1="0" x2="9" y2="18" stroke="currentColor" strokeWidth="1.2" opacity="0.8" />
                <line x1="0" y1="9" x2="18" y2="9" stroke="currentColor" strokeWidth="1.2" opacity="0.8" />
                <circle cx="9" cy="9" r="2.5" fill="currentColor" />
              </svg>
            ) : p.type === 'bright' ? (
              <div className="w-[4px] h-[4px] rounded-full bg-[#D4AF37] shadow-[0_0_6px_#D4AF37]" />
            ) : (
              <div className="w-[2px] h-[2px] rounded-full bg-[#D4AF37]/70" />
            )}
          </motion.div>
        ))}
      </div>

      {/* Referral invite banner — shown to unauthenticated visitors arriving via a ref link */}
      {ref && !user && !authLoading && !bannerDismissed && (
        <div className="relative z-10 w-full bg-amber-500/95 backdrop-blur-sm px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-amber-950 min-w-0">
            <span className="text-base shrink-0">🎁</span>
            <span className="text-sm font-medium truncate">
              {inviterName ? `${inviterName} ${t('referral.inviteBannerInvited')} ` : ''}
              {t('referral.inviteBannerText')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/auth?mode=register"
              className="px-3 py-1.5 bg-amber-950 text-amber-50 text-xs font-semibold rounded-full hover:bg-amber-900 transition-colors whitespace-nowrap"
            >
              {t('referral.claimBonus')}
            </Link>
            <button
              onClick={() => setBannerDismissed(true)}
              className="text-amber-800 hover:text-amber-950 text-xl leading-none"
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* ── Hero Section ── */}
      <section className="relative min-h-[50vh] flex items-center py-10 px-4 overflow-hidden">

        {/* Zodiac ring background */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <svg
            viewBox="0 0 800 800"
            className="w-[min(100vw,780px)] h-[min(100vw,780px)] opacity-[0.13]"
            aria-hidden="true"
          >
            <circle cx="400" cy="400" r="370" fill="none" stroke="#D4AF37" strokeWidth="0.9" />
            <circle cx="400" cy="400" r="310" fill="none" stroke="#D4AF37" strokeWidth="0.5" />
            <circle cx="400" cy="400" r="190" fill="none" stroke="#D4AF37" strokeWidth="0.5" />
            <circle cx="400" cy="400" r="80"  fill="none" stroke="#D4AF37" strokeWidth="0.5" />
            {zodiacSegments.map((seg, i) => (
              <line
                key={i}
                x1={seg.x1} y1={seg.y1}
                x2={seg.x2} y2={seg.y2}
                stroke="#D4AF37" strokeWidth="0.6" opacity="0.7"
              />
            ))}
            {zodiacDots.map((dot, i) => (
              <circle key={i} cx={dot.cx} cy={dot.cy} r={dot.r} fill="#D4AF37" opacity={dot.opacity} />
            ))}
          </svg>
        </div>

        {/* Centered content */}
        <div className="container mx-auto relative z-10 text-center">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>

            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/30 mb-6">
              <Sparkles className="h-4 w-4 text-[#D4AF37]" />
              <span className="text-sm text-[#D4AF37] tracking-wide font-medium">
                {language === 'zh' ? '紫微斗数占卜' : 'Zi Wei Oracle'}
              </span>
            </div>

            {/* H1 */}
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold font-display text-transparent bg-clip-text bg-gradient-to-r from-[#F5ECC8] via-[#E8D5A0] to-white mb-5 tracking-wide leading-tight max-w-3xl mx-auto">
              {t('home.hero.title')}
            </h1>

            {/* Subtitle */}
            <p className="text-base md:text-lg text-[#A8B8CC] mb-8 max-w-xl mx-auto font-light font-serif tracking-wider leading-relaxed">
              {t('home.hero.subtitle')}
            </p>

            {/* Dual CTA */}
            <div className="flex flex-wrap gap-3 justify-center mb-4">
              <Link href={user ? '/divination' : '/auth?mode=login&redirect=/divination'}>
                <Button variant="accent" size="xl" className="text-lg group">
                  {t('home.hero.cta')}
                  <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                </Button>
              </Link>
              <Button
                variant="outline"
                size="xl"
                className="text-lg border-[#D4AF37]/30 text-[#E8D5A0] hover:bg-[#D4AF37]/10"
                onClick={() => setShowZwds(!showZwds)}
              >
                {language === 'zh' ? '什么是紫微斗数？' : 'What is ZWDS?'}
              </Button>
            </div>

            {/* ZWDS expandable */}
            <AnimatePresence>
              {showZwds && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className="overflow-hidden"
                >
                  <p className="text-[#A8B8CC]/80 text-sm leading-relaxed p-4 rounded-xl bg-[#0D1E3C] border border-[#D4AF37]/10 max-w-lg mx-auto mt-2">
                    {language === 'zh'
                      ? '紫微斗数诞生于宋朝，以出生时刻的星宿排布将人生划分为十二个宫位，涵盖财富、爱情、事业、健康、子嗣等各个维度，是中国最精密的命理体系之一。'
                      : 'Born in the Song Dynasty, Zi Wei Dou Shu maps your birth moment onto 12 life palaces — governing wealth, love, career, health, and fate. It is one of the most precise destiny systems in Chinese astrology.'}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

          </motion.div>
        </div>
      </section>

      {/* ── Today's Fortune & Blessing ── */}
      {fortuneEnabled && (
      <section className="py-6 px-4">
        <div className="container mx-auto max-w-5xl">

          {/* Section title */}
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold font-display text-white tracking-wide">
              {language === 'zh' ? '今日运势 & 寄语' : "Today's Fortune & Message"}
            </h2>
          </div>

          {fortuneLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#0D1E3C] border border-white/10 p-8">
                <div className="animate-pulse space-y-4">
                  <div className="h-5 bg-white/10 rounded w-1/3" />
                  <div className="h-20 bg-white/10 rounded" />
                  <div className="h-4 bg-white/10 rounded w-2/3" />
                </div>
              </div>
              <div className="rounded-2xl bg-[#0D1E3C] border border-white/10 p-8">
                <div className="animate-pulse space-y-4">
                  <div className="h-5 bg-white/10 rounded w-1/3 mx-auto" />
                  <div className="h-16 bg-white/10 rounded" />
                </div>
              </div>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              {/* Left card — Today's Fortune */}
              <div className="rounded-2xl bg-[#0D1E3C] border border-[#D4AF37]/25 shadow-lg shadow-black/30 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sun className="h-4 w-4 text-[#D4AF37]" />
                    <h3 className="text-base font-bold text-[#F5ECC8] tracking-wide">
                      {language === 'zh' ? '今日运势 Today\'s Fortune' : "Today's Fortune"}
                    </h3>
                  </div>
                  {almanac && (
                    <span className="text-xs text-[#D4AF37]/60 font-medium">
                      {almanac.date}
                    </span>
                  )}
                </div>

                {almanac && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/10 border border-emerald-400/20 text-emerald-300 flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {language === 'zh' ? `财神${almanac.wealthDir}` : `Wealth ${almanac.wealthDir}`}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-red-400/10 border border-red-400/20 text-red-300">
                      {almanac.clash}
                    </span>
                  </div>
                )}

                {aiFortune && (
                  <p className="text-gray-200 text-sm leading-relaxed font-display">
                    {aiFortune}
                  </p>
                )}

                {almanac && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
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

              {/* Right card — Daily Blessing */}
              <div className="rounded-2xl bg-[#0D1E3C] border border-[#D4AF37]/20 shadow-lg shadow-black/30 p-5 flex flex-col">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="h-4 w-4 text-[#D4AF37]" />
                  <h3 className="text-base font-bold text-[#F5ECC8] tracking-wide">
                    {language === 'zh' ? '每日寄语 Daily Oracle' : 'Daily Oracle'}
                  </h3>
                </div>

                <div className="flex-1 flex flex-col items-center justify-center text-center">
                  {hasDrawnToday && blessing ? (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                      <p className="text-[#F5ECC8] text-2xl leading-relaxed italic font-serif max-w-lg">
                        {blessing}
                      </p>
                      <p className="text-gray-500 text-xs mt-3">
                        {language === 'zh' ? '明天再来抽取新的寄语' : 'Come back tomorrow for a new one'}
                      </p>
                    </motion.div>
                  ) : (
                    <div className="flex flex-col items-center gap-4">
                      <p className="text-gray-400 text-sm">
                        {language === 'zh' ? '每天一句话，给今天加点能量' : 'A warm word to brighten your day'}
                      </p>
                      <Button
                        variant="accent"
                        size="lg"
                        onClick={drawBlessing}
                        disabled={isDrawing}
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

      {/* ── Examples Showcase ── */}
      <section className="py-16 px-4">
        <div className="container mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold font-display text-white tracking-wide">
              {t('home.examples.title')}
            </h2>
            {examples.length > 0 && (
              <p className="text-gray-400 text-sm mt-2">
                {language === 'zh'
                  ? '命盘改变了他们的认知 · Chart Readings That Hit Home'
                  : 'Chart Readings That Hit Home'}
              </p>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...Array(6)].map((_, i) => (
                <Card key={i} className="animate-pulse bg-[#0D1E3C] border border-white/10">
                  <CardContent className="p-0">
                    <div className="h-12 bg-white/10 rounded-t-xl" />
                    <div className="p-6 space-y-3">
                      <div className="h-4 bg-white/10 rounded w-3/4" />
                      <div className="h-16 bg-white/10 rounded" />
                    </div>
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
              {examples.map((example, idx) => {
                const starId = example.stars[0] || ''
                const card = getCardById(starId)
                const palaceName = card
                  ? (language === 'zh' ? card.nameZh : card.nameEn)
                  : (language === 'zh' ? '命宫' : 'Life Palace')
                const gradient = PALACE_GRADIENTS[idx % PALACE_GRADIENTS.length]
                return (
                  <motion.div key={example.id} variants={itemVariants}>
                    <Card className="h-full bg-[#0D1E3C] border border-white/[0.08] hover:border-[#D4AF37]/30 transition-all hover:-translate-y-1 hover:shadow-xl overflow-hidden">
                      {/* Palace header band */}
                      <div className={`bg-gradient-to-r ${gradient} px-5 py-3`}>
                        <span className="text-white font-semibold text-sm tracking-wide">
                          {palaceName}
                        </span>
                      </div>
                      <CardContent className="p-5">
                        <div className="flex items-center gap-2 text-sm text-[#D4AF37]/70 mb-3">
                          <Sparkles className="h-4 w-4" />
                          {t('home.examples.question')}
                        </div>
                        <h3 className="text-base font-semibold text-white mb-3 line-clamp-2">
                          {example.question}
                        </h3>
                        <p className="text-gray-300 text-sm line-clamp-3 mb-4">
                          {example.interpretation_summary}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(example.stars.length > 1
                            ? example.stars.slice(1, 4).map(id => {
                                const c = getCardById(id)
                                return c ? (language === 'zh' ? c.nameZh : c.nameEn) : id
                              })
                            : language === 'zh'
                              ? ['财帛宫', '官禄宫']
                              : ['Wealth', 'Career']
                          ).map((tag, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded text-xs bg-purple-500/20 text-purple-200 border border-purple-500/20"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                )
              })}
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

      {/* ── Features ── */}
      <section className="py-16 px-4">
        <div className="container mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl font-bold font-display text-white tracking-wide">
              {t('home.features.title')}
            </h2>
            <p className="text-gray-400 text-base mt-3 max-w-xl mx-auto font-serif">
              {language === 'zh'
                ? '超过1000年的命理智慧，现在以AI的方式触手可及'
                : 'Over 1,000 years of destiny wisdom, now accessible through AI'}
            </p>
          </div>
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            className="grid grid-cols-1 md:grid-cols-3 gap-8"
          >
            <motion.div variants={itemVariants}>
              <Card className="h-full bg-[#0D1E3C] border border-white/10 hover:border-[#D4AF37]/30 transition-all hover:-translate-y-1">
                <CardContent className="p-6 text-center">
                  <div className="inline-flex p-4 rounded-full bg-gradient-to-br from-[#D4AF37]/10 to-purple-600/10 mb-4">
                    <Compass className="h-8 w-8 text-[#D4AF37]" />
                  </div>
                  <h3 className="text-xl font-semibold text-white mb-2">
                    {t('home.features.aiInterpretation')}
                  </h3>
                  <p className="text-gray-300">{t('home.features.aiInterpretationDesc')}</p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div variants={itemVariants}>
              <Card className="h-full bg-[#0D1E3C] border border-white/10 hover:border-[#D4AF37]/30 transition-all hover:-translate-y-1">
                <CardContent className="p-6 text-center">
                  <div className="inline-flex p-4 rounded-full bg-gradient-to-br from-[#D4AF37]/10 to-purple-600/10 mb-4">
                    <Sun className="h-8 w-8 text-[#D4AF37]" />
                  </div>
                  <h3 className="text-xl font-semibold text-white mb-2">
                    {t('home.features.dailyLuck')}
                  </h3>
                  <p className="text-gray-300">{t('home.features.dailyLuckDesc')}</p>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div variants={itemVariants}>
              <Card className="h-full bg-[#0D1E3C] border border-white/10 hover:border-[#D4AF37]/30 transition-all hover:-translate-y-1">
                <CardContent className="p-6 text-center">
                  <div className="inline-flex p-4 rounded-full bg-gradient-to-br from-[#D4AF37]/10 to-purple-600/10 mb-4">
                    <Shield className="h-8 w-8 text-[#D4AF37]" />
                  </div>
                  <h3 className="text-xl font-semibold text-white mb-2">
                    {t('home.features.privacyFirst')}
                  </h3>
                  <p className="text-gray-300">{t('home.features.privacyFirstDesc')}</p>
                </CardContent>
              </Card>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ── CTA Section ── */}
      <section className="py-20 px-4">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div initial={{ opacity: 0, scale: 0.9 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}>
            <Card className="bg-gradient-to-br from-[#0D1E3C] to-[#0A1628] border border-[#D4AF37]/20">
              <CardContent className="p-12">
                <Star className="h-12 w-12 text-[#D4AF37] mb-6 mx-auto" />
                <h2 className="text-2xl font-bold font-display text-white tracking-wide mb-4">
                  {language === 'zh' ? '你的命盘，正在等待被解读' : 'Your destiny chart is waiting to be read'}
                </h2>
                <p className="text-gray-300 font-serif mb-8">
                  {language === 'zh' ? '每一次占卜，都是与星宿的一次对话' : 'Every reading is a conversation with the stars'}
                </p>
                <Link href={user ? '/divination' : '/auth?mode=login&redirect=/divination'}>
                  <Button variant="accent" size="xl">{t('home.hero.cta')}</Button>
                </Link>
                <p className="text-gray-400 text-sm mt-4">
                  {language === 'zh'
                    ? '✦ 每次占卜消耗 10 积分'
                    : '✦ 10 credits per reading'}
                </p>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </section>

      {/* ── Bottom Bar ── */}
      <div className="border-t border-white/10 bg-[#091422]">
        <p className="text-gray-500 text-sm text-center py-6">
          © {new Date().getFullYear()} WhatsFate.net · Zi Wei Dou Shu · All rights reserved
        </p>
      </div>

    </div>
  )
}
