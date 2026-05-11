import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/contexts/LanguageContext'
import { toast } from 'sonner'
import { Sun, MessageCircle, Plus, X, Pencil, Check, ToggleLeft, ToggleRight } from 'lucide-react'

interface Blessing {
  id: string
  content_zh: string
  content_en: string
  is_active: boolean
  created_at: string
}

export default function FortuneTab() {
  const { language } = useLanguage()
  const [fortuneEnabled, setFortuneEnabled] = useState('true')
  const [blessings, setBlessings] = useState<Blessing[]>([])
  const [showAdd, setShowAdd] = useState(false)
  const [newZh, setNewZh] = useState('')
  const [newEn, setNewEn] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editZh, setEditZh] = useState('')
  const [editEn, setEditEn] = useState('')
  const [claimedToday, setClaimedToday] = useState(0)
  const [totalClaims, setTotalClaims] = useState(0)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    const { data: configData } = await supabase
      .from('ai_configs')
      .select('value')
      .eq('key', 'fortune_enabled')
      .single()
    if (configData) setFortuneEnabled(configData.value)

    const { data: blessingData } = await supabase
      .from('blessings')
      .select('*')
      .order('created_at', { ascending: true })
    if (blessingData) setBlessings(blessingData)

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const { count: todayCount } = await supabase
      .from('daily_fortunes')
      .select('*', { count: 'exact', head: true })
      .gte('claimed_at', today.toISOString())
    setClaimedToday(todayCount || 0)

    const { count: total } = await supabase
      .from('daily_fortunes')
      .select('*', { count: 'exact', head: true })
    setTotalClaims(total || 0)
  }

  const saveFortuneEnabled = async () => {
    const newValue = fortuneEnabled === 'true' ? 'false' : 'true'
    setFortuneEnabled(newValue)
    await supabase
      .from('ai_configs')
      .upsert({ key: 'fortune_enabled', value: newValue }, { onConflict: 'key' })
  }

  const addBlessing = async () => {
    const zh = newZh.trim()
    const en = newEn.trim()
    if (!zh || !en) {
      toast.error(language === 'zh' ? '请填写中英文寄语' : 'Please fill both fields')
      return
    }
    const { error } = await supabase.from('blessings').insert({ content_zh: zh, content_en: en })
    if (error) {
      toast.error(language === 'zh' ? '添加失败' : 'Failed to add')
      return
    }
    setNewZh('')
    setNewEn('')
    setShowAdd(false)
    toast.success(language === 'zh' ? '添加成功' : 'Added')
    loadData()
  }

  const startEdit = (b: Blessing) => {
    setEditingId(b.id)
    setEditZh(b.content_zh)
    setEditEn(b.content_en)
  }

  const saveEdit = async () => {
    if (!editingId) return
    const zh = editZh.trim()
    const en = editEn.trim()
    if (!zh || !en) {
      toast.error(language === 'zh' ? '请填写中英文寄语' : 'Please fill both fields')
      return
    }
    const { error } = await supabase
      .from('blessings')
      .update({ content_zh: zh, content_en: en, updated_at: new Date().toISOString() })
      .eq('id', editingId)
    if (error) {
      toast.error(language === 'zh' ? '保存失败' : 'Failed to save')
      return
    }
    setEditingId(null)
    toast.success(language === 'zh' ? '已保存' : 'Saved')
    loadData()
  }

  const toggleActive = async (b: Blessing) => {
    await supabase
      .from('blessings')
      .update({ is_active: !b.is_active, updated_at: new Date().toISOString() })
      .eq('id', b.id)
    loadData()
  }

  const deleteBlessing = async (id: string) => {
    const { error } = await supabase.from('blessings').delete().eq('id', id)
    if (error) {
      toast.error(language === 'zh' ? '删除失败' : 'Failed to delete')
      return
    }
    toast.success(language === 'zh' ? '已删除' : 'Deleted')
    loadData()
  }

  return (
    <div className="space-y-6">
      {/* Fortune Settings */}
      <Card className="bg-gray-900/80 border-purple-500/20">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <Sun className="h-5 w-5 text-yellow-400" />
            {language === 'zh' ? '运势功能设置' : 'Fortune Settings'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <label className="text-gray-300">
              {language === 'zh' ? '启用每日运势' : 'Enable Daily Fortune'}
            </label>
            <button
              onClick={saveFortuneEnabled}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                fortuneEnabled === 'true' ? 'bg-purple-600' : 'bg-gray-600'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                  fortuneEnabled === 'true' ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Blessings CRUD */}
      <Card className="bg-gray-900/80 border-purple-500/20">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-purple-400" />
            {language === 'zh' ? '寄语配置' : 'Blessings Config'}
            <span className="text-sm font-normal text-gray-400 ml-2">
              ({blessings.filter(b => b.is_active).length} {language === 'zh' ? '条启用' : 'active'})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Add button */}
          {!showAdd ? (
            <Button onClick={() => setShowAdd(true)} variant="outline" size="sm">
              <Plus className="h-4 w-4 mr-1" />
              {language === 'zh' ? '添加寄语' : 'Add Blessing'}
            </Button>
          ) : (
            <div className="p-4 rounded-lg bg-white/5 border border-purple-500/30 space-y-3">
              <input
                type="text"
                className="w-full px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder={language === 'zh' ? '中文寄语...' : 'Chinese blessing...'}
                value={newZh}
                onChange={(e) => setNewZh(e.target.value)}
              />
              <input
                type="text"
                className="w-full px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder={language === 'zh' ? '英文寄语...' : 'English blessing...'}
                value={newEn}
                onChange={(e) => setNewEn(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addBlessing()}
              />
              <div className="flex gap-2">
                <Button onClick={addBlessing} size="sm">
                  <Check className="h-4 w-4 mr-1" />
                  {language === 'zh' ? '确认添加' : 'Add'}
                </Button>
                <Button onClick={() => { setShowAdd(false); setNewZh(''); setNewEn('') }} size="sm" variant="ghost">
                  {language === 'zh' ? '取消' : 'Cancel'}
                </Button>
              </div>
            </div>
          )}

          {/* Blessings list */}
          <div className="space-y-3 max-h-[500px] overflow-y-auto">
            {blessings.length === 0 ? (
              <p className="text-gray-500 text-sm text-center py-8">
                {language === 'zh' ? '暂无寄语，请添加' : 'No blessings yet'}
              </p>
            ) : (
              blessings.map((b) => (
                <div
                  key={b.id}
                  className={`p-3 rounded-lg border transition-colors ${
                    b.is_active
                      ? 'bg-white/5 border-white/10'
                      : 'bg-white/[0.02] border-white/5 opacity-50'
                  }`}
                >
                  {editingId === b.id ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        className="w-full px-2 py-1.5 bg-white/5 border border-purple-500/40 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-purple-500"
                        value={editZh}
                        onChange={(e) => setEditZh(e.target.value)}
                        autoFocus
                      />
                      <input
                        type="text"
                        className="w-full px-2 py-1.5 bg-white/5 border border-purple-500/40 rounded text-white text-sm focus:outline-none focus:ring-1 focus:ring-purple-500"
                        value={editEn}
                        onChange={(e) => setEditEn(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                      />
                      <div className="flex gap-2">
                        <button onClick={saveEdit} className="text-emerald-400 hover:text-emerald-300 text-xs flex items-center gap-1">
                          <Check className="h-3.5 w-3.5" /> {language === 'zh' ? '保存' : 'Save'}
                        </button>
                        <button onClick={() => setEditingId(null)} className="text-gray-400 hover:text-white text-xs">
                          {language === 'zh' ? '取消' : 'Cancel'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-gray-200 text-sm">
                            <span className="text-purple-400 text-xs mr-1">中</span>
                            {b.content_zh}
                          </p>
                          <p className="text-gray-400 text-sm mt-0.5">
                            <span className="text-blue-400 text-xs mr-1">En</span>
                            {b.content_en}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => toggleActive(b)}
                            className={`transition-colors ${b.is_active ? 'text-emerald-400 hover:text-emerald-300' : 'text-gray-500 hover:text-gray-400'}`}
                            title={b.is_active ? (language === 'zh' ? '停用' : 'Disable') : (language === 'zh' ? '启用' : 'Enable')}
                          >
                            {b.is_active ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                          </button>
                          <button
                            onClick={() => startEdit(b)}
                            className="text-gray-500 hover:text-purple-400 transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => deleteBlessing(b.id)}
                            className="text-gray-500 hover:text-red-400 transition-colors"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {/* Statistics */}
      <Card className="bg-gray-900/80 border-purple-500/20">
        <CardHeader>
          <CardTitle className="text-white">
            {language === 'zh' ? '统计数据' : 'Statistics'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-white/5 border border-white/10 text-center">
              <div className="text-2xl font-bold text-purple-400">{claimedToday}</div>
              <div className="text-sm text-gray-400 mt-1">
                {language === 'zh' ? '今日抽取' : 'Drawn Today'}
              </div>
            </div>
            <div className="p-4 rounded-lg bg-white/5 border border-white/10 text-center">
              <div className="text-2xl font-bold text-purple-400">{totalClaims}</div>
              <div className="text-sm text-gray-400 mt-1">
                {language === 'zh' ? '累计抽取' : 'Total Draws'}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
