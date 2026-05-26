'use client'

import Link from 'next/link'
import { useLanguage } from '@/contexts/LanguageContext'
import { BookOpen, ChevronRight, Tag } from 'lucide-react'

interface Article {
  id: string
  slug: string
  category: string
  title_zh: string
  title_en: string
  summary_zh: string
  summary_en: string
  tags: string[]
  tags_en: string[]
  display_order: number
  created_at: string
}

interface CategoryMeta {
  zh: string
  en: string
  descZh: string
  descEn: string
}

interface Props {
  category: string
  categoryMeta: CategoryMeta
  articles: Article[]
  allCategories: Record<string, CategoryMeta>
}

export default function KnowledgeCategoryClient({ category, categoryMeta, articles, allCategories }: Props) {
  const { language } = useLanguage()

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="container mx-auto max-w-5xl">

        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-gray-500 mb-8">
          <Link href="/" className="hover:text-[#D4AF37] transition-colors">
            {language === 'zh' ? '首页' : 'Home'}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-[#D4AF37]">
            {language === 'zh' ? categoryMeta.zh : categoryMeta.en}
          </span>
        </nav>

        <div className="flex gap-8">
          {/* Sidebar — category nav */}
          <aside className="hidden lg:block w-48 shrink-0">
            <div className="sticky top-24">
              <p className="text-xs text-[#D4AF37]/60 tracking-wider mb-3 uppercase">
                {language === 'zh' ? '分类导航' : 'Categories'}
              </p>
              <nav className="flex flex-col gap-1">
                {Object.entries(allCategories).map(([id, meta]) => (
                  <Link
                    key={id}
                    href={`/knowledge/${id}`}
                    className={`px-3 py-2 rounded-lg text-sm transition-colors ${
                      id === category
                        ? 'bg-[#D4AF37]/15 text-[#D4AF37] font-medium'
                        : 'text-gray-400 hover:text-[#F5ECC8] hover:bg-white/5'
                    }`}
                  >
                    {language === 'zh' ? meta.zh : meta.en}
                  </Link>
                ))}
              </nav>
            </div>
          </aside>

          {/* Main content */}
          <main className="flex-1 min-w-0">
            {/* Header */}
            <div className="mb-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/20 mb-3">
                <BookOpen className="h-3.5 w-3.5 text-[#D4AF37]" />
                <span className="text-xs text-[#D4AF37] tracking-wider">
                  {language === 'zh' ? '紫微知识库' : 'Zi Wei Knowledge'}
                </span>
              </div>
              <h1 className="text-3xl font-bold font-display text-white tracking-wide mb-2">
                {language === 'zh' ? categoryMeta.zh : categoryMeta.en}
              </h1>
              <p className="text-gray-400 font-serif leading-relaxed">
                {language === 'zh' ? categoryMeta.descZh : categoryMeta.descEn}
              </p>
            </div>

            {/* Mobile category tabs */}
            <div className="lg:hidden flex flex-wrap gap-2 mb-6">
              {Object.entries(allCategories).map(([id, meta]) => (
                <Link
                  key={id}
                  href={`/knowledge/${id}`}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                    id === category
                      ? 'bg-[#D4AF37] text-[#0A1628]'
                      : 'bg-[#0D1E3C] border border-[#D4AF37]/25 text-[#D4AF37]'
                  }`}
                >
                  {language === 'zh' ? meta.zh : meta.en}
                </Link>
              ))}
            </div>

            {/* Article list */}
            {articles.length === 0 ? (
              <div className="text-center py-16 text-gray-500">
                {language === 'zh' ? '该分类暂无文章，敬请期待' : 'No articles yet — check back soon'}
              </div>
            ) : (
              <div className="space-y-4">
                {articles.map((article) => (
                  <Link
                    key={article.id}
                    href={`/knowledge/${article.category}/${article.slug}`}
                    className="block bg-[#0D1E3C] border border-[#D4AF37]/15 rounded-xl p-5 hover:border-[#D4AF37]/40 hover:-translate-y-0.5 transition-all duration-200 group"
                  >
                    <h2 className="text-lg font-semibold text-[#F5ECC8] group-hover:text-[#D4AF37] transition-colors mb-1.5">
                      {language === 'zh' ? article.title_zh : article.title_en}
                    </h2>
                    {(language === 'zh' ? article.summary_zh : article.summary_en) && (
                      <p className="text-gray-400 text-sm font-serif leading-relaxed line-clamp-2 mb-3">
                        {language === 'zh' ? article.summary_zh : article.summary_en}
                      </p>
                    )}
                    <div className="flex items-center justify-between">
                      <div className="flex flex-wrap gap-1.5">
                        {((language === 'zh' ? article.tags : article.tags_en) || []).slice(0, 4).map((tag) => (
                          <span key={tag} className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-[#D4AF37]/10 text-[#D4AF37]/70">
                            <Tag className="h-2.5 w-2.5" />
                            {tag}
                          </span>
                        ))}
                      </div>
                      <ChevronRight className="h-4 w-4 text-gray-600 group-hover:text-[#D4AF37] transition-colors shrink-0" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
