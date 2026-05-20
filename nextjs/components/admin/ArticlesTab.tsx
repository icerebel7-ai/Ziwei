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
import { Plus, Edit2, Trash2, Eye, EyeOff } from 'lucide-react'

type ArticleCategory = 'basics' | 'main-stars' | 'aux-stars' | 'palaces' | 'four-trans' | 'formations'

const CATEGORIES: { id: ArticleCategory; label: string }[] = [
  { id: 'basics',      label: '基础入门' },
  { id: 'main-stars',  label: '主星' },
  { id: 'aux-stars',   label: '辅星化曜' },
  { id: 'palaces',     label: '十二宫' },
  { id: 'four-trans',  label: '四化' },
  { id: 'formations',  label: '格局' },
]

interface Article {
  id: string
  category: string
  slug: string
  title_zh: string
  title_en: string
  summary_zh: string
  summary_en: string
  content_zh: string
  content_en: string
  tags: string[]
  is_published: boolean
  display_order: number
  created_at: string
}

const EMPTY_FORM = {
  category: 'basics' as ArticleCategory,
  slug: '',
  title_zh: '',
  title_en: '',
  summary_zh: '',
  summary_en: '',
  content_zh: '',
  content_en: '',
  tags: '',
  is_published: true,
  display_order: 0,
}

