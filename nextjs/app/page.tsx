import type { Metadata } from 'next'
import { Suspense } from 'react'
import { preload } from 'react-dom'
import { createClient } from '@/lib/supabase/server'
import HomePageClient from '@/components/HomePageClient'
import HomeExamples from '@/components/home/HomeExamples'
import { getShanghaiDateKey, selectDailyPairIds } from '@/lib/daily-examples'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'WhatsFate — AI-Powered Zi Wei Dou Shu Divination',
  description: 'Unlock your destiny with AI-powered Purple Star Astrology. Free daily fortune, personalized Zi Wei Dou Shu readings in Chinese and English.',
  keywords: ['zi wei dou shu', 'purple star astrology', 'chinese astrology', 'daily fortune', 'divination'],
  alternates: {
    canonical: 'https://www.whatsfate.net',
    languages: { 'zh': 'https://www.whatsfate.net?lang=zh', 'en': 'https://www.whatsfate.net?lang=en' },
  },
  openGraph: {
    title: 'WhatsFate — AI Zi Wei Dou Shu',
    description: 'Your personalized destiny reading powered by ancient Chinese astrology and modern AI.',
    url: 'https://www.whatsfate.net',
  },
}

async function getHomeData() {
  const supabase = await createClient()
  const candidatesRes = await supabase
    .from('examples')
    .select('pair_id, domain')
    .eq('locale', 'zh')

  if (candidatesRes.error) {
    console.error('Failed to load homepage example candidates:', candidatesRes.error)
    return { examples: [] }
  }

  const pairIds = selectDailyPairIds(
    candidatesRes.data ?? [],
    getShanghaiDateKey(),
  )
  if (pairIds.length === 0) return { examples: [] }

  const examplesRes = await supabase
    .from('examples')
    .select('*')
    .in('pair_id', pairIds)

  if (examplesRes.error) {
    console.error('Failed to load homepage examples:', examplesRes.error)
    return { examples: [] }
  }

  const examples = examplesRes.data ?? []
  const order = new Map(pairIds.map((pairId, index) => [pairId, index]))

  return {
    examples: examples
      .filter((example) => order.has(example.pair_id))
      .sort((left, right) => order.get(left.pair_id)! - order.get(right.pair_id)!),
  }
}

async function DailyExamples() {
  const { examples } = await getHomeData()
  return <HomeExamples examples={examples} />
}

export default function HomePage() {
  // Discover the above-the-fold CSS background before styles and hydration.
  preload('/home-starfield.svg', { as: 'image', fetchPriority: 'high' })

  return (
    <Suspense>
      <HomePageClient examplesSlot={
        <Suspense fallback={<HomeExamples />}>
          <DailyExamples />
        </Suspense>
      } />
    </Suspense>
  )
}
