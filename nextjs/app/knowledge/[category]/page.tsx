import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import KnowledgeCategoryClient from '@/components/knowledge/KnowledgeCategoryClient'

export const revalidate = 3600

const CATEGORY_META: Record<string, { zh: string; en: string; descZh: string; descEn: string }> = {
  'basics':      { zh: '基础入门', en: 'Foundations',        descZh: '紫微斗数起源、命盘解读与大运流年基础知识', descEn: 'Origins, chart basics, major cycles and annual luck' },
  'main-stars':  { zh: '主星',     en: 'Main Stars',         descZh: '十四颗主星的性格特质、五行属性与命盘影响详解', descEn: 'Detailed profiles of all 14 main stars and their chart influence' },
  'aux-stars':   { zh: '辅星化曜', en: 'Auxiliary Stars',    descZh: '辅星与化曜的能量特性及其对命盘的修饰作用', descEn: 'How auxiliary stars and transformations modify the chart' },
  'palaces':     { zh: '十二宫',   en: 'Twelve Palaces',     descZh: '十二宫位的含义、对应领域与解读要点', descEn: 'Meanings, life domains, and interpretation of all 12 palaces' },
  'four-trans':  { zh: '四化',     en: 'Four Transformations', descZh: '化禄化权化科化忌四化飞星的机制与应用', descEn: 'How Hua Lu, Quan, Ke, and Ji transform the chart' },
  'formations':  { zh: '格局',     en: 'Formations',         descZh: '十大格局与特殊星象组合的判断与解析', descEn: 'Identifying and interpreting the Ten Great Formations' },
}

type Props = { params: Promise<{ category: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params
  const meta = CATEGORY_META[category]
  if (!meta) return {}
  return {
    title: `${meta.zh} · 紫微斗数知识库 — WhatsFate`,
    description: meta.descZh,
    alternates: { canonical: `https://whatsfate.net/knowledge/${category}` },
    openGraph: {
      title: `${meta.en} — Zi Wei Dou Shu Knowledge Base`,
      description: meta.descEn,
      url: `https://whatsfate.net/knowledge/${category}`,
    },
  }
}

export async function generateStaticParams() {
  return Object.keys(CATEGORY_META).map((category) => ({ category }))
}

async function getArticles(category: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('articles')
    .select('id, slug, category, title_zh, title_en, summary_zh, summary_en, tags, display_order, created_at')
    .eq('category', category)
    .eq('is_published', true)
    .order('display_order', { ascending: true })
  return data ?? []
}

export default async function KnowledgeCategoryPage({ params }: Props) {
  const { category } = await params
  const meta = CATEGORY_META[category]
  if (!meta) notFound()

  const articles = await getArticles(category)

  return (
    <KnowledgeCategoryClient
      category={category}
      categoryMeta={meta}
      articles={articles}
      allCategories={CATEGORY_META}
    />
  )
}
