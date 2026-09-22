'use client'

import { ArrowUpRight } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { CaseTheme } from './case-themes'
import CaseLineArt from './CaseLineArt'
import styles from './home-lower.module.css'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { getCardById } from '@/lib/cards-data'
import type { Language } from '@/i18n'

export interface PreviewExample {
  id: string
  locale: 'zh' | 'en'
  pair_id: string
  question: string
  interpretation_summary: string
  stars: string[]
}

interface ExamplePreviewCardProps {
  example: PreviewExample
  language: Language
  theme: CaseTheme
}

function localizedStar(id: string, language: Language) {
  const card = getCardById(id)
  return card ? (language === 'zh' ? card.nameZh : card.nameEn) : id
}

export default function ExamplePreviewCard({ example, language, theme }: ExamplePreviewCardProps) {
  const palaceName = example.stars[0]
    ? localizedStar(example.stars[0], language)
    : language === 'zh' ? '命宫' : 'Life Palace'
  const starNames = example.stars.map((id) => localizedStar(id, language))
  const paragraphs = example.interpretation_summary.split(/\n\s*\n/).filter(Boolean)
  const labels = language === 'zh'
    ? {
        question: '真实问题',
        interpretation: '解读摘要',
        primaryCard: '主牌',
        stars: '星曜',
        preview: '查看完整内容',
        close: '关闭',
        description: '查看这个案例的完整问题和解读摘要。',
      }
    : {
        question: 'Real question',
        interpretation: 'Reading summary',
        primaryCard: 'Primary card',
        stars: 'Stars',
        preview: 'View full content',
        close: 'Close',
        description: 'View the full question and reading summary for this example.',
      }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className={styles.card}
          style={{ '--case-accent': theme.accent } as CSSProperties}
          data-case-theme={theme.name}
          data-example-id={example.id}
          data-pair-id={example.pair_id}
          aria-label={`${labels.preview}: ${example.question}`}
        >
          <span className={styles.art}>
            <CaseLineArt theme={theme} />
            <span className={`${styles.badge} ${styles.serif}`}>{palaceName}</span>
          </span>
          <span className={styles.cardBody}>
            <span className={`${styles.question} ${styles.serif}`}>{example.question}</span>
            <span className={styles.summary}>{example.interpretation_summary}</span>
            <span className={styles.detail}>
              {labels.preview}
              <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
            </span>
          </span>
        </button>
      </DialogTrigger>

      <DialogContent
        closeLabel={labels.close}
        closeButtonClassName="right-2 top-1.5 inline-flex h-11 w-11 items-center justify-center p-0 text-gray-300 motion-reduce:transition-none sm:right-3"
        overlayClassName="motion-reduce:animate-none motion-reduce:duration-0"
        className="flex max-h-[min(48rem,calc(100dvh-2rem))] w-[calc(100%-1.5rem)] max-w-2xl flex-col gap-0 overflow-hidden rounded-2xl border-white/15 bg-[#0D182B] p-0 shadow-[0_24px_80px_rgba(0,0,0,0.65)] motion-reduce:animate-none motion-reduce:duration-0 sm:max-h-[min(48rem,88dvh)] sm:rounded-2xl"
      >
        <div className={`flex min-h-14 shrink-0 items-center border-b border-white/10 bg-gradient-to-r ${theme.gradient} px-5 py-3 pr-16 sm:px-7 sm:pr-16`}>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium tracking-wide text-white/70">
            <span>{labels.primaryCard}</span>
            <span aria-hidden="true">·</span>
            <span className="break-words text-white">{palaceName}</span>
          </div>
        </div>

        <div
          role="region"
          aria-label={labels.preview}
          tabIndex={0}
          className="min-h-0 overflow-y-auto overscroll-contain px-5 py-5 [scrollbar-color:#46516a_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#D4AF37]/60 sm:px-7 sm:py-6"
        >
          <DialogHeader className="text-left">
            <DialogTitle className="break-words text-xl font-semibold leading-[1.5] text-white sm:text-2xl">
              {example.question}
            </DialogTitle>
            <DialogDescription className="sr-only">{labels.description}</DialogDescription>
          </DialogHeader>

          <section className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-white/10 pb-5" aria-labelledby={`example-stars-${example.id}`}>
            <h3 id={`example-stars-${example.id}`} className="text-xs font-medium tracking-wide text-slate-400">{labels.stars}</h3>
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {starNames.map((name, index) => (
                <span key={`${example.stars[index]}-${index}`} className="max-w-full break-words rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-xs leading-5 text-slate-200">
                  {name}
                </span>
              ))}
            </div>
          </section>

          <section className="mt-5" aria-labelledby={`example-reading-${example.id}`}>
            <h3 id={`example-reading-${example.id}`} className="text-xs font-semibold tracking-wider text-[#D4AF37]">{labels.interpretation}</h3>
            <div className="mt-3 space-y-4 whitespace-pre-wrap break-words text-[15px] leading-[1.85] text-slate-200 sm:text-base">
              {paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
            </div>
          </section>
        </div>

        <div className="flex shrink-0 justify-end border-t border-white/10 px-5 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] sm:px-7">
          <DialogClose asChild>
            <Button variant="secondary" className="min-h-11 w-full px-6 text-sm sm:w-auto">{labels.close}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  )
}
