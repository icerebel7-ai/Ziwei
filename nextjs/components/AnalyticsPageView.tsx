'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { recordAnalyticsEvent } from '@/lib/analytics/events'

export default function AnalyticsPageView() {
  const pathname = usePathname()
  useEffect(() => {
    void recordAnalyticsEvent('page_view', pathname)
  }, [pathname])
  return null
}
