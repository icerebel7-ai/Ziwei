'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { useLanguage } from '@/contexts/LanguageContext'
import { Button } from '@/components/ui/button'
import DeferredShareModal from '@/components/DeferredShareModal'
import { affiliateEnabled, getAffiliateMe } from '@/api/affiliate'
import {
  User,
  CreditCard,
  Settings,
  Globe,
  Menu,
  X,
  LogOut,
  Gift,
  BookOpen,
  ChevronDown,
  Handshake,
} from 'lucide-react'
import { useEffect, useState, useRef } from 'react'

const KNOWLEDGE_NAV = [
  { id: 'basics',     nameZh: '基础入门', nameEn: 'Foundations',    descZh: '起源、命盘解读与大运流年', descEn: 'Origins, chart basics & cycles' },
  { id: 'main-stars', nameZh: '主星',     nameEn: 'Main Stars',      descZh: '十四颗主星逐一详解',       descEn: '14 main stars explained' },
  { id: 'aux-stars',  nameZh: '辅星化曜', nameEn: 'Auxiliary Stars', descZh: '文昌文曲、左辅右弼等',     descEn: 'Wenchang, Zuofu & more' },
  { id: 'palaces',    nameZh: '十二宫',   nameEn: 'Twelve Palaces',  descZh: '命宫财帛宫等宫位详解',     descEn: 'Life, Wealth, Career & more' },
  { id: 'four-trans', nameZh: '四化',     nameEn: 'Four Trans.',     descZh: '化禄化权化科化忌飞星',     descEn: 'Lu, Quan, Ke & Ji' },
  { id: 'formations', nameZh: '格局',     nameEn: 'Formations',      descZh: '十大格局与特殊星象组合',   descEn: 'Ten Great Formations' },
]

