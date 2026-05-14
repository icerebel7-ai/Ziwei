import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import ShareModal from '@/components/ShareModal'
import {
  Sparkles,
  User,
  CreditCard,
  Settings,
  Globe,
  Menu,
  X,
  LogOut,
  Gift,
} from 'lucide-react'
import { useState } from 'react'

export default function Header() {
  const { user, profile, signOut } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)

  const toggleLanguage = () => {
    setLanguage(language === 'zh' ? 'en' : 'zh')
  }

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-black/30 backdrop-blur-md">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2">
            <div className="relative">
              <Sparkles className="h-8 w-8 text-yellow-400" />
              <span className="absolute -top-1 -right-1 text-xs">✨</span>
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-bold text-white">
                {t('brandName')}
              </span>
              <span className="text-xs text-gray-400">{t('brandSubtitle')}</span>
            </div>
          </Link>

          {/* Right Section */}
          <div className="hidden md:flex items-center gap-3">
            {/* Language Toggle */}
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleLanguage}
              className="text-gray-300 hover:text-white gap-1"
            >
              <Globe className="h-4 w-4" />
              <span className="text-sm">{language === 'zh' ? 'EN' : '中'}</span>
            </Button>

            {/* Credits Display */}
            {user && profile && (
              <Link
                to="/recharge"
                className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-yellow-400/20 to-orange-500/20 border border-yellow-400/30"
              >
                <CreditCard className="h-4 w-4 text-yellow-400" />
                <span className="text-sm font-medium text-yellow-400">
                  {profile.credits} {language === 'zh' ? '积分' : 'Credits'}
                </span>
              </Link>
            )}

            {/* Invite & Earn */}
            {user && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShareModalOpen(true)}
                className="text-gray-300 hover:text-white gap-1"
              >
                <Gift className="h-4 w-4 text-yellow-400" />
                {t('referral.inviteEarn')}
              </Button>
            )}

            {/* Profile */}
            {user ? (
              <Link to="/profile">
                <Button variant="ghost" size="sm" className="text-gray-300 hover:text-white gap-2">
                  <User className="h-4 w-4" />
                  {language === 'zh' ? '个人中心' : 'Profile'}
                </Button>
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/auth?mode=login">
                  <Button variant="ghost" size="sm" className="text-gray-300 hover:text-white">
                    {t('nav.login')}
                  </Button>
                </Link>
                <Link to="/auth?mode=register">
                  <Button variant="accent" size="sm">
                    {t('nav.register')}
                  </Button>
                </Link>
              </div>
            )}

            {/* Admin */}
            {profile?.role === 'admin' && (
              <Link to="/admin">
                <Button variant="ghost" size="sm" className="text-gray-300 hover:text-white gap-2">
                  <Settings className="h-4 w-4" />
                  Admin
                </Button>
              </Link>
            )}
          </div>

          {/* Mobile Menu Button */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden text-gray-300"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden py-4 border-t border-white/10">
            <nav className="flex flex-col gap-1">
              {/* Language */}
              <button
                onClick={() => { toggleLanguage(); setMobileMenuOpen(false) }}
                className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5 w-full"
              >
                <Globe className="h-5 w-5" />
                {language === 'zh' ? 'Switch to English' : '切换为中文'}
              </button>

              {user && profile && (
                <>
                  {/* Credits */}
                  <Link
                    to="/recharge"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-yellow-400 hover:bg-white/5"
                  >
                    <CreditCard className="h-5 w-5" />
                    {profile.credits} {language === 'zh' ? '积分' : 'Credits'}
                  </Link>

                  {/* Invite & Earn */}
                  <button
                    onClick={() => { setShareModalOpen(true); setMobileMenuOpen(false) }}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5 w-full"
                  >
                    <Gift className="h-5 w-5 text-yellow-400" />
                    {t('referral.inviteEarn')}
                  </button>

                  {/* Profile */}
                  <Link
                    to="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5"
                  >
                    <User className="h-5 w-5" />
                    {language === 'zh' ? '个人中心' : 'Profile'}
                  </Link>

                  {/* Admin */}
                  {profile.role === 'admin' && (
                    <Link
                      to="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5"
                    >
                      <Settings className="h-5 w-5" />
                      Admin
                    </Link>
                  )}

                  <div className="my-2 border-t border-white/10" />

                  <button
                    onClick={() => { signOut(); setMobileMenuOpen(false); navigate('/') }}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5 w-full"
                  >
                    <LogOut className="h-5 w-5" />
                    {t('nav.logout')}
                  </button>
                </>
              )}

              {!user && (
                <>
                  <Link
                    to="/auth?mode=login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5"
                  >
                    {t('nav.login')}
                  </Link>
                  <Link
                    to="/auth?mode=register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="mx-4 mt-2"
                  >
                    <Button variant="accent" className="w-full">
                      {t('nav.register')}
                    </Button>
                  </Link>
                </>
              )}
            </nav>
          </div>
        )}
      </div>
      <ShareModal open={shareModalOpen} onOpenChange={setShareModalOpen} />
    </header>
  )
}
