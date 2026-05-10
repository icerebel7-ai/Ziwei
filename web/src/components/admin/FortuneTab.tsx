import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/contexts/LanguageContext'
import { toast } from 'sonner'
import { Save, Sun, MessageCircle, Plus, X } from 'lucide-react'

export default function FortuneTab() {
  const { language } = useLanguage()
  const [fortuneEnabled, setFortuneEnabled] = useState('true')
  const [blessings, setBlessings] = useState<string[]>([])
  const [newBlessing, setNewBlessing] = useState('')
  const [claimedToday, setClaimedToday] = useState(0)
  const [totalClaims, setTotalClaims] = useState(0)

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    const { data: configData } = await supabase.from('ai_configs').select('*')
    if (configData) {
      configData.forEach((item) => {
        if (item.key === 'fortune_enabled') setFortuneEnabled(item.value)
        if (item.key === 'fortune_blessings') {
          try {
            const parsed = JSON.parse(item.value)
            if (Array.isArray(parsed)) setBlessings(parsed)
          } catch { /* ignore */ }
        }
      })
    }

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

  const handleSave = async () => {
    try {
      const configs = [
        { key: 'fortune_enabled', value: fortuneEnabled },
        { key: 'fortune_blessings', value: JSON.stringify(blessings) },
      ]
      for (const config of configs) {
        const { error } = await supabase
          .from('ai_configs')
          .upsert(config, { onConflict: 'key' })
        if (error) throw error
      }
      toast.success(language === 'zh' ? '保存成功' : 'Saved')
    } catch {
      toast.error(language === 'zh' ? '保存失败' : 'Failed to save')
    }
  }

  const addBlessing = () => {
    const text = newBlessing.trim()
    if (!text) return
    if (blessings.includes(text)) {
      toast.error(language === 'zh' ? '已存在相同寄语' : 'Duplicate blessing')
      return
    }
    setBlessings([...blessings, text])
    setNewBlessing('')
  }

  const removeBlessing = (index: number) => {
    setBlessings(blessings.filter((_, i) => i !== index))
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
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between">
            <label className="text-gray-300">
              {language === 'zh' ? '启用每日运势' : 'Enable Daily Fortune'}
            </label>
            <button
              onClick={() => setFortuneEnabled(fortuneEnabled === 'true' ? 'false' : 'true')}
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

      {/* Blessings Config */}
      <Card className="bg-gray-900/80 border-purple-500/20">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-purple-400" />
            {language === 'zh' ? '寄语配置' : 'Blessings Config'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-gray-400 text-sm">
            {language === 'zh'
              ? '用户抽取寄语时，将从以下列表中随机选取。不配置则使用系统默认寄语。'
              : 'Users draw a random blessing from this list. Defaults are used if empty.'}
          </p>

          {/* Add new blessing */}
          <div className="flex gap-2">
            <input
              type="text"
              className="flex-1 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
              placeholder={language === 'zh' ? '输入新寄语...' : 'Enter new blessing...'}
              value={newBlessing}
              onChange={(e) => setNewBlessing(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addBlessing()}
            />
            <Button onClick={addBlessing} size="icon" variant="outline">
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          {/* Blessings list */}
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {blessings.length === 0 ? (
              <p className="text-gray-500 text-sm text-center py-4">
                {language === 'zh' ? '暂无自定义寄语，将使用系统默认' : 'No custom blessings, using defaults'}
              </p>
            ) : (
              blessings.map((b, i) => (
                <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-white/5 border border-white/10">
                  <span className="text-gray-300 text-sm flex-1">{b}</span>
                  <button
                    onClick={() => removeBlessing(i)}
                    className="text-gray-500 hover:text-red-400 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="text-right text-gray-500 text-sm">
            {blessings.length} {language === 'zh' ? '条寄语' : 'blessings'}
          </div>

          <Button onClick={handleSave}>
            <Save className="h-4 w-4 mr-2" />
            {language === 'zh' ? '保存配置' : 'Save'}
          </Button>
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