export default function Header() {
  const { user, profile, signOut } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const router = useRouter()
  const pathname = usePathname()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [knowledgeOpen, setKnowledgeOpen] = useState(false)
  const [mobileKnowledgeOpen, setMobileKnowledgeOpen] = useState(false)
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [partnerAccess, setPartnerAccess] = useState<{ userId: string; enabled: boolean } | null>(null)
  const showPartner = affiliateEnabled && !!user && partnerAccess?.userId === user.id && partnerAccess.enabled

  useEffect(() => {
    if (!affiliateEnabled || !user) return
    let current = true
    const userId = user.id
    void getAffiliateMe().then(result => {
      if (current) setPartnerAccess({ userId, enabled: !!result.data?.partner })
    })
    return () => { current = false }
  }, [user?.id, pathname])

  const toggleLanguage = () => {
    setLanguage(language === 'zh' ? 'en' : 'zh')
  }

  if (pathname === '/auth/callback' || pathname === '/auth/reset-password') {
    return null
  }

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-black/30 backdrop-blur-md">
      <div className="container mx-auto px-4">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <Image src="/logo.png" alt="Logo" width={36} height={36} sizes="36px" loading="eager" className="h-9 w-9 rounded-full" />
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

            {/* Knowledge dropdown */}
            <div
              className="relative"
              onMouseEnter={() => {
                if (hoverTimeout.current) clearTimeout(hoverTimeout.current)
                setKnowledgeOpen(true)
              }}
              onMouseLeave={() => {
                hoverTimeout.current = setTimeout(() => setKnowledgeOpen(false), 120)
              }}
            >
              <button className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                knowledgeOpen ? 'text-[#D4AF37] bg-[#D4AF37]/8' : 'text-gray-300 hover:text-[#D4AF37] hover:bg-[#D4AF37]/5'
              }`}>
                <BookOpen className="h-4 w-4" />
                {language === 'zh' ? '紫微知识' : 'Knowledge'}
                <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${knowledgeOpen ? 'rotate-180' : ''}`} />
              </button>

              {knowledgeOpen && (
                <div className="absolute top-full right-0 mt-1 w-[420px] rounded-xl bg-[#0D1E3C]/95 backdrop-blur-md border border-[#D4AF37]/20 shadow-2xl shadow-black/50 overflow-hidden z-50">
                  <div className="p-3 border-b border-[#D4AF37]/10">
                    <p className="text-xs text-[#D4AF37]/60 text-center tracking-wider">
                      {language === 'zh' ? '紫微斗数知识库' : 'Zi Wei Dou Shu Knowledge Base'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-2">
                    {KNOWLEDGE_NAV.map((item) => (
                      <Link
                        key={item.id}
                        href={`/knowledge/${item.id}`}
                        onClick={() => setKnowledgeOpen(false)}
                        className="flex flex-col gap-0.5 px-3 py-2.5 rounded-lg hover:bg-[#D4AF37]/8 transition-colors group"
                      >
                        <span className="text-sm font-medium text-[#F5ECC8] group-hover:text-[#D4AF37] transition-colors">
                          {language === 'zh' ? item.nameZh : item.nameEn}
                        </span>
                        <span className="text-xs text-gray-500 group-hover:text-gray-400 transition-colors">
                          {language === 'zh' ? item.descZh : item.descEn}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {/* Credits Display */}
            {user && profile && (
              <Link
                href="/recharge"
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
              <Link href="/profile">
                <Button variant="ghost" size="sm" className="text-gray-300 hover:text-white gap-2">
                  <User className="h-4 w-4" />
                  {language === 'zh' ? '个人中心' : 'Profile'}
                </Button>
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link href="/auth?mode=login">
                  <Button variant="ghost" size="sm" className="text-gray-300 hover:text-white">
                    {t('nav.login')}
                  </Button>
                </Link>
                <Link href="/auth?mode=register">
                  <Button variant="accent" size="sm">
                    {t('nav.register')}
                  </Button>
                </Link>
              </div>
            )}

            {/* Admin */}
            {showPartner && <Link href="/partner"><Button variant="ghost" size="sm" className="gap-2 text-gray-300 hover:text-white"><Handshake className="h-4 w-4" aria-hidden="true" />{language === 'zh' ? '达人中心' : 'Partner Center'}</Button></Link>}
            {profile?.role === 'admin' && (
              <Link href="/admin">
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
            aria-label={mobileMenuOpen
              ? (language === 'zh' ? '关闭导航菜单' : 'Close navigation menu')
              : (language === 'zh' ? '打开导航菜单' : 'Open navigation menu')}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div id="mobile-navigation" className="md:hidden py-4 border-t border-white/10">
            <nav className="flex flex-col gap-1">
              {/* Language */}
              <button
                onClick={() => { toggleLanguage(); setMobileMenuOpen(false) }}
                className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5 w-full"
              >
                <Globe className="h-5 w-5" />
                {language === 'zh' ? 'Switch to English' : '切换为中文'}
              </button>

              {/* Knowledge */}
              <div>
                <button
                  onClick={() => setMobileKnowledgeOpen(!mobileKnowledgeOpen)}
                  className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5 w-full"
                >
                  <BookOpen className="h-5 w-5 text-[#D4AF37]" />
                  {language === 'zh' ? '紫微知识' : 'Knowledge'}
                  <ChevronDown className={`h-4 w-4 ml-auto transition-transform ${mobileKnowledgeOpen ? 'rotate-180' : ''}`} />
                </button>
                {mobileKnowledgeOpen && (
                  <div className="ml-4 flex flex-col gap-0.5 mb-1">
                    {KNOWLEDGE_NAV.map((item) => (
                      <Link
                        key={item.id}
                        href={`/knowledge/${item.id}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm text-gray-400 hover:text-[#D4AF37] hover:bg-[#D4AF37]/5 transition-colors"
                      >
                        {language === 'zh' ? item.nameZh : item.nameEn}
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {user && profile && (
                <>
                  {/* Credits */}
                  <Link
                    href="/recharge"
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
                    href="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5"
                  >
                    <User className="h-5 w-5" />
                    {language === 'zh' ? '个人中心' : 'Profile'}
                  </Link>

                  {/* Admin */}
                  {showPartner && <Link href="/partner" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-gray-300 hover:bg-white/5 hover:text-white"><Handshake className="h-5 w-5" aria-hidden="true" />{language === 'zh' ? '达人中心' : 'Partner Center'}</Link>}
                  {profile.role === 'admin' && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5"
                    >
                      <Settings className="h-5 w-5" />
                      Admin
                    </Link>
                  )}

                  <div className="my-2 border-t border-white/10" />

                  <button
                    onClick={() => { signOut(); setMobileMenuOpen(false); router.push('/') }}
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
                    href="/auth?mode=login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-300 hover:text-white hover:bg-white/5"
                  >
                    {t('nav.login')}
                  </Link>
                  <Link
                    href="/auth?mode=register"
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
      <DeferredShareModal open={shareModalOpen} onOpenChange={setShareModalOpen} />
    </header>
  )
}
