import type { Metadata } from 'next'
import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import HomePageClient from '@/components/HomePageClient'

export const revalidate = 86400

export const metadata: Metadata = {
  title: 'WhatsFate — AI-Powered Zi Wei Dou Shu Divination',
  description: 'Unlock your destiny with AI-powered Purple Star Astrology. Free daily fortune, personalized Zi Wei Dou Shu readings in Chinese and English.',
  keywords: ['zi wei dou shu', 'purple star astrology', 'chinese astrology', 'daily fortune', 'divination'],
  alternates: {
    canonical: 'https://whatsfate.net',
    languages: { 'zh': 'https://whatsfate.net?lang=zh', 'en': 'https://whatsfate.net?lang=en' },
  },
  openGraph: {
    title: 'WhatsFate — AI Zi Wei Dou Shu',
    description: 'Your personalized destiny reading powered by ancient Chinese astrology and modern AI.',
    url: 'https://whatsfate.net',
  },
}

async function getHomeData() {
  const supabase = await createClient()
  const examplesRes = await supabase
    .from('examples')
    .select('*')
    .order('display_order', { ascending: true })
    .limit(6)
  return {
    examples: examplesRes.data ?? [],
  }
}

export default async function HomePage() {
  const { examples } = await getHomeData()
  return (
    <Suspense>
      <HomePageClient examples={examples} />
    </Suspense>
  )
}
