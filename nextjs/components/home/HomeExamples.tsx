'use client'

import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useLanguage } from '@/contexts/LanguageContext'
import { Card, CardContent } from '@/components/ui/card'
import ExamplePreviewCard, { type PreviewExample } from '@/components/home/ExamplePreviewCard'

const PALACE_GRADIENTS = [
  'from-purple-900/70 to-indigo-900/70',
  'from-amber-900/70 to-yellow-900/70',
  'from-teal-900/70 to-emerald-900/70',
  'from-rose-900/70 to-pink-900/70',
  'from-blue-900/70 to-sky-900/70',
  'from-violet-900/70 to-purple-900/70',
]

export default function HomeExamples({ examples: initialExamples }: { examples?: PreviewExample[] }) {
  const { language } = useLanguage()
  // The streamed boundary can arrive after the language provider has switched from
  // the server default. Keep its first client render identical to the server HTML.
  const [renderLanguage, setRenderLanguage] = useState<'zh' | 'en'>('zh')

  useEffect(() => {
    setRenderLanguage(language)
  }, [language])

  const loading = initialExamples === undefined
  const examples = initialExamples?.filter(example => example.locale === renderLanguage) ?? []
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
  }
  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  }
  return (
    <section className="py-16 px-4" aria-busy={loading}>
      <div className="container mx-auto">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold font-display text-white tracking-wide">
            {renderLanguage === 'zh' ? '真实问题 · 真实天机' : 'Real Readings. Real Revelations.'}
          </h2>
          {examples.length > 0 && (
            <p className="text-gray-400 text-sm mt-2">
              {renderLanguage === 'zh'
                ? '命盘改变了他们的认知 · Chart Readings That Hit Home'
                : 'Chart Readings That Hit Home'}
            </p>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <Card key={i} className="min-h-64 animate-pulse motion-reduce:animate-none bg-[#0D1E3C] border border-white/10">
                <CardContent className="p-0">
                  <div className="h-12 bg-white/10 rounded-t-xl" />
                  <div className="p-6 space-y-3">
                    <div className="h-4 bg-white/10 rounded w-3/4" />
                    <div className="h-16 bg-white/10 rounded" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <motion.div
            key={renderLanguage}
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {examples.map((example, idx) => {
              const gradient = PALACE_GRADIENTS[idx % PALACE_GRADIENTS.length]
              return (
                <motion.div key={example.id} variants={itemVariants}>
                  <ExamplePreviewCard example={example} language={renderLanguage} gradient={gradient} />
                </motion.div>
              )
            })}
          </motion.div>
        )}

        {examples.length === 0 && !loading && (
          <div className="text-center py-12">
            <p className="text-gray-400">
              {renderLanguage === 'zh' ? '暂无案例展示，敬请期待' : 'No examples yet, stay tuned'}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
