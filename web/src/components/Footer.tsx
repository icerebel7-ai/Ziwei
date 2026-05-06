import { Link } from 'react-router-dom'
import { useLanguage } from '@/contexts/LanguageContext'
import { Sparkles, Mail, Github, Heart } from 'lucide-react'

export default function Footer() {
  const { t, language } = useLanguage()

  return (
    <footer className="border-t border-white/10 bg-black/30 backdrop-blur-md mt-auto">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand */}
          <div className="col-span-1 md:col-span-2">
            <Link to="/" className="flex items-center gap-2 mb-4">
              <Sparkles className="h-6 w-6 text-yellow-400" />
              <span className="text-lg font-bold text-white">
                {t('brandName')}
              </span>
              <span className="text-sm text-gray-400">{t('brandSubtitle')}</span>
            </Link>
            <p className="text-gray-400 text-sm max-w-md">
              {language === 'zh'
                ? '紫微斗数卡牌占卜，结合千年智慧与现代AI技术，为您提供精准的命运指引。'
                : 'Ziwei Card Divination combines thousands of years of wisdom with modern AI technology to provide you with precise destiny guidance.'}
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-white font-semibold mb-4">
              {language === 'zh' ? '快速链接' : 'Quick Links'}
            </h4>
            <ul className="space-y-2">
              <li>
                <Link
                  to="/"
                  className="text-gray-400 hover:text-white transition-colors text-sm"
                >
                  {t('nav.home')}
                </Link>
              </li>
              <li>
                <Link
                  to="/divination"
                  className="text-gray-400 hover:text-white transition-colors text-sm"
                >
                  {t('nav.divination')}
                </Link>
              </li>
              <li>
                <Link
                  to="/daily-fortune"
                  className="text-gray-400 hover:text-white transition-colors text-sm"
                >
                  {t('nav.dailyFortune')}
                </Link>
              </li>
              <li>
                <Link
                  to="/recharge"
                  className="text-gray-400 hover:text-white transition-colors text-sm"
                >
                  {t('nav.recharge')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="text-white font-semibold mb-4">
              {t('footer.contact')}
            </h4>
            <ul className="space-y-2">
              <li>
                <a
                  href="mailto:support@ziwei-divination.com"
                  className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm"
                >
                  <Mail className="h-4 w-4" />
                  support@ziwei-divination.com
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
            <a href="#" className="text-gray-400 hover:text-white transition-colors">
              {t('footer.terms')}
            </a>
            <a href="#" className="text-gray-400 hover:text-white transition-colors">
              {t('footer.privacy')}
            </a>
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
