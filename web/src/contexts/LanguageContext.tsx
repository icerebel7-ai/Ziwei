import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import type { Language } from '@/lib/i18n'
import { supabase } from '@/lib/supabase'

interface LanguageContextType {
  language: Language
  setLanguage: (lang: Language) => Promise<void>
  t: (path: string) => string
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('zh')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const initLanguage = async () => {
      // First check localStorage
      const savedLang = localStorage.getItem('language') as Language | null
      if (savedLang && (savedLang === 'zh' || savedLang === 'en')) {
        setLanguageState(savedLang)
        setIsLoading(false)
        return
      }

      // Then check URL parameter
      const urlParams = new URLSearchParams(window.location.search)
      const urlLang = urlParams.get('lang') as Language | null
      if (urlLang && (urlLang === 'zh' || urlLang === 'en')) {
        setLanguageState(urlLang)
        localStorage.setItem('language', urlLang)
        setIsLoading(false)
        return
      }

      // Then check browser language
      const browserLang = navigator.language.toLowerCase()
      if (browserLang.startsWith('en')) {
        setLanguageState('en')
        localStorage.setItem('language', 'en')
      }

      // Finally try to get from user profile
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('language')
            .eq('id', user.id)
            .single()
          
          if (profile?.language) {
            setLanguageState(profile.language)
            localStorage.setItem('language', profile.language)
          }
        }
      } catch (error) {
        console.error('Error fetching language preference:', error)
      }

      setIsLoading(false)
    }

    initLanguage()
  }, [])

  const setLanguage = async (lang: Language) => {
    setLanguageState(lang)
    localStorage.setItem('language', lang)
    
    // Update user profile if logged in
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        await supabase
          .from('profiles')
          .update({ language: lang })
          .eq('id', user.id)
      }
    } catch (error) {
      console.error('Error updating language preference:', error)
    }

    // Update URL
    const url = new URL(window.location.href)
    url.searchParams.set('lang', lang)
    window.history.replaceState({}, '', url.toString())
  }

  // Simple translation function
  const t = (path: string): string => {
    const keys = path.split('.')
    let result: unknown = language === 'zh' ? zhTranslations : enTranslations
    
    for (const key of keys) {
      if (result && typeof result === 'object' && key in result) {
        result = (result as Record<string, unknown>)[key]
      } else {
        return path
      }
    }
    
    return typeof result === 'string' ? result : path
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent"></div>
      </div>
    )
  }

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }
  return context
}

// Inline translations for simple access
const zhTranslations = {
  brandName: '紫微斗数',
  brandSubtitle: '卡牌占卜',
  nav: {
    home: '首页',
    divination: '占卜',
    dailyFortune: '每日运势',
    profile: '个人中心',
    recharge: '充值',
    history: '占卜记录',
    admin: '管理后台',
    login: '登录',
    register: '注册',
    logout: '退出登录',
    back: '返回',
    settings: '设置',
  },
  common: {
    loading: '加载中...',
    submit: '提交',
    cancel: '取消',
    confirm: '确认',
    success: '成功',
    error: '错误',
  },
}

const enTranslations = {
  brandName: 'Ziwei',
  brandSubtitle: 'Card Divination',
  nav: {
    home: 'Home',
    divination: 'Divination',
    dailyFortune: 'Daily Fortune',
    profile: 'Profile',
    recharge: 'Recharge',
    history: 'History',
    admin: 'Admin',
    login: 'Login',
    register: 'Register',
    logout: 'Logout',
    back: 'Back',
    settings: 'Settings',
  },
  common: {
    loading: 'Loading...',
    submit: 'Submit',
    cancel: 'Cancel',
    confirm: 'Confirm',
    success: 'Success',
    error: 'Error',
  },
}
