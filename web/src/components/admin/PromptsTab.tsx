import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/contexts/LanguageContext'
import { toast } from 'sonner'
import { Plus, Edit2, Trash2, Save, X } from 'lucide-react'

interface PromptItem {
  id: string
  name: string
  content: string
  version: number
  is_active: boolean
}

interface AIConfig {
  temperature: string
  max_tokens: string
  top_p: string
}

export default function PromptsTab() {
  const { t } = useLanguage()
  const [prompts, setPrompts] = useState<PromptItem[]>([])
  const [editing, setEditing] = useState<PromptItem | null>(null)
  const [newPrompt, setNewPrompt] = useState({ name: '', content: '' })
  const [config, setConfig] = useState<AIConfig>({
    temperature: '0.7',
    max_tokens: '2000',
    top_p: '0.95',
  })

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    const { data: promptData } = await supabase
      .from('prompts')
      .select('*')
      .order('version', { ascending: false })
    setPrompts(promptData || [])

    const { data: configData } = await supabase.from('ai_configs').select('*')
    if (configData) {
      const newConfig: AIConfig = { temperature: '0.7', max_tokens: '2000', top_p: '0.95' }
      configData.forEach((item) => {
        if (item.key === 'temperature') newConfig.temperature = item.value
        if (item.key === 'max_tokens') newConfig.max_tokens = item.value
        if (item.key === 'top_p') newConfig.top_p = item.value
      })
      setConfig(newConfig)
    }
  }

  const handleAdd = async () => {
    if (!newPrompt.name || !newPrompt.content) {
      toast.error(t('toast.fillAllFields'))
      return
    }
    try {
      const { error } = await supabase.from('prompts').insert({
        name: newPrompt.name,
        content: newPrompt.content,
        version: 1,
        is_active: true,
      })
      if (error) throw error
      toast.success(t('toast.added'))
      setNewPrompt({ name: '', content: '' })
      loadData()
    } catch {
      toast.error(t('toast.addFailed'))
    }
  }

  const handleUpdate = async () => {
    if (!editing) return
    try {
      const { error } = await supabase
        .from('prompts')
        .update({ name: editing.name, content: editing.content, is_active: editing.is_active })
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
    if (!confirm('Delete this prompt?')) return
    try {
      const { error } = await supabase.from('prompts').delete().eq('id', id)
      if (error) throw error
      toast.success(t('toast.deleted'))
      loadData()
    } catch {
      toast.error(t('toast.deleteFailed'))
    }
  }

  const handleSaveConfig = async () => {
    try {
      for (const [key, value] of Object.entries(config)) {
        const { error } = await supabase
          .from('ai_configs')
          .upsert({ key, value }, { onConflict: 'key' })
        if (error) throw error
      }
      toast.success(t('toast.configSaved'))
    } catch {
      toast.error(t('toast.configSaveFailed'))
    }
  }

  return (
    <div className="space-y-6">
      {/* Prompts CRUD */}
      <Card className="bg-gray-900/80 border-purple-500/20">
        <CardHeader>
          <CardTitle className="text-white">{t('admin.prompts')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 mb-6 p-4 rounded-lg bg-white/5">
            <Input
              placeholder={t('admin.promptNamePlaceholder')}
              value={newPrompt.name}
              onChange={(e) => setNewPrompt({ ...newPrompt, name: e.target.value })}
            />
            <textarea
              placeholder={t('admin.promptContentPlaceholder')}
              className="w-full h-32 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
              value={newPrompt.content}
              onChange={(e) => setNewPrompt({ ...newPrompt, content: e.target.value })}
            />
            <Button onClick={handleAdd}>
              <Plus className="h-4 w-4 mr-2" />
              {t('admin.addPrompt')}
            </Button>
          </div>

          <div className="space-y-3">
            {prompts.map((prompt) => (
              <div key={prompt.id} className="p-4 rounded-lg bg-white/5 border border-white/10">
                {editing?.id === prompt.id ? (
                  <div className="space-y-3">
                    <Input
                      value={editing.name}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    />
                    <textarea
                      className="w-full h-32 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white"
                      value={editing.content}
                      onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                    />
                    <label className="flex items-center gap-2 text-gray-300">
                      <input
                        type="checkbox"
                        checked={editing.is_active}
                        onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                      />
                      {t('admin.active')}
                    </label>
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
                      <div className="flex items-center gap-2">
                        <h4 className="text-white font-medium">{prompt.name}</h4>
                        {prompt.is_active && (
                          <span className="px-2 py-0.5 text-xs rounded-full bg-green-500/20 text-green-400">
                            {t('admin.active')}
                          </span>
                        )}
                        <span className="text-xs text-gray-500">v{prompt.version}</span>
                      </div>
                      <div className="flex gap-2">
                        <Button size="icon" variant="ghost" onClick={() => setEditing(prompt)}>
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => handleDelete(prompt.id)}>
                          <Trash2 className="h-4 w-4 text-red-400" />
                        </Button>
                      </div>
                    </div>
                    <p className="text-gray-400 text-sm line-clamp-3 font-mono">{prompt.content}</p>
                  </>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Model Config */}
      <Card className="bg-gray-900/80 border-purple-500/20">
        <CardHeader>
          <CardTitle className="text-white">{t('admin.config')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <label className="block text-gray-300 mb-2">{t('admin.temperature')}</label>
            <Input
              type="number"
              step="0.1"
              min="0"
              max="2"
              value={config.temperature}
              onChange={(e) => setConfig({ ...config, temperature: e.target.value })}
            />
            <p className="text-gray-500 text-sm mt-1">{t('admin.temperatureDesc')}</p>
          </div>
          <div>
            <label className="block text-gray-300 mb-2">{t('admin.maxTokens')}</label>
            <Input
              type="number"
              min="100"
              max="8000"
              value={config.max_tokens}
              onChange={(e) => setConfig({ ...config, max_tokens: e.target.value })}
            />
            <p className="text-gray-500 text-sm mt-1">{t('admin.maxTokensDesc')}</p>
          </div>
          <div>
            <label className="block text-gray-300 mb-2">{t('admin.topP')}</label>
            <Input
              type="number"
              step="0.05"
              min="0"
              max="1"
              value={config.top_p}
              onChange={(e) => setConfig({ ...config, top_p: e.target.value })}
            />
            <p className="text-gray-500 text-sm mt-1">{t('admin.topPDesc')}</p>
          </div>
          <Button onClick={handleSaveConfig}>
            <Save className="h-4 w-4 mr-2" />
            {t('admin.saveConfig')}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
