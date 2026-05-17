import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/contexts/LanguageContext'
import { toast } from 'sonner'
import { Plus, Edit2, Trash2, Save, X } from 'lucide-react'

interface KnowledgeItem {
  id: string
  title: string
  content: string
  created_at: string
}

export default function KnowledgeTab() {
  const { t } = useLanguage()
  const [items, setItems] = useState<KnowledgeItem[]>([])
  const [editing, setEditing] = useState<KnowledgeItem | null>(null)
  const [newItem, setNewItem] = useState({ title: '', content: '' })

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    const { data } = await supabase
      .from('knowledge_base')
      .select('*')
      .order('created_at', { ascending: false })
    setItems(data || [])
  }

  const handleAdd = async () => {
    if (!newItem.title || !newItem.content) {
      toast.error(t('toast.fillAllFields'))
      return
    }
    try {
      const { error } = await supabase.from('knowledge_base').insert({
        title: newItem.title,
        content: newItem.content,
      })
      if (error) throw error
      toast.success(t('toast.added'))
      setNewItem({ title: '', content: '' })
      loadData()
    } catch {
      toast.error(t('toast.addFailed'))
    }
  }

  const handleUpdate = async () => {
    if (!editing) return
    try {
      const { error } = await supabase
        .from('knowledge_base')
        .update({ title: editing.title, content: editing.content })
        .eq('id', editing.id)
      if (error) throw error
      toast.success(t('toast.updated'))
      setEditing(null)
      loadData()
    } catch {
      toast.error(t('toast.updateFailed'))
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this item?')) return
    try {
      const { error } = await supabase.from('knowledge_base').delete().eq('id', id)
      if (error) throw error
      toast.success(t('toast.deleted'))
      loadData()
    } catch {
      toast.error(t('toast.deleteFailed'))
    }
  }

  return (
    <Card className="bg-gray-900/80 border-purple-500/20">
      <CardHeader>
        <CardTitle className="text-white">{t('admin.knowledgeBase')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3 mb-6 p-4 rounded-lg bg-white/5">
          <Input
            placeholder={t('admin.titlePlaceholder')}
            value={newItem.title}
            onChange={(e) => setNewItem({ ...newItem, title: e.target.value })}
          />
          <textarea
            placeholder={t('admin.contentPlaceholder')}
            className="w-full h-24 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
            value={newItem.content}
            onChange={(e) => setNewItem({ ...newItem, content: e.target.value })}
          />
          <Button onClick={handleAdd}>
            <Plus className="h-4 w-4 mr-2" />
            {t('admin.add')}
          </Button>
        </div>

        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="p-4 rounded-lg bg-white/5 border border-white/10">
              {editing?.id === item.id ? (
                <div className="space-y-3">
                  <Input
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  />
                  <textarea
                    className="w-full h-24 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white"
                    value={editing.content}
                    onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={handleUpdate}>
                      <Save className="h-4 w-4 mr-1" />
                      {t('admin.save')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex justify-between items-start mb-2">
                    <h4 className="text-white font-medium">{item.title}</h4>
                    <div className="flex gap-2">
                      <Button size="icon" variant="ghost" onClick={() => setEditing(item)}>
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => handleDelete(item.id)}>
                        <Trash2 className="h-4 w-4 text-red-400" />
                      </Button>
                    </div>
                  </div>
                  <p className="text-gray-400 text-sm line-clamp-2">{item.content}</p>
                </>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
