import type { Metadata } from 'next'
import LegalPageClient from '@/components/legal/LegalPageClient'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'WhatsFate Privacy Policy - how we collect, use, and protect your personal information.',
}

export default function PrivacyPage() {
  return <LegalPageClient page="privacy" />
}
