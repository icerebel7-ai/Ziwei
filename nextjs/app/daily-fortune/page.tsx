import type { Metadata } from 'next'
import DailyFortuneClient from '@/components/DailyFortuneClient'

export const revalidate = 3600

export async function generateMetadata(): Promise<Metadata> {
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  return {
    title: `Daily Zi Wei Dou Shu Fortune — ${today}`,
    description: `Today's Gan-Zhi almanac and AI-powered Zi Wei Dou Shu fortune reading for ${today}. Discover auspicious activities, wealth direction, and daily guidance.`,
    keywords: ['daily fortune', 'zi wei dou shu today', 'gan zhi calendar', 'chinese almanac', 'daily horoscope'],
    alternates: {
      canonical: 'https://www.whatsfate.net/daily-fortune',
      languages: {
        'zh': 'https://www.whatsfate.net/daily-fortune?lang=zh',
        'en': 'https://www.whatsfate.net/daily-fortune?lang=en',
      },
    },
    openGraph: {
      title: `Daily Fortune — ${today} | WhatsFate`,
      description: `Your Zi Wei Dou Shu daily reading for ${today}`,
      url: 'https://www.whatsfate.net/daily-fortune',
    },
  }
}

export default function DailyFortunePage() {
  const now = new Date()
  const today = now.toISOString().split('T')[0]
  const todayLabel = now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Article',
          'headline': `Daily Zi Wei Dou Shu Fortune — ${todayLabel}`,
          'datePublished': today,
          'publisher': { '@type': 'Organization', 'name': 'WhatsFate', 'url': 'https://www.whatsfate.net' },
        })}}
      />
      <DailyFortuneClient />
    </>
  )
}
