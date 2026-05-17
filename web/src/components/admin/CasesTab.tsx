import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { supabase } from '@/lib/supabase'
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
    let query = supabase.from('examples').select('*')
    const { data, error } = await query.order('display_order', { ascending: true })
    if (error) {
      // display_order column might not exist yet, fallback
      const { data: fallbackData, error: fallbackError } = await supabase
        .from('examples')
        .select('*')
        .order('created_at', { ascending: false })
      if (fallbackError) {
        toast.error(t('toast.loadFailed'))
        return
      }
      setExamples((fallbackData || []).map((item, i) => ({ ...item, display_order: item.display_order ?? i })))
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
        const { error } = await supabase
          .from('examples')
          .update({
            question: form.question,
            interpretation_summary: form.interpretation_summary,
            stars: starsArray,
          })
          .eq('id', editingItem.id)
        if (error) throw error
        toast.success(t('toast.updated'))
      } else {
        const maxOrder = examples.length > 0
          ? Math.max(...examples.map((e) => e.display_order ?? 0))
          : 0
        // Try with display_order first, fallback without it
        const insertData: Record<string, unknown> = {
          question: form.question,
          interpretation_summary: form.interpretation_summary,
          stars: starsArray,
          display_order: maxOrder + 1,
        }
        const { error } = await supabase.from('examples').insert(insertData)
        if (error) {
          // Retry without display_order if column doesn't exist
          const { error: retryError } = await supabase.from('examples').insert({
            question: form.question,
            interpretation_summary: form.interpretation_summary,
            stars: starsArray,
          })
          if (retryError) throw retryError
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
      const { error } = await supabase.from('examples').delete().eq('id', id)
      if (error) throw error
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
      await Promise.all([
        supabase.from('examples').update({ display_order: above.display_order }).eq('id', current.id),
        supabase.from('examples').update({ display_order: current.display_order }).eq('id', above.id),
      ])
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
      await Promise.all([
        supabase.from('examples').update({ display_order: below.display_order }).eq('id', current.id),
        supabase.from('examples').update({ display_order: current.display_order }).eq('id', below.id),
      ])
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
