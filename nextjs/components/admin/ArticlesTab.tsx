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
import { Plus, Edit2, Trash2, Eye, EyeOff, Settings, ChevronDown, ChevronUp } from 'lucide-react'

interface CategoryConfig {
  id: string
  label_zh: string
  label_en: string
  desc_zh: string
  desc_en: string
}

const DEFAULT_CATEGORIES: CategoryConfig[] = [
  { id: 'basics',     label_zh: '基础入门', label_en: 'Foundations',          desc_zh: '紫微斗数起源、命盘解读与大运流年基础知识', desc_en: 'Origins, chart basics, major cycles and annual luck' },
  { id: 'main-stars', label_zh: '主星',     label_en: 'Main Stars',           desc_zh: '十四颗主星的性格特质、五行属性与命盘影响详解', desc_en: 'Detailed profiles of all 14 main stars and their chart influence' },
  { id: 'aux-stars',  label_zh: '辅星化曜', label_en: 'Auxiliary Stars',      desc_zh: '辅星与化曜的能量特性及其对命盘的修饰作用', desc_en: 'How auxiliary stars and transformations modify the chart' },
  { id: 'palaces',    label_zh: '十二宫',   label_en: 'Twelve Palaces',       desc_zh: '十二宫位的含义、对应领域与解读要点', desc_en: 'Meanings, life domains, and interpretation of all 12 palaces' },
  { id: 'four-trans', label_zh: '四化',     label_en: 'Four Transformations', desc_zh: '化禄化权化科化忌四化飞星的机制与应用', desc_en: 'How Hua Lu, Quan, Ke, and Ji transform the chart' },
  { id: 'formations', label_zh: '格局',     label_en: 'Formations',           desc_zh: '十大格局与特殊星象组合的判断与解析', desc_en: 'Identifying and interpreting the Ten Great Formations' },
]

const EMPTY_CATEGORY_FORM: CategoryConfig = {
  id: '', label_zh: '', label_en: '', desc_zh: '', desc_en: '',
}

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
  tags_en: string[]
  is_published: boolean
  display_order: number
  created_at: string
}

const EMPTY_FORM = {
  category: '',
  slug: '',
  title_zh: '',
  title_en: '',
  summary_zh: '',
  summary_en: '',
  content_zh: '',
  content_en: '',
  tags: '',
  tags_en: '',
  is_published: true,
  display_order: 0,
}

