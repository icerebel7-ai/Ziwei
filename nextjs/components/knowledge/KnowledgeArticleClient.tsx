'use client'

import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useLanguage } from '@/contexts/LanguageContext'
import { BookOpen, ChevronRight, Tag, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Article {
  id: string
  slug: string
  category: string
  title_zh: string
  title_en: string
  summary_zh: string
  summary_en: string
  content_zh: string
  content_en: string
  tags: string[]
  tags_en: string[]
  created_at: string
}

interface RelatedArticle {
  id: string
  slug: string
  category: string
  title_zh: string
  title_en: string
  summary_zh: string
  summary_en: string
  tags: string[]
  tags_en: string[]
}

const CATEGORY_LABEL: Record<string, { zh: string; en: string }> = {
  'basics':      { zh: '基础入门', en: 'Foundations' },
  'main-stars':  { zh: '主星',     en: 'Main Stars' },
  'aux-stars':   { zh: '辅星化曜', en: 'Auxiliary Stars' },
  'palaces':     { zh: '十二宫',   en: 'Twelve Palaces' },
  'four-trans':  { zh: '四化',     en: 'Four Transformations' },
  'formations':  { zh: '格局',     en: 'Formations' },
}

export default function KnowledgeArticleClient({ article, related }: { article: Article; related: RelatedArticle[] }) {
  const { language } = useLanguage()
  const cat = CATEGORY_LABEL[article.category] ?? { zh: article.category, en: article.category }
  const content = language === 'zh' ? article.content_zh : article.content_en

  return (
    <div className="min-h-screen py-12 px-4">
      <div className="container mx-auto max-w-3xl">

        {/* Breadcrumb */}
        <nav className="flex items-center gap-2 text-sm text-gray-500 mb-8">
          <Link href="/" className="hover:text-[#D4AF37] transition-colors">
            {language === 'zh' ? '首页' : 'Home'}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <Link href={`/knowledge/${article.category}`} className="hover:text-[#D4AF37] transition-colors">
            {language === 'zh' ? cat.zh : cat.en}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-[#D4AF37] truncate max-w-[200px]">
            {language === 'zh' ? article.title_zh : article.title_en}
          </span>
        </nav>

        {/* Article header */}
        <header className="mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/20 mb-4">
            <BookOpen className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span className="text-xs text-[#D4AF37] tracking-wider">
              {language === 'zh' ? cat.zh : cat.en}
            </span>
          </div>
          <h1 className="text-3xl md:text-4xl font-bold font-display text-white tracking-wide leading-tight mb-4">
            {language === 'zh' ? article.title_zh : article.title_en}
          </h1>
          {(language === 'zh' ? article.summary_zh : article.summary_en) && (
            <p className="text-lg text-gray-400 font-serif leading-relaxed border-l-2 border-[#D4AF37]/30 pl-4">
              {language === 'zh' ? article.summary_zh : article.summary_en}
            </p>
          )}
          {((language === 'zh' ? article.tags : article.tags_en) || []).length > 0 && (
            <div className="flex flex-wrap gap-2 mt-4">
              {(language === 'zh' ? article.tags : article.tags_en).map((tag) => (
                <span key={tag} className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-[#D4AF37]/10 text-[#D4AF37]/80 border border-[#D4AF37]/15">
                  <Tag className="h-2.5 w-2.5" />
                  {tag}
                </span>
              ))}
            </div>
          )}
        </header>

        {/* Article body */}
        <article className="prose prose-invert prose-gold max-w-none mb-12">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: ({ children }) => (
                <h1 className="text-2xl font-bold font-display text-white mt-10 mb-4 tracking-wide">{children}</h1>
              ),
              h2: ({ children }) => (
                <h2 className="text-xl font-bold font-display text-[#F5ECC8] mt-8 mb-3 tracking-wide border-b border-[#D4AF37]/15 pb-2">{children}</h2>
              ),
              h3: ({ children }) => (
                <h3 className="text-lg font-semibold text-[#E8D5A0] mt-6 mb-2">{children}</h3>
              ),
              p: ({ children }) => (
                <p className="text-gray-300 font-serif leading-relaxed mb-4 text-[15px]">{children}</p>
              ),
              strong: ({ children }) => (
                <strong className="text-[#F5ECC8] font-semibold">{children}</strong>
              ),
              em: ({ children }) => (
                <em className="text-gray-400 italic">{children}</em>
              ),
              ul: ({ children }) => (
                <ul className="space-y-1.5 my-4 ml-4">{children}</ul>
              ),
              ol: ({ children }) => (
                <ol className="space-y-1.5 my-4 ml-4 list-decimal">{children}</ol>
              ),
              li: ({ children }) => (
                <li className="text-gray-300 font-serif text-[15px] flex gap-2">
                  <span className="text-[#D4AF37] mt-1.5 shrink-0">✦</span>
                  <span>{children}</span>
                </li>
              ),
              hr: () => (
                <hr className="border-[#D4AF37]/15 my-8" />
              ),
              blockquote: ({ children }) => (
                <blockquote className="border-l-2 border-[#D4AF37]/40 pl-4 my-4 text-gray-400 italic">{children}</blockquote>
              ),
              code: ({ children }) => (
                <code className="px-1.5 py-0.5 rounded bg-[#D4AF37]/10 text-[#D4AF37] text-sm font-mono">{children}</code>
              ),
              a: ({ href, children }) => (
                <a href={href} className="text-[#D4AF37] underline underline-offset-2 hover:text-amber-400 transition-colors">{children}</a>
              ),
              table: ({ children }) => (
                <div className="overflow-x-auto my-6 rounded-lg border border-[#D4AF37]/15">
                  <table className="w-full text-sm">{children}</table>
                </div>
              ),
              thead: ({ children }) => (
                <thead className="bg-[#D4AF37]/10 border-b border-[#D4AF37]/20">{children}</thead>
              ),
              tbody: ({ children }) => (
                <tbody className="divide-y divide-white/5">{children}</tbody>
              ),
              tr: ({ children }) => (
                <tr className="hover:bg-white/5 transition-colors">{children}</tr>
              ),
              th: ({ children }) => (
                <th className="px-4 py-2.5 text-left text-[#F5ECC8] font-semibold text-sm">{children}</th>
              ),
              td: ({ children }) => (
                <td className="px-4 py-2.5 text-gray-300 font-serif text-[14px] leading-relaxed">{children}</td>
              ),
            }}
          >
            {content}
          </ReactMarkdown>
        </article>

        {/* CTA */}
        <div className="rounded-xl bg-gradient-to-br from-[#0D1E3C] to-[#091422] border border-[#D4AF37]/20 p-6 text-center mb-10">
          <p className="text-[#F5ECC8] font-display text-lg mb-2">
            {language === 'zh' ? '用 AI 解读你的紫微命盘' : 'Read Your Zi Wei Chart with AI'}
          </p>
          <p className="text-gray-400 text-sm font-serif mb-4">
            {language === 'zh'
              ? '理论之外，更重要的是看见你自己的命盘。立即体验 AI 占卜，发现属于你的星曜组合。'
              : 'Beyond theory — see your own chart. Try an AI-powered reading and discover the stars that shape your destiny.'}
          </p>
          <Link href="/divination">
            <Button variant="accent" size="lg">
              {language === 'zh' ? '立即占卜' : 'Start Reading'}
            </Button>
          </Link>
        </div>

        {/* Related articles */}
        {related.length > 0 && (
          <section>
            <h2 className="text-base font-semibold text-[#F5ECC8] mb-3 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#D4AF37]" />
              {language === 'zh' ? '同分类文章' : 'More in this category'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {related.map((a) => (
                <Link
                  key={a.id}
                  href={`/knowledge/${a.category}/${a.slug}`}
                  className="bg-[#0D1E3C] border border-[#D4AF37]/15 rounded-xl p-4 hover:border-[#D4AF37]/35 hover:-translate-y-0.5 transition-all group"
                >
                  <p className="text-sm font-medium text-[#F5ECC8] group-hover:text-[#D4AF37] transition-colors line-clamp-2 mb-1">
                    {language === 'zh' ? a.title_zh : a.title_en}
                  </p>
                  <p className="text-xs text-gray-500 line-clamp-2 font-serif">
                    {language === 'zh' ? a.summary_zh : a.summary_en}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Back link */}
        <div className="mt-8">
          <Link href={`/knowledge/${article.category}`}>
            <Button variant="ghost" size="sm" className="text-gray-400 hover:text-[#D4AF37] gap-1.5">
              <ArrowLeft className="h-4 w-4" />
              {language === 'zh' ? `返回${cat.zh}` : `Back to ${cat.en}`}
            </Button>
          </Link>
        </div>

      </div>
    </div>
  )
}
