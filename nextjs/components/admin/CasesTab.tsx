'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { adminApi } from '@/api'
import { useLanguage } from '@/contexts/LanguageContext'
import { toast } from 'sonner'
import { Plus, Edit2, Trash2 } from 'lucide-react'

interface ExampleCard {
  role: 'main' | 'auxiliary' | 'stage'
  id: string
  position: 'upright' | 'reversed'
}

interface ExampleItem {
  id: string
  locale: 'zh' | 'en'
  source_case_id: string
  pair_id: string
  domain: string
  time_horizon: string
  question: string
  interpretation_summary: string
  stars: string[]
  cards: ExampleCard[]
  display_order: number
  created_at: string
}

export default function CasesTab() {
  const { t, language } = useLanguage()
  const [examples, setExamples] = useState<ExampleItem[]>([])
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<ExampleItem | null>(null)
  const [localeFilter, setLocaleFilter] = useState<'zh' | 'en'>('zh')
  const [form, setForm] = useState({ question: '', interpretation_summary: '', stars: '' })

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    const { data, error } = await adminApi.getCases()
    if (error) {
      const { data: fallbackData, error: fallbackError } = await adminApi.getCasesFallback()
      if (fallbackError) {
        toast.error(t('toast.loadFailed'))
        return
      }
      setExamples((fallbackData || []).map((item: any, i: number) => ({ ...item, display_order: item.display_order ?? i })))
      return
    }
    setExamples(data || [])
  }

  const openAddDialog = () => {
    setEditingItem(null)
    setForm({ question: '', interpretation_summary: '', stars: '' })
    setIsDialogOpen(true)
  }

  const openEditDialog = (item: ExampleItem) => {
    setEditingItem(item)
    setForm({
      question: item.question,
      interpretation_summary: item.interpretation_summary,
      stars: item.stars.join(', '),
    })
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.question || !form.interpretation_summary) {
      toast.error(t('toast.fillAllFields'))
      return
    }

    const starsArray = form.stars.split(',').map((s) => s.trim()).filter(Boolean)
    if (starsArray.length !== 3) {
      toast.error(language === 'zh' ? '请填写三个卡牌 ID' : 'Enter exactly three card IDs')
      return
    }

    try {
      if (editingItem) {
        const { error } = await adminApi.updateCase(editingItem.id, {
          question: form.question,
          interpretation_summary: form.interpretation_summary,
          stars: starsArray,
          cards: starsArray.map((id, index) => ({
            role: (['main', 'auxiliary', 'stage'] as const)[index],
            id,
            position: editingItem.cards[index]?.id === id
              ? editingItem.cards[index].position
              : 'upright',
          })),
        })
        if (error) throw new Error(error.message)
        toast.success(t('toast.updated'))
      } else {
        const manualId = crypto.randomUUID()
        const maxOrder = examples.length > 0
          ? Math.max(...examples.map((e) => e.display_order ?? 0))
          : 0
        const { error } = await adminApi.createCase({
          locale: localeFilter,
          source_case_id: `MANUAL-${manualId}`,
          pair_id: `MANUAL-${manualId}`,
          domain: localeFilter === 'zh' ? '手动案例' : 'Manual case',
          time_horizon: localeFilter === 'zh' ? '未指定' : 'Not specified',
          question: form.question,
          interpretation_summary: form.interpretation_summary,
          stars: starsArray,
          cards: starsArray.map((id, index) => ({
            role: (['main', 'auxiliary', 'stage'] as const)[index],
            id,
            position: 'upright' as const,
          })),
          display_order: maxOrder + 1,
        })
        if (error) throw new Error(error.message)
        toast.success(t('toast.added'))
      }
      setIsDialogOpen(false)
      loadData()
    } catch {
      toast.error(t('toast.saveFailed'))
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm(t('admin.confirmDeleteCase'))) return
    try {
      const { error } = await adminApi.deleteCase(id)
      if (error) throw new Error(error.message)
      toast.success(t('toast.deleted'))
      loadData()
    } catch {
      toast.error(t('toast.deleteFailed'))
    }
  }

  const visibleExamples = examples.filter((item) => item.locale === localeFilter)

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <h3 className="text-lg font-semibold text-white">{t('admin.cases')}</h3>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-white/10 p-1" aria-label="案例语言">
            {(['zh', 'en'] as const).map((locale) => (
              <Button
                key={locale}
                size="sm"
                variant={localeFilter === locale ? 'secondary' : 'ghost'}
                aria-pressed={localeFilter === locale}
                onClick={() => setLocaleFilter(locale)}
              >
                {locale === 'zh' ? '中文' : 'English'}
              </Button>
            ))}
          </div>
          <Button onClick={openAddDialog}>
            <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
            {t('admin.addCase')}
          </Button>
        </div>
      </div>

      {visibleExamples.length === 0 ? (
        <div className="text-center py-12 text-gray-400">{t('admin.noCases')}</div>
      ) : (
        <div className="space-y-3">
          {visibleExamples.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center gap-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs text-gray-500 break-words">{item.source_case_id} · {item.domain} · {item.time_horizon}</span>
                  <h4 className="text-white font-medium truncate">{item.question}</h4>
                </div>
                <p className="text-gray-400 text-sm line-clamp-1">{item.interpretation_summary}</p>
                <div className="flex items-center gap-2 mt-2">
                  {item.stars.map((star) => (
                    <span
                      key={star}
                      className="px-2 py-0.5 text-xs rounded-full bg-purple-500/20 text-purple-300"
                    >
                      {star}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <Button size="icon" variant="ghost" onClick={() => openEditDialog(item)}>
                  <Edit2 className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => handleDelete(item.id)}>
                  <Trash2 className="h-4 w-4 text-red-400" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="bg-gray-900 border-purple-500/20">
          <DialogHeader>
            <DialogTitle className="text-white">
              {editingItem ? t('admin.editCase') : t('admin.addCase')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <label className="block text-gray-300 text-sm mb-1">{t('admin.question')}</label>
              <Input
                value={form.question}
                onChange={(e) => setForm({ ...form, question: e.target.value })}
                placeholder={t('admin.question')}
              />
            </div>
            <div>
              <label className="block text-gray-300 text-sm mb-1">{t('admin.interpretationSummary')}</label>
              <textarea
                className="w-full h-24 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
                value={form.interpretation_summary}
                onChange={(e) => setForm({ ...form, interpretation_summary: e.target.value })}
                placeholder={t('admin.interpretationSummary')}
              />
            </div>
            <div>
              <label className="block text-gray-300 text-sm mb-1">{t('admin.stars')}</label>
              <Input
                value={form.stars}
                onChange={(e) => setForm({ ...form, stars: e.target.value })}
                placeholder={t('admin.starsPlaceholder')}
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setIsDialogOpen(false)}>
                {t('admin.cancel')}
              </Button>
              <Button onClick={handleSave}>
                {t('admin.save')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
