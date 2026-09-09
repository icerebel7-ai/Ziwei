import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import KnowledgeArticleClient from '@/components/knowledge/KnowledgeArticleClient'

export const revalidate = 3600

type Props = { params: Promise<{ category: string; slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('articles')
    .select('title_zh, title_en, summary_zh, summary_en, category, slug')
    .eq('slug', slug)
    .eq('is_published', true)
    .maybeSingle()

  if (error) {
    console.error(`Failed to load article metadata for slug "${slug}":`, error)
    throw error
  }

  if (!data) return {}
  return {
    title: `${data.title_zh} — WhatsFate 紫微斗数知识库`,
    description: data.summary_zh || data.title_zh,
    alternates: { canonical: `https://www.whatsfate.net/knowledge/${data.category}/${data.slug}` },
    openGraph: {
      title: `${data.title_en} — WhatsFate`,
      description: data.summary_en || data.title_en,
      url: `https://www.whatsfate.net/knowledge/${data.category}/${data.slug}`,
    },
  }
}

async function getArticle(slug: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('articles')
    .select('*')
    .eq('slug', slug)
    .eq('is_published', true)
    .maybeSingle()

  if (error) {
    console.error(`Failed to load published article for slug "${slug}":`, error)
    throw error
  }

  return data
}

async function getRelated(category: string, currentSlug: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('articles')
    .select('id, slug, category, title_zh, title_en, summary_zh, summary_en, tags, tags_en')
    .eq('category', category)
    .eq('is_published', true)
    .neq('slug', currentSlug)
    .order('display_order', { ascending: true })
    .limit(3)

  if (error) {
    console.error(`Failed to load related articles for category "${category}":`, error)
    throw error
  }

  return data ?? []
}

export default async function KnowledgeArticlePage({ params }: Props) {
  const { slug } = await params
  const article = await getArticle(slug)
  if (!article) notFound()

  const related = await getRelated(article.category, slug)

  return <KnowledgeArticleClient article={article} related={related} />
}