export default function ArticlesTab() {
  const { t } = useLanguage()
  const [articles, setArticles] = useState<Article[]>([])
  const [categories, setCategories] = useState<CategoryConfig[]>(DEFAULT_CATEGORIES)
  const [filterCategory, setFilterCategory] = useState<string>('all')
  const [showCategoryPanel, setShowCategoryPanel] = useState(false)

  // article dialog
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ ...EMPTY_FORM, category: DEFAULT_CATEGORIES[0]?.id || '' })
  const [saving, setSaving] = useState(false)

  // category dialog
  const [isCatDialogOpen, setIsCatDialogOpen] = useState(false)
  const [editingCatId, setEditingCatId] = useState<string | null>(null)
  const [catForm, setCatForm] = useState<CategoryConfig>(EMPTY_CATEGORY_FORM)
  const [savingCat, setSavingCat] = useState(false)

  useEffect(() => { loadData() }, [])

  const loadData = async () => {
    const [articlesRes, configsRes] = await Promise.all([
      adminApi.getArticles(),
      adminApi.getAIConfigs(),
    ])
    setArticles(articlesRes.data || [])
    if (configsRes.data) {
      const entry = configsRes.data.find((c: any) => c.key === 'article_categories')
      if (entry) {
        try {
          const parsed = JSON.parse(entry.value)
          if (Array.isArray(parsed) && parsed.length > 0) setCategories(parsed)
        } catch {/* ignore malformed */}
      }
    }
  }

  // ---- article dialog ----

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...EMPTY_FORM, category: categories[0]?.id || '' })
    setIsDialogOpen(true)
  }

  const openEdit = (a: Article) => {
    setEditingId(a.id)
    setForm({
      category: a.category,
      slug: a.slug,
      title_zh: a.title_zh,
      title_en: a.title_en,
      summary_zh: a.summary_zh,
      summary_en: a.summary_en,
      content_zh: a.content_zh,
      content_en: a.content_en,
      tags: (a.tags || []).join(', '),
      tags_en: (a.tags_en || []).join(', '),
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
        tags_en: form.tags_en ? form.tags_en.split(',').map((t) => t.trim()).filter(Boolean) : [],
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

  // ---- category management ----

  const persistCategories = async (list: CategoryConfig[]) => {
    const { error } = await adminApi.upsertAIConfig('article_categories', JSON.stringify(list))
    if (error) throw new Error(error.message)
  }

  const openAddCategory = () => {
    setEditingCatId(null)
    setCatForm(EMPTY_CATEGORY_FORM)
    setIsCatDialogOpen(true)
  }

  const openEditCategory = (cat: CategoryConfig) => {
    setEditingCatId(cat.id)
    setCatForm({ ...cat })
    setIsCatDialogOpen(true)
  }

  const handleSaveCategory = async () => {
    const { id, label_zh, label_en } = catForm
    if (!id || !label_zh || !label_en) {
      toast.error('请填写分类 ID、中文名称和英文名称')
      return
    }
    if (!/^[a-z0-9-]+$/.test(id)) {
      toast.error('分类 ID 只能包含小写字母、数字和连字符')
      return
    }
    if (!editingCatId && categories.some((c) => c.id === id)) {
      toast.error('该分类 ID 已存在')
      return
    }
    setSavingCat(true)
    try {
      const newList = editingCatId
        ? categories.map((c) => (c.id === editingCatId ? catForm : c))
        : [...categories, catForm]
      await persistCategories(newList)
      setCategories(newList)
      setIsCatDialogOpen(false)
      toast.success(editingCatId ? t('toast.updated') : t('toast.added'))
    } catch (e: any) {
      toast.error(e.message || t('toast.saveFailed'))
    } finally {
      setSavingCat(false)
    }
  }

  const handleDeleteCategory = async (id: string) => {
    if (!confirm('确认删除该分类？已有文章的分类字段不会改变。')) return
    try {
      const newList = categories.filter((c) => c.id !== id)
      await persistCategories(newList)
      setCategories(newList)
      if (filterCategory === id) setFilterCategory('all')
      toast.success(t('toast.deleted'))
    } catch (e: any) {
      toast.error(e.message || t('toast.deleteFailed'))
    }
  }

  // ---- derived ----

  const filtered = filterCategory === 'all'
    ? articles
    : articles.filter((a) => a.category === filterCategory)

  const categoryLabel = (cat: string) =>
    categories.find((c) => c.id === cat)?.label_zh ?? cat

  return (
    <div className="space-y-4">
      {/* Category Config Panel */}
      <div className="rounded-lg border border-white/10 overflow-hidden">
        <button
          onClick={() => setShowCategoryPanel((v) => !v)}
          className="w-full flex items-center justify-between px-4 py-3 bg-white/5 hover:bg-white/10 transition-colors text-sm font-medium text-gray-300"
        >
          <span className="flex items-center gap-2">
            <Settings className="h-4 w-4" />
            分类配置
            <span className="text-xs text-gray-500 font-normal">（{categories.length} 个分类）</span>
          </span>
          {showCategoryPanel ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {showCategoryPanel && (
          <div className="p-4 space-y-2">
            {categories.map((cat) => (
              <div key={cat.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white/5">
                <code className="text-xs text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded shrink-0">{cat.id}</code>
                <div className="flex-1 min-w-0">
                  <span className="text-sm text-white mr-2">{cat.label_zh}</span>
                  <span className="text-xs text-gray-500">{cat.label_en}</span>
                  {cat.desc_zh && (
                    <p className="text-xs text-gray-500 truncate mt-0.5">{cat.desc_zh}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openEditCategory(cat)}
                    className="p-1.5 rounded hover:bg-white/10 transition-colors"
                  >
                    <Edit2 className="h-3.5 w-3.5 text-blue-400" />
                  </button>
                  <button
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="p-1.5 rounded hover:bg-white/10 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-400" />
                  </button>
                </div>
              </div>
            ))}
            <Button variant="ghost" size="sm" onClick={openAddCategory} className="w-full border border-dashed border-white/20 mt-1">
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              新增分类
            </Button>
          </div>
        )}
      </div>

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
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterCategory === cat.id
                  ? 'bg-purple-600 text-white'
                  : 'bg-white/5 text-gray-400 hover:bg-white/10'
              }`}
            >
              {cat.label_zh} ({articles.filter((a) => a.category === cat.id).length})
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

      {/* Article Dialog */}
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
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id} className="bg-gray-900">{c.label_zh}</option>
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
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-gray-400">中文标签（逗号分隔）</label>
                <Input
                  placeholder="紫微星, 主星, 帝王"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-400">英文标签（逗号分隔）</label>
                <Input
                  placeholder="Purple Star, Main Star, Emperor"
                  value={form.tags_en}
                  onChange={(e) => setForm({ ...form, tags_en: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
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

      {/* Category Dialog */}
      <Dialog open={isCatDialogOpen} onOpenChange={setIsCatDialogOpen}>
        <DialogContent className="bg-gray-900 border-purple-500/20 text-white max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingCatId ? '编辑分类' : '新增分类'}</DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-xs text-gray-400">
                分类 ID（URL 路径，只能含小写字母/数字/连字符）{editingCatId && <span className="text-yellow-500 ml-1">— 不可修改</span>}
              </label>
              <Input
                placeholder="main-stars"
                value={catForm.id}
                disabled={!!editingCatId}
                onChange={(e) => setCatForm({ ...catForm, id: e.target.value })}
                className={editingCatId ? 'opacity-50' : ''}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-gray-400">中文名称 *</label>
                <Input
                  placeholder="主星"
                  value={catForm.label_zh}
                  onChange={(e) => setCatForm({ ...catForm, label_zh: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-gray-400">英文名称 *</label>
                <Input
                  placeholder="Main Stars"
                  value={catForm.label_en}
                  onChange={(e) => setCatForm({ ...catForm, label_en: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-400">中文描述（用于 SEO 和分类页标题）</label>
              <Input
                placeholder="十四颗主星的性格特质..."
                value={catForm.desc_zh}
                onChange={(e) => setCatForm({ ...catForm, desc_zh: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-400">英文描述</label>
              <Input
                placeholder="Detailed profiles of all 14 main stars..."
                value={catForm.desc_en}
                onChange={(e) => setCatForm({ ...catForm, desc_en: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <Button variant="ghost" onClick={() => setIsCatDialogOpen(false)}>取消</Button>
            <Button onClick={handleSaveCategory} disabled={savingCat}>
              {savingCat ? '保存中...' : '保存'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
