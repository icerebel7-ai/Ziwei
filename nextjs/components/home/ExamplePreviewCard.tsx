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
        closeButtonClassName="right-2 top-2 inline-flex h-11 w-11 items-center justify-center p-0 text-gray-300 motion-reduce:transition-none sm:right-3 sm:top-3"
        overlayClassName="motion-reduce:animate-none motion-reduce:duration-0"
        className="h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-3xl grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden border-[#D4AF37]/20 bg-[#091728]/98 p-0 shadow-[0_24px_80px_rgba(0,0,0,0.65)] motion-reduce:animate-none motion-reduce:duration-0 sm:h-auto sm:max-h-[min(88dvh,52rem)] sm:rounded-2xl"
      >
        <DialogHeader className={`shrink-0 bg-gradient-to-r ${theme.gradient} px-5 pb-5 pt-6 pr-14 text-left sm:px-7 sm:pb-6 sm:pt-7 sm:pr-16`}>
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-white/70">
            <span>{labels.primaryCard}</span>
            <span aria-hidden="true">·</span>
            <span className="text-white">{palaceName}</span>
          </div>
          <DialogTitle className="break-words text-xl font-semibold leading-relaxed text-white sm:text-2xl">
            {example.question}
          </DialogTitle>
          <DialogDescription className="sr-only">{labels.description}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-7">
          <section aria-labelledby={`example-stars-${example.id}`}>
            <h3 id={`example-stars-${example.id}`} className="text-xs font-semibold uppercase tracking-[0.18em] text-[#D4AF37]">{labels.stars}</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {starNames.map((name, index) => (
                <span key={`${example.stars[index]}-${index}`} className="rounded-full border border-purple-400/25 bg-purple-400/10 px-3 py-1.5 text-sm text-purple-100">
                  {name}
                </span>
              ))}
            </div>
          </section>

          <section className="mt-7" aria-labelledby={`example-reading-${example.id}`}>
            <h3 id={`example-reading-${example.id}`} className="text-xs font-semibold uppercase tracking-[0.18em] text-[#D4AF37]">{labels.interpretation}</h3>
            <p className="mt-3 max-w-prose whitespace-pre-wrap break-words text-[15px] leading-7 text-gray-200 sm:text-base sm:leading-8">
              {example.interpretation_summary}
            </p>
          </section>
        </div>

        <div className="shrink-0 border-t border-white/10 bg-[#091728] px-5 py-3 sm:px-7">
          <DialogClose asChild>
            <Button variant="secondary" className="min-h-11 w-full sm:ml-auto sm:w-auto">{labels.close}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  )
}