export default function ArticlesTab() {
  const { t } = useLanguage()
  const [articles, setArticles] = useState<Article[]>([])
  const [filterCategory, setFilterCategory] = useState<string>('all')
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  useEffect(() => { loadData() }, [])

  const loadData = async () => {
    const { data } = await adminApi.getArticles()
    setArticles(data || [])
  }

  const openCreate = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setIsDialogOpen(true)
  }

  const openEdit = (a: Article) => {
    setEditingId(a.id)
    setForm({
      category: a.category as ArticleCategory,
      slug: a.slug,
      title_zh: a.title_zh,
      title_en: a.title_en,
      summary_zh: a.summary_zh,
      summary_en: a.summary_en,
      content_zh: a.content_zh,
      content_en: a.content_en,
      tags: (a.tags || []).join(', '),
      is_published: a.is_published,
      display_order: a.display_order,
    })
    setIsDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.title_zh || !form.title_en || !form.slug) {
      toast.error('请填写中文标题、英文标题和 Slug')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...form,
        tags: form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      }
      if (editingId) {
        const { error } = await adminApi.updateArticle(editingId, payload)
        if (error) throw new Error(error.message)
        toast.success(t('toast.updated'))
      } else {
        const { error } = await adminApi.createArticle(payload)
        if (error) throw new Error(error.message)
        toast.success(t('toast.added'))
      }
      setIsDialogOpen(false)
      loadData()
    } catch (e: any) {
      toast.error(e.message || t('toast.saveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('确认删除该文章？')) return
    const { error } = await adminApi.deleteArticle(id)
    if (error) { toast.error(t('toast.deleteFailed')); return }
    toast.success(t('toast.deleted'))
    loadData()
  }

  const handleTogglePublish = async (a: Article) => {
    const { error } = await adminApi.updateArticle(a.id, { is_published: !a.is_published })
    if (error) { toast.error(t('toast.updateFailed')); return }
    loadData()
  }

  const filtered = filterCategory === 'all'
    ? articles
    : articles.filter((a) => a.category === filterCategory)

  const categoryLabel = (cat: string) =>
    CATEGORIES.find((c) => c.id === cat)?.label ?? cat

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFilterCategory('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterCategory === 'all'
                ? 'bg-purple-600 text-white'
                : 'bg-white/5 text-gray-400 hover:bg-white/10'
            }`}
          >
            全部 ({articles.length})
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterCategory === cat.id
                  ? 'bg-purple-600 text-white'
                  : 'bg-white/5 text-gray-400 hover:bg-white/10'
              }`}
            >
              {cat.label} ({articles.filter((a) => a.category === cat.id).length})
            </button>
          ))}
        </div>
        <Button onClick={openCreate} size="sm">
          <Plus className="h-4 w-4 mr-1.5" />
          新增文章
        </Button>
      </div>

      {/* List */}
      <div className="space-y-2">
        {filtered.length === 0 && (
          <p className="text-gray-500 text-sm text-center py-10">暂无文章</p>
        )}
        {filtered.map((a) => (
          <div
            key={a.id}
            className="flex items-center gap-3 p-4 rounded-lg bg-white/5 border border-white/10"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300">
                  {categoryLabel(a.category)}
                </span>
                {(a.tags || []).map((tag) => (
                  <span key={tag} className="text-xs px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37]/80">
                    {tag}
                  </span>
                ))}
                {!a.is_published && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-gray-500/20 text-gray-400">草稿</span>
                )}
              </div>
              <p className="text-white font-medium text-sm truncate">{a.title_zh}</p>
              <p className="text-gray-500 text-xs truncate">{a.title_en} · {a.slug}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => handleTogglePublish(a)}
                className="p-1.5 rounded hover:bg-white/10 transition-colors"
                title={a.is_published ? '设为草稿' : '发布'}
              >
                {a.is_published
                  ? <Eye className="h-4 w-4 text-green-400" />
                  : <EyeOff className="h-4 w-4 text-gray-500" />}
              </button>
              <button
                onClick={() => openEdit(a)}
                className="p-1.5 rounded hover:bg-white/10 transition-colors"
              >
                <Edit2 className="h-4 w-4 text-blue-400" />
              </button>
              <button
                onClick={() => handleDelete(a.id)}
                className="p-1.5 rounded hover:bg-white/10 transition-colors"
              >
                <Trash2 className="h-4 w-4 text-red-400" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="bg-gray-900 border-purple-500/20 text-white max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? '编辑文章' : '新增文章'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Category + Slug */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-gray-400">分类</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as ArticleCategory })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id} className="bg-gray-900">{c.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-400">Slug（URL 标识）</label>
                <Input
                  placeholder="ziwei-star"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                />
              </div>
            </div>

            {/* Titles */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-gray-400">中文标题 *</label>
                <Input
                  placeholder="紫微星"
                  value={form.title_zh}
                  onChange={(e) => setForm({ ...form, title_zh: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-400">英文标题 *</label>
                <Input
                  placeholder="Purple Star (Ziwei)"
                  value={form.title_en}
                  onChange={(e) => setForm({ ...form, title_en: e.target.value })}
                />
              </div>
            </div>

            {/* Summaries */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-gray-400">中文摘要</label>
                <textarea
                  rows={2}
                  placeholder="简短描述，显示在卡片中"
                  className="w-full px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
                  value={form.summary_zh}
                  onChange={(e) => setForm({ ...form, summary_zh: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-400">英文摘要</label>
                <textarea
                  rows={2}
                  placeholder="Short description shown on cards"
                  className="w-full px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-none"
                  value={form.summary_en}
                  onChange={(e) => setForm({ ...form, summary_en: e.target.value })}
                />
              </div>
            </div>

            {/* Content */}
            <div className="space-y-1">
              <label className="text-xs text-gray-400">中文正文（支持 Markdown）</label>
              <textarea
                rows={6}
                placeholder="文章详细内容..."
                className="w-full px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-y font-mono"
                value={form.content_zh}
                onChange={(e) => setForm({ ...form, content_zh: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-400">英文正文（支持 Markdown）</label>
              <textarea
                rows={6}
                placeholder="Full article content..."
                className="w-full px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 resize-y font-mono"
                value={form.content_en}
                onChange={(e) => setForm({ ...form, content_en: e.target.value })}
              />
            </div>

            {/* Tags + order + publish */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1 col-span-2">
                <label className="text-xs text-gray-400">标签（逗号分隔）</label>
                <Input
                  placeholder="紫微星, 主星, 帝王"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-400">排序</label>
                <Input
                  type="number"
                  value={form.display_order}
                  onChange={(e) => setForm({ ...form, display_order: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is_published"
                checked={form.is_published}
                onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
                className="rounded"
              />
              <label htmlFor="is_published" className="text-sm text-gray-300 cursor-pointer">
                立即发布（取消则保存为草稿）
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <Button variant="ghost" onClick={() => setIsDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? '保存中...' : '保存'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
