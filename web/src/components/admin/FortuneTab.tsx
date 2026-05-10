import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/contexts/LanguageContext'
import { toast } from 'sonner'
import { Save, Sun } from 'lucide-react'

export default function FortuneTab() {
  const { t } = useLanguage()
  const [fortuneEnabled, setFortuneEnabled] = useState('true')
  const [fortunePrompt, setFortunePrompt] = useState('')
  const [fortuneStarsCount, setFortuneStarsCount] = useState('3')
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
        if (item.key === 'fortune_prompt') setFortunePrompt(item.value)
        if (item.key === 'fortune_stars_count') setFortuneStarsCount(item.value)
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
        { key: 'fortune_prompt', value: fortunePrompt },
        { key: 'fortune_stars_count', value: fortuneStarsCount },
      ]
      for (const config of configs) {
        const { error } = await supabase
          .from('ai_configs')
          .upsert(config, { onConflict: 'key' })
        if (error) throw error
      }
      toast.success('Config saved')
    } catch {
      toast.error('Failed to save')
    }
  }

  return (
    <div className="space-y-6">
      {/* Fortune Settings */}
      <Card className="bg-gray-900/80 border-purple-500/20">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <Sun className="h-5 w-5 text-yellow-400" />
            {t('admin.fortune')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between">
            <label className="text-gray-300">{t('admin.fortuneEnabled')}</label>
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

          <div>
            <label className="block text-gray-300 mb-2">{t('admin.fortuneStarsCount')}</label>
            <Input
              type="number"
              min="1"
              max="10"
              value={fortuneStarsCount}
              onChange={(e) => setFortuneStarsCount(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-gray-300 mb-2">{t('admin.fortunePrompt')}</label>
            <textarea
              className="w-full h-40 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
              value={fortunePrompt}
              onChange={(e) => setFortunePrompt(e.target.value)}
              placeholder={t('admin.fortunePrompt')}
            />
          </div>

          <Button onClick={handleSave}>
            <Save className="h-4 w-4 mr-2" />
            {t('admin.save')}
          </Button>
        </CardContent>
      </Card>

      {/* Fortune Statistics */}
      <Card className="bg-gray-900/80 border-purple-500/20">
        <CardHeader>
          <CardTitle className="text-white">{t('admin.fortuneStats')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-white/5 border border-white/10 text-center">
              <div className="text-2xl font-bold text-purple-400">{claimedToday}</div>
              <div className="text-sm text-gray-400 mt-1">{t('admin.fortuneClaimedToday')}</div>
            </div>
            <div className="p-4 rounded-lg bg-white/5 border border-white/10 text-center">
              <div className="text-2xl font-bold text-purple-400">{totalClaims}</div>
              <div className="text-sm text-gray-400 mt-1">{t('admin.fortuneTotal')}</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
