'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLanguage } from '@/contexts/LanguageContext'
import { Sparkles, Mail, Heart } from 'lucide-react'
import HomeFooter from '@/components/home/HomeFooter'

export default function Footer() {
  const { t, language } = useLanguage()
  const pathname = usePathname()

  if (pathname === '/auth/callback' || pathname === '/auth/reset-password') {
    return null
  }

  if (pathname === '/') return <HomeFooter />

  return (
    <footer className="border-t border-white/10 bg-black/30 backdrop-blur-md mt-auto">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="col-span-1 md:col-span-2">
            <Link href="/" className="flex items-center gap-2 mb-4">
              <Sparkles className="h-6 w-6 text-yellow-400" />
              <span className="text-lg font-bold text-white">
                {t('brandName')}
              </span>
              <span className="text-sm text-gray-400">{t('brandSubtitle')}</span>
            </Link>
            <p className="text-gray-400 text-sm max-w-md">
              {language === 'zh'
                ? '紫微斗数文化与现代AI技术的完美结合，为您提供个性化的性格洞察与生活灵感。'
                : 'Combining traditional Zi Wei Dou Shu cultural wisdom with modern AI technology to deliver personalized personality insights and lifestyle inspiration.'}
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h2 className="text-white font-semibold mb-4">
              {language === 'zh' ? '快速链接' : 'Quick Links'}
            </h2>
            <ul className="space-y-2">
              <li>
                <Link href="/" className="text-gray-400 hover:text-white transition-colors text-sm">
                  {t('nav.home')}
                </Link>
              </li>
              <li>
                <Link href="/divination" className="text-gray-400 hover:text-white transition-colors text-sm">
                  {t('nav.divination')}
                </Link>
              </li>
              <li>
                <Link href="/daily-fortune" className="text-gray-400 hover:text-white transition-colors text-sm">
                  {t('nav.dailyFortune')}
                </Link>
              </li>
              <li>
                <Link href="/recharge" className="text-gray-400 hover:text-white transition-colors text-sm">
                  {t('nav.recharge')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h2 className="text-white font-semibold mb-4">
              {t('footer.contact')}
            </h2>
            <ul className="space-y-2">
              <li>
                <a
                  href="mailto:whatsfate@yeah.net"
                  className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm"
                >
                  <Mail className="h-4 w-4" />
                  whatsfate@yeah.net
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-gray-500 text-sm">
            {t('footer.copyright')}
          </p>
          <div className="flex items-center gap-4 text-sm">
            <Link href="/terms" className="text-gray-400 hover:text-white transition-colors">
              {t('footer.terms')}
            </Link>
            <Link href="/privacy" className="text-gray-400 hover:text-white transition-colors">
              {t('footer.privacy')}
            </Link>
            <Link href="/refund" className="text-gray-400 hover:text-white transition-colors">
              {t('footer.refund')}
            </Link>
          </div>
          <p className="text-gray-500 text-sm flex items-center gap-1">
            {language === 'zh' ? 'Made with' : 'Made with'}
            <Heart className="h-4 w-4 text-red-500" />
            {language === 'zh' ? 'using AI' : ''}
          </p>
        </div>
      </div>
    </footer>
  )
}
