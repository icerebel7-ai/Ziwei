import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'
import {
  BookOpen,
  FileText,
  Settings,
  Plus,
  Edit2,
  Trash2,
  Save,
  X,
  Loader2,
  Key,
  LogIn,
} from 'lucide-react'

interface KnowledgeItem {
  id: string
  title: string
  content: string
  created_at: string
}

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

export default function AdminPage() {
  const navigate = useNavigate()

  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const [knowledgeItems, setKnowledgeItems] = useState<KnowledgeItem[]>([])
  const [prompts, setPrompts] = useState<PromptItem[]>([])
  const [config, setConfig] = useState<AIConfig>({
    temperature: '0.7',
    max_tokens: '2000',
    top_p: '0.95',
  })

  const [editingKnowledge, setEditingKnowledge] = useState<KnowledgeItem | null>(null)
  const [editingPrompt, setEditingPrompt] = useState<PromptItem | null>(null)
  const [newKnowledge, setNewKnowledge] = useState({ title: '', content: '' })
  const [newPrompt, setNewPrompt] = useState({ name: '', content: '' })

  useEffect(() => {
    // Check for stored password in session
    const storedAuth = sessionStorage.getItem('admin_auth')
    if (storedAuth === 'true') {
      setIsAuthenticated(true)
      loadData()
    }
  }, [])

  const handleLogin = async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase.functions.invoke('admin-auth', {
        body: { password },
      })

      if (error || !data?.success) {
        toast.error('Invalid password')
        return
      }

      setIsAuthenticated(true)
      sessionStorage.setItem('admin_auth', 'true')
      toast.success('Logged in')
      loadData()
    } catch (error) {
      toast.error('Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  const loadData = async () => {
    try {
      // Load knowledge base
      const { data: kbData } = await supabase
        .from('knowledge_base')
        .select('*')
        .order('created_at', { ascending: false })
      setKnowledgeItems(kbData || [])

      // Load prompts
      const { data: promptData } = await supabase
        .from('prompts')
        .select('*')
        .order('version', { ascending: false })
      setPrompts(promptData || [])

      // Load config
      const { data: configData } = await supabase
        .from('ai_configs')
        .select('*')

      if (configData) {
        const newConfig: AIConfig = { temperature: '0.7', max_tokens: '2000', top_p: '0.95' }
        configData.forEach((item) => {
          if (item.key === 'temperature') newConfig.temperature = item.value
          if (item.key === 'max_tokens') newConfig.max_tokens = item.value
          if (item.key === 'top_p') newConfig.top_p = item.value
        })
        setConfig(newConfig)
      }
    } catch (error) {
      console.error('Error loading data:', error)
    }
  }

  // Knowledge Base CRUD
  const handleAddKnowledge = async () => {
    if (!newKnowledge.title || !newKnowledge.content) {
      toast.error('Please fill all fields')
      return
    }

    try {
      const { error } = await supabase.from('knowledge_base').insert({
        title: newKnowledge.title,
        content: newKnowledge.content,
      })

      if (error) throw error

      toast.success('Added')
      setNewKnowledge({ title: '', content: '' })
      loadData()
    } catch (error) {
      toast.error('Failed to add')
    }
  }

  const handleUpdateKnowledge = async () => {
    if (!editingKnowledge) return

    try {
      const { error } = await supabase
        .from('knowledge_base')
        .update({
          title: editingKnowledge.title,
          content: editingKnowledge.content,
        })
        .eq('id', editingKnowledge.id)

      if (error) throw error

      toast.success('Updated')
      setEditingKnowledge(null)
      loadData()
    } catch (error) {
      toast.error('Failed to update')
    }
  }

  const handleDeleteKnowledge = async (id: string) => {
    if (!confirm('Delete this item?')) return

    try {
      const { error } = await supabase.from('knowledge_base').delete().eq('id', id)
      if (error) throw error

      toast.success('Deleted')
      loadData()
    } catch (error) {
      toast.error('Failed to delete')
    }
  }

  // Prompts CRUD
  const handleAddPrompt = async () => {
    if (!newPrompt.name || !newPrompt.content) {
      toast.error('Please fill all fields')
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

      toast.success('Added')
      setNewPrompt({ name: '', content: '' })
      loadData()
    } catch (error) {
      toast.error('Failed to add')
    }
  }

  const handleUpdatePrompt = async () => {
    if (!editingPrompt) return

    try {
      const { error } = await supabase
        .from('prompts')
        .update({
          name: editingPrompt.name,
          content: editingPrompt.content,
          is_active: editingPrompt.is_active,
        })
        .eq('id', editingPrompt.id)

      if (error) throw error

      toast.success('Updated')
      setEditingPrompt(null)
      loadData()
    } catch (error) {
      toast.error('Failed to update')
    }
  }

  const handleDeletePrompt = async (id: string) => {
    if (!confirm('Delete this prompt?')) return

    try {
      const { error } = await supabase.from('prompts').delete().eq('id', id)
      if (error) throw error

      toast.success('Deleted')
      loadData()
    } catch (error) {
      toast.error('Failed to delete')
    }
  }

  // Config
  const handleSaveConfig = async () => {
    try {
      for (const [key, value] of Object.entries(config)) {
        const { error } = await supabase
          .from('ai_configs')
          .upsert({ key, value }, { onConflict: 'key' })

        if (error) throw error
      }

      toast.success('Config saved')
    } catch (error) {
      toast.error('Failed to save config')
    }
  }

  // Login Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center py-12 px-4">
        <Card className="w-full max-w-md bg-gray-900/80 border-purple-500/20">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Key className="h-5 w-5" />
              Admin Login
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Input
                type="password"
                placeholder="Enter admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
              />
              <Button
                className="w-full"
                onClick={handleLogin}
                disabled={loading}
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <LogIn className="h-4 w-4 mr-2" />
                    Login
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="container mx-auto max-w-6xl">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>
          <Button variant="secondary" onClick={() => navigate('/')}>
            Back to Site
          </Button>
        </div>

        <Tabs defaultValue="knowledge" className="w-full">
          <TabsList className="mb-6">
            <TabsTrigger value="knowledge" className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              Knowledge Base
            </TabsTrigger>
            <TabsTrigger value="prompts" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Prompts
            </TabsTrigger>
            <TabsTrigger value="config" className="flex items-center gap-2">
              <Settings className="h-4 w-4" />
              Model Config
            </TabsTrigger>
          </TabsList>

          {/* Knowledge Base */}
          <TabsContent value="knowledge">
            <Card className="bg-gray-900/80 border-purple-500/20">
              <CardHeader>
                <CardTitle className="text-white">Knowledge Base</CardTitle>
              </CardHeader>
              <CardContent>
                {/* Add New */}
                <div className="space-y-3 mb-6 p-4 rounded-lg bg-white/5">
                  <Input
                    placeholder="Title"
                    value={newKnowledge.title}
                    onChange={(e) =>
                      setNewKnowledge({ ...newKnowledge, title: e.target.value })
                    }
                  />
                  <textarea
                    placeholder="Content"
                    className="w-full h-24 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
                    value={newKnowledge.content}
                    onChange={(e) =>
                      setNewKnowledge({ ...newKnowledge, content: e.target.value })
                    }
                  />
                  <Button onClick={handleAddKnowledge}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add
                  </Button>
                </div>

                {/* List */}
                <div className="space-y-3">
                  {knowledgeItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-lg bg-white/5 border border-white/10"
                    >
                      {editingKnowledge?.id === item.id ? (
                        <div className="space-y-3">
                          <Input
                            value={editingKnowledge.title}
                            onChange={(e) =>
                              setEditingKnowledge({
                                ...editingKnowledge,
                                title: e.target.value,
                              })
                            }
                          />
                          <textarea
                            className="w-full h-24 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white"
                            value={editingKnowledge.content}
                            onChange={(e) =>
                              setEditingKnowledge({
                                ...editingKnowledge,
                                content: e.target.value,
                              })
                            }
                          />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={handleUpdateKnowledge}>
                              <Save className="h-4 w-4 mr-1" />
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingKnowledge(null)}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between items-start mb-2">
                            <h4 className="text-white font-medium">
                              {item.title}
                            </h4>
                            <div className="flex gap-2">
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => setEditingKnowledge(item)}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleDeleteKnowledge(item.id)}
                              >
                                <Trash2 className="h-4 w-4 text-red-400" />
                              </Button>
                            </div>
                          </div>
                          <p className="text-gray-400 text-sm line-clamp-2">
                            {item.content}
                          </p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Prompts */}
          <TabsContent value="prompts">
            <Card className="bg-gray-900/80 border-purple-500/20">
              <CardHeader>
                <CardTitle className="text-white">Prompt Templates</CardTitle>
              </CardHeader>
              <CardContent>
                {/* Add New */}
                <div className="space-y-3 mb-6 p-4 rounded-lg bg-white/5">
                  <Input
                    placeholder="Prompt name"
                    value={newPrompt.name}
                    onChange={(e) =>
                      setNewPrompt({ ...newPrompt, name: e.target.value })
                    }
                  />
                  <textarea
                    placeholder="Prompt content..."
                    className="w-full h-32 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
                    value={newPrompt.content}
                    onChange={(e) =>
                      setNewPrompt({ ...newPrompt, content: e.target.value })
                    }
                  />
                  <Button onClick={handleAddPrompt}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Prompt
                  </Button>
                </div>

                {/* List */}
                <div className="space-y-3">
                  {prompts.map((prompt) => (
                    <div
                      key={prompt.id}
                      className="p-4 rounded-lg bg-white/5 border border-white/10"
                    >
                      {editingPrompt?.id === prompt.id ? (
                        <div className="space-y-3">
                          <Input
                            value={editingPrompt.name}
                            onChange={(e) =>
                              setEditingPrompt({
                                ...editingPrompt,
                                name: e.target.value,
                              })
                            }
                          />
                          <textarea
                            className="w-full h-32 px-3 py-2 bg-white/5 border border-white/20 rounded-lg text-white"
                            value={editingPrompt.content}
                            onChange={(e) =>
                              setEditingPrompt({
                                ...editingPrompt,
                                content: e.target.value,
                              })
                            }
                          />
                          <label className="flex items-center gap-2 text-gray-300">
                            <input
                              type="checkbox"
                              checked={editingPrompt.is_active}
                              onChange={(e) =>
                                setEditingPrompt({
                                  ...editingPrompt,
                                  is_active: e.target.checked,
                                })
                              }
                            />
                            Active
                          </label>
                          <div className="flex gap-2">
                            <Button size="sm" onClick={handleUpdatePrompt}>
                              <Save className="h-4 w-4 mr-1" />
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingPrompt(null)}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between items-start mb-2">
                            <div className="flex items-center gap-2">
                              <h4 className="text-white font-medium">
                                {prompt.name}
                              </h4>
                              {prompt.is_active && (
                                <span className="px-2 py-0.5 text-xs rounded-full bg-green-500/20 text-green-400">
                                  Active
                                </span>
                              )}
                              <span className="text-xs text-gray-500">
                                v{prompt.version}
                              </span>
                            </div>
                            <div className="flex gap-2">
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => setEditingPrompt(prompt)}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleDeletePrompt(prompt.id)}
                              >
                                <Trash2 className="h-4 w-4 text-red-400" />
                              </Button>
                            </div>
                          </div>
                          <p className="text-gray-400 text-sm line-clamp-3 font-mono">
                            {prompt.content}
                          </p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Config */}
          <TabsContent value="config">
            <Card className="bg-gray-900/80 border-purple-500/20">
              <CardHeader>
                <CardTitle className="text-white">AI Model Configuration</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <label className="block text-gray-300 mb-2">Temperature</label>
                  <Input
                    type="number"
                    step="0.1"
                    min="0"
                    max="2"
                    value={config.temperature}
                    onChange={(e) =>
                      setConfig({ ...config, temperature: e.target.value })
                    }
                  />
                  <p className="text-gray-500 text-sm mt-1">
                    Controls randomness (0-2). Higher = more creative.
                  </p>
                </div>
                <div>
                  <label className="block text-gray-300 mb-2">Max Tokens</label>
                  <Input
                    type="number"
                    min="100"
                    max="8000"
                    value={config.max_tokens}
                    onChange={(e) =>
                      setConfig({ ...config, max_tokens: e.target.value })
                    }
                  />
                  <p className="text-gray-500 text-sm mt-1">
                    Maximum response length.
                  </p>
                </div>
                <div>
                  <label className="block text-gray-300 mb-2">Top P</label>
                  <Input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={config.top_p}
                    onChange={(e) =>
                      setConfig({ ...config, top_p: e.target.value })
                    }
                  />
                  <p className="text-gray-500 text-sm mt-1">
                    Nucleus sampling threshold (0-1).
                  </p>
                </div>
                <Button onClick={handleSaveConfig}>
                  <Save className="h-4 w-4 mr-2" />
                  Save Configuration
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
