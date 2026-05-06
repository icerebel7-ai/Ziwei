import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import DivinationCard from '@/components/DivinationCard'
import { getRandomCards, type Card as CardType } from '@/lib/cards-data'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import { Sun, Sparkles, ArrowLeft, Check } from 'lucide-react'

export default function DailyFortune() {
  const navigate = useNavigate()
  const { user, profile, refreshProfile } = useAuth()
  const { language, t } = useLanguage()

  const [isClaiming, setIsClaiming] = useState(false)
  const [fortune, setFortune] = useState<{
    stars: CardType[]
    message: string
    claimedAt: string
  } | null>(null)

  useEffect(() => {
    if (!user) {
      navigate('/auth?mode=login')
      return
    }

    checkDailyFortune()
  }, [user])

  const checkDailyFortune = async () => {
    if (!user) return

    try {
      const { data } = await supabase
        .from('daily_fortunes')
        .select('*')
        .eq('user_id', user.id)
        .order('claimed_at', { ascending: false })
        .limit(1)
        .single()

      if (data) {
        // Check if claimed today
        const claimedDate = new Date(data.claimed_at)
        const today = new Date()
        const isToday = claimedDate.toDateString() === today.toDateString()

        if (isToday) {
          const cards = data.stars.map((id: string) => {
            const { cards } = require('@/lib/cards-data')
            return cards.find((c: CardType) => c.id === id)
          }).filter(Boolean)

          setFortune({
            stars: cards,
            message: data.message,
            claimedAt: data.claimed_at,
          })
        }
      }
    } catch (error) {
      // No fortune claimed today
      console.log('No fortune claimed today')
    }
  }

  const claimDailyFortune = async () => {
    if (!user) return

    setIsClaiming(true)

    try {
      // Draw 3 random cards
      const stars = getRandomCards(3)

      // Generate fortune message based on cards
      const messages = language === 'zh' ? [
        '今日星曜呈现和谐之势，适合处理人际关系和沟通事务。',
        '今日星曜显示机遇降临，把握当下，勇敢行动。',
        '今日星曜提醒稳中求进，不宜冒进，耐心等待时机。',
        '今日星曜预示收获季节，之前的付出将有所回报。',
        '今日星曜显示能量充沛，适合开展新计划和创意工作。',
      ] : [
        'Today\'s stars show harmony, good for relationships and communication.',
        'Today\'s stars indicate opportunities, seize the moment and act boldly.',
        'Today\'s stars remind us to be steady, avoid rash actions, wait patiently.',
        'Today\'s stars forecast a harvest season, previous efforts will be rewarded.',
        'Today\'s stars show abundant energy, good for new plans and creative work.',
      ]

      const message = messages[Math.floor(Math.random() * messages.length)]

      // Save to database
      await supabase.from('daily_fortunes').insert({
        user_id: user.id,
        stars: stars.map((s) => s.id),
        message,
      })

      // Update profile
      await supabase
        .from('profiles')
        .update({ daily_fortune_claimed_at: new Date().toISOString() })
        .eq('id', user.id)

      await refreshProfile()

      setFortune({
        stars,
        message,
        claimedAt: new Date().toISOString(),
      })

      toast.success(
        language === 'zh' ? '每日运势已抽取！' : 'Daily fortune drawn!'
      )
    } catch (error) {
      console.error('Error claiming daily fortune:', error)
      toast.error(
        language === 'zh' ? '抽取失败，请重试' : 'Failed to claim, please try again'
      )
    } finally {
      setIsClaiming(false)
    }
  }

  const isClaimedToday = fortune?.claimedAt
    ? new Date(fortune.claimedAt).toDateString() === new Date().toDateString()
    : false

  if (!user) {
    return null
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="container mx-auto max-w-4xl">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate('/')}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sun className="h-6 w-6 text-yellow-400" />
            {t('dailyFortune.title')}
          </h1>
        </div>

        {isClaimedToday && fortune ? (
          /* Result View */
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Message Card */}
            <Card className="bg-gradient-to-br from-yellow-50 to-orange-50 border-yellow-400/30">
              <CardHeader>
                <CardTitle className="text-gray-900 flex items-center gap-2">
                  <Check className="h-5 w-5 text-green-500" />
                  {t('dailyFortune.todayFortune')}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-gray-800 text-lg leading-relaxed">
                  {fortune.message}
                </p>
              </CardContent>
            </Card>

            {/* Stars */}
            <div>
              <h2 className="text-xl font-semibold text-white mb-4 text-center">
                {t('dailyFortune.starsDrawn')}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {fortune.stars.map((card, index) => (
                  <DivinationCard
                    key={card.id}
                    card={card}
                    index={index}
                    isRevealed={true}
                  />
                ))}
              </div>
            </div>

            {/* Info */}
            <div className="text-center">
              <p className="text-gray-400">
                {t('dailyFortune.comeBackTomorrow')}
              </p>
            </div>
          </motion.div>
        ) : (
          /* Claim View */
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-8"
          >
            {/* Hero */}
            <div className="text-center py-12">
              <motion.div
                animate={{ rotate: [0, 10, -10, 0] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="inline-block mb-6"
              >
                <div className="p-6 rounded-full bg-gradient-to-br from-yellow-400 to-orange-500">
                  <Sun className="h-16 w-16 text-white" />
                </div>
              </motion.div>
              <h2 className="text-3xl font-bold text-white mb-4">
                {t('dailyFortune.title')}
              </h2>
              <p className="text-gray-300 max-w-md mx-auto">
                {language === 'zh'
                  ? '每日免费抽取今日星曜，了解今日运势走向'
                  : 'Draw your daily stars for free and know today\'s fortune'}
              </p>
            </div>

            {/* Claim Button */}
            <div className="flex justify-center">
              <Button
                variant="accent"
                size="xl"
                onClick={claimDailyFortune}
                disabled={isClaiming}
                className="text-lg"
              >
                {isClaiming ? (
                  <>
                    <Sparkles className="h-5 w-5 mr-2 animate-spin" />
                    {language === 'zh' ? '抽取中...' : 'Drawing...'}
                  </>
                ) : (
                  <>
                    <Sun className="h-5 w-5 mr-2" />
                    {t('dailyFortune.claim')}
                  </>
                )}
              </Button>
            </div>

            {/* Note */}
            <p className="text-center text-gray-500 text-sm">
              {language === 'zh'
                ? '✨ 每日00:00重置'
                : '✨ Resets daily at midnight'}
            </p>
          </motion.div>
        )}
      </div>
    </div>
  )
}
