import type { Metadata } from 'next'
import LegalPageClient from '@/components/legal/LegalPageClient'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'WhatsFate Terms of Service - rules and guidelines for using our AI-powered cultural personality insights platform.',
}

export default function TermsPage() {
  return <LegalPageClient page="terms" />
}
