import type { Metadata } from 'next'
import LegalPageClient from '@/components/legal/LegalPageClient'

export const metadata: Metadata = {
  title: 'Refund Policy',
  description: 'WhatsFate Refund Policy - our guidelines for credit purchases, 14-day cooling-off period, and refund eligibility.',
}

export default function RefundPage() {
  return <LegalPageClient page="refund" />
}
