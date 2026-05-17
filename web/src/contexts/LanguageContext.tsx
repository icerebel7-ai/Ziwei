import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import type { Language, TranslationKey } from '@/i18n'
import { translations } from '@/i18n'
import { supabase } from '@/lib/supabase'

interface LanguageContextType {
  language: Language
  setLanguage: (lang: Language) => Promise<void>
  t: (path: TranslationKey) => string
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

      // Then check browser language (don't persist - let profile override on next load)
      const browserLang = navigator.language.toLowerCase()
      const detectedLang: Language = browserLang.startsWith('zh') ? 'zh' : 'en'
      setLanguageState(detectedLang)

      // Finally try to get from user profile (overrides browser detection)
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
  const t = (path: TranslationKey): string => {
    const keys = path.split('.')
    let result: unknown = translations[language]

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

