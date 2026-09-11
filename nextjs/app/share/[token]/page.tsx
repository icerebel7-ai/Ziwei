import type { Metadata } from 'next'
import PublicSharePage from '@/components/sharing/PublicSharePage'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'A shared reading',
  description: 'Explore a shared WhatsFate reading and discover your own perspective.',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return <PublicSharePage token={token} />
}
