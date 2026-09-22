import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { Language } from '@/i18n'
import { useHomeSerif } from './useHomeSerif'
import styles from './home-lower.module.css'

export default function HomeAction({ href, language }: { href: string; language: Language }) {
  const serifClassName = useHomeSerif()
  const zh = language === 'zh'
  const steps = zh ? ['提出问题', '抽取卡牌', '获得解读'] : ['Ask a question', 'Draw your cards', 'Explore your reading']
  return (
    <section className={`${styles.surface} ${styles.cta} ${serifClassName}`} aria-labelledby="home-action-title">
      <div className={`${styles.container} ${styles.ctaInner}`}>
        <svg className={styles.orbits} viewBox="0 0 590 450" fill="none" aria-hidden="true">
          <g stroke="currentColor" strokeWidth=".65" opacity=".7">
            <ellipse cx="335" cy="225" rx="185" ry="220" transform="rotate(25 335 225)" />
            <ellipse cx="335" cy="225" rx="135" ry="195" transform="rotate(-30 335 225)" />
            <ellipse cx="335" cy="225" rx="245" ry="110" transform="rotate(25 335 225)" />
            <ellipse cx="335" cy="225" rx="255" ry="83" transform="rotate(-25 335 225)" />
            <circle cx="385" cy="92" r="23" />
            <path d="M287 0V450M65 135H590" opacity=".4" />
          </g>
          <g fill="currentColor">
            <path d="M287 122l3 10 10 3-10 3-3 10-3-10-10-3 10-3zM416 293l2 8 8 2-8 2-2 8-2-8-8-2 8-2zM124 70l2 7 7 2-7 2-2 7-2-7-7-2 7-2z" />
            <circle cx="460" cy="46" r="1.5" /><circle cx="515" cy="200" r="1.5" />
            <circle cx="340" cy="370" r="1" /><circle cx="175" cy="318" r="1.5" />
            <circle cx="490" cy="345" r="1" /><circle cx="228" cy="40" r="1" />
          </g>
        </svg>
        <div className={styles.ctaCopy}>
          <h2 id="home-action-title" className={`${styles.ctaTitle} ${styles.serif}`}>
            {zh ? '别人的疑问里，' : 'Their questions.'}<br />
            {zh ? '是否也有你的心事？' : 'What’s on your mind?'}
          </h2>
          <p className={styles.ctaDescription}>{zh ? '从你的问题开始，获得属于这次提问的解读。' : 'Start with your question. Discover a reading of your own.'}</p>
          <ol className={styles.steps}>
            {steps.map((step, index) => <li key={step}>{index > 0 && <ArrowRight aria-hidden="true" />}{step}</li>)}
          </ol>
        </div>
        <div className={styles.ctaAction}>
          <Link href={href} className={`${styles.ctaButton} ${styles.serif}`}>
            {zh ? '开始提问' : 'Ask your question'}<ArrowRight aria-hidden="true" className="h-6 w-6" />
          </Link>
          <p className={styles.cost}>{zh ? '每次占卜消耗 10 积分' : '10 credits per reading'}</p>
        </div>
      </div>
    </section>
  )
}
