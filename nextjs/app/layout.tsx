import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { LanguageProvider } from '@/contexts/LanguageContext'
import { AuthProvider } from '@/contexts/AuthContext'
import { Toaster } from 'sonner'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import NavigationLoader from '@/components/NavigationLoader'
import AnalyticsPageView from '@/components/AnalyticsPageView'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  metadataBase: new URL('https://www.whatsfate.net'),
  title: { default: 'WhatsFate — Zi Wei Dou Shu AI Divination', template: '%s | WhatsFate' },
  description: 'Discover your destiny through AI-powered Zi Wei Dou Shu (Purple Star Astrology). Bilingual Chinese/English divination platform.',
  openGraph: {
    siteName: 'WhatsFate',
    type: 'website',
    locale: 'en_US',
    alternateLocale: 'zh_CN',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <LanguageProvider>
          <AuthProvider>
            <AnalyticsPageView />
            <div className="min-h-screen flex flex-col">
              <Header />
              <NavigationLoader />
              {/* Reserve the viewport while streamed page content is pending. */}
              <main className="flex-1 min-h-[calc(100svh-4rem)]">
                {children}
              </main>
              <Footer />
            </div>
            <Toaster
              position="bottom-center"
              closeButton
              toastOptions={{
                style: {
                  background: 'rgba(15, 15, 15, 0.95)',
                  border: '1px solid rgba(147, 51, 234, 0.3)',
                  color: '#fff',
                },
                classNames: {
                  closeButton: '!bg-transparent !border-transparent !text-white/50 hover:!text-white hover:!bg-white/10 !transition-colors !rounded-full',
                },
              }}
            />
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  )
}
