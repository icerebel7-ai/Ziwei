'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import ExamplePreviewCard, { type PreviewExample } from '@/components/home/ExamplePreviewCard'
import { CASE_THEMES } from './case-themes'
import { useHomeSerif } from './useHomeSerif'
import styles from './home-lower.module.css'

export default function HomeExamples({ examples: initialExamples }: { examples?: PreviewExample[] }) {
  const serifClassName = useHomeSerif()
  const { language } = useLanguage()
  // The streamed boundary can arrive after the language provider has switched from
  // the server default. Keep its first client render identical to the server HTML.
  const [renderLanguage, setRenderLanguage] = useState<'zh' | 'en'>('zh')

  useEffect(() => {
    setRenderLanguage(language)
  }, [language])

  const loading = initialExamples === undefined
  const examples = initialExamples?.filter(example => example.locale === renderLanguage) ?? []
  return (
    <section id="real-examples" className={`${styles.surface} ${styles.examples} ${serifClassName}`} aria-busy={loading} aria-labelledby="examples-heading">
      <div className={styles.container}>
        <div className={styles.heading}>
          <h2 id="examples-heading" className={`${styles.title} ${styles.serif}`}>
            {renderLanguage === 'zh' ? '真实问题 · 真实解读' : 'Real Questions · Real Readings'}
          </h2>
          <p className={styles.subtitle}>
            {renderLanguage === 'zh'
              ? '看看一个问题，如何展开成一次解读'
              : 'See how a question unfolds into a reading.'}
          </p>
        </div>
        <div className={styles.grid}>
          {loading ? CASE_THEMES.map(theme => (
            <div key={theme.name} aria-hidden="true" className={`${styles.card} ${styles.skeleton}`} style={{ '--case-accent': theme.accent } as CSSProperties}>
              <div className={styles.art} />
              <div className={styles.cardBody}>
                <div className={styles.question} />
                <div className={styles.summary} />
                <div className={styles.detail} />
              </div>
            </div>
          )) : examples.map((example, index) => (
            <ExamplePreviewCard key={example.id} example={example} language={renderLanguage} theme={CASE_THEMES[index]} />
          ))}
        </div>
        {examples.length === 0 && !loading && (
          <p className={styles.empty}>
            {renderLanguage === 'zh' ? '暂无案例展示，敬请期待' : 'No examples yet, stay tuned'}
          </p>
        )}
      </div>
    </section>
  )
}
