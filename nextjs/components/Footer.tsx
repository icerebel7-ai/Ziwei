'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLanguage } from '@/contexts/LanguageContext'
import styles from './Footer.module.css'

export default function Footer() {
  const pathname = usePathname()
  const { t, language } = useLanguage()
  const zh = language === 'zh'

  if (pathname === '/auth/callback' || pathname === '/auth/reset-password') return null

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.footerMain}>
          <div>
            <Link href="/" className={styles.brand}>
              <svg viewBox="0 0 64 64" className={styles.brandIcon} fill="currentColor" aria-hidden="true"><path d="M32 2C35 26 38 29 62 32C38 35 35 38 32 62C29 38 26 35 2 32C26 29 29 26 32 2Z" /></svg>
              <span><span className={`${styles.brandName} ${styles.serif}`}>{zh ? '紫微斗数' : 'Zi Wei Dou Shu'}</span><span className={styles.brandEnglish}>WhatsFate</span></span>
            </Link>
            <p className={styles.brandDescription}>{zh ? '从星宿的视角，探索心中的疑问。' : 'A celestial perspective on the questions within.'}</p>
          </div>
          <nav aria-label={zh ? '页脚导航' : 'Footer navigation'}>
            <h2 className={`${styles.footerTitle} ${styles.serif}`}>{zh ? '探索' : 'Explore'}</h2>
            <ul className={styles.footerLinks}>
              <li><Link href="/">{t('nav.home')}</Link></li>
              <li><Link href="/divination">{t('nav.divination')}</Link></li>
              <li><Link href="/daily-fortune">{t('nav.dailyFortune')}</Link></li>
              <li><Link href="/recharge">{t('nav.recharge')}</Link></li>
            </ul>
          </nav>
          <div>
            <h2 className={`${styles.footerTitle} ${styles.serif}`}>{t('footer.contact')}</h2>
            <a href="mailto:whatsfate@yeah.net">whatsfate@yeah.net</a>
          </div>
        </div>
        <div className={styles.footerBottom}>
          <p>© {new Date().getFullYear()} WhatsFate.net</p>
          <nav className={styles.policies} aria-label={zh ? '网站政策' : 'Policies'}>
            <Link href="/terms">{t('footer.terms')}</Link>
            <Link href="/privacy">{t('footer.privacy')}</Link>
            <Link href="/refund">{t('footer.refund')}</Link>
          </nav>
        </div>
      </div>
    </footer>
  )
}
