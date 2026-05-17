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
import { Plus, Edit2, Trash2, ChevronUp, ChevronDown } from 'lucide-react'

interface ExampleItem {
  id: string
  question: string
  interpretation_summary: string
  stars: string[]
  display_order: number
  created_at: string
}

export default function CasesTab() {
  const { t } = useLanguage()
  const [examples, setExamples] = useState<ExampleItem[]>([])
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<ExampleItem | null>(null)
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

    try {
      if (editingItem) {
        const { error } = await adminApi.updateCase(editingItem.id, {
          question: form.question,
          interpretation_summary: form.interpretation_summary,
          stars: starsArray,
        })
        if (error) throw new Error(error.message)
        toast.success(t('toast.updated'))
      } else {
        const maxOrder = examples.length > 0
          ? Math.max(...examples.map((e) => e.display_order ?? 0))
          : 0
        const insertData: Record<string, unknown> = {
          question: form.question,
          interpretation_summary: form.interpretation_summary,
          stars: starsArray,
          display_order: maxOrder + 1,
        }
        const { error } = await adminApi.createCase(insertData)
        if (error) {
          const { error: retryError } = await adminApi.createCase({
            question: form.question,
            interpretation_summary: form.interpretation_summary,
            stars: starsArray,
          })
          if (retryError) throw new Error(retryError.message)
        }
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

  const handleMoveUp = async (index: number) => {
    if (index === 0) return
    const current = examples[index]
    const above = examples[index - 1]
    try {
      await adminApi.reorderCases(current.id, above.display_order, above.id, current.display_order)
      loadData()
    } catch {
      toast.error(t('toast.reorderFailed'))
    }
  }

  const handleMoveDown = async (index: number) => {
    if (index === examples.length - 1) return
    const current = examples[index]
    const below = examples[index + 1]
    try {
      await adminApi.reorderCases(current.id, below.display_order, below.id, current.display_order)
      loadData()
    } catch {
      toast.error(t('toast.reorderFailed'))
    }
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-lg font-semibold text-white">{t('admin.cases')}</h3>
        <Button onClick={openAddDialog}>
          <Plus className="h-4 w-4 mr-2" />
          {t('admin.addCase')}
        </Button>
      </div>

      {examples.length === 0 ? (
        <div className="text-center py-12 text-gray-400">{t('admin.noCases')}</div>
      ) : (
        <div className="space-y-3">
          {examples.map((item, index) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-white/5 border border-white/10 flex items-center gap-4"
            >
              <div className="flex flex-col gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  disabled={index === 0}
                  onClick={() => handleMoveUp(index)}
                >
                  <ChevronUp className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  disabled={index === examples.length - 1}
                  onClick={() => handleMoveDown(index)}
                >
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs text-gray-500">#{index + 1}</span>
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
