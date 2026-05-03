import { useState, useEffect } from 'react';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { toast } from 'sonner@2.0.3';
import { FileText, Save, TestTube } from 'lucide-react';
import { projectId, publicAnonKey } from '../../utils/supabase/info';

interface Prompt {
  id: string;
  name: string;
  promptZh: string;
  promptEn: string;
  isActive: boolean;
}

interface PromptManagementProps {
  accessToken: string;
}

export function PromptManagement({ accessToken }: PromptManagementProps) {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [activePrompt, setActivePrompt] = useState<Prompt | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    promptZh: '',
    promptEn: '',
  });

  useEffect(() => {
    loadPrompts();
  }, []);

  const loadPrompts = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/prompts`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        setPrompts(data.prompts || []);
        const active = data.prompts?.find((p: Prompt) => p.isActive);
        if (active) {
          setActivePrompt(active);
          setFormData({
            name: active.name,
            promptZh: active.promptZh,
            promptEn: active.promptEn,
          });
        }
      } else {
        toast.error('Failed to load prompts');
      }
    } catch (error) {
      console.error('Load prompts error:', error);
      toast.error('Failed to load prompts');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!formData.promptZh || !formData.promptEn) {
      toast.error('Both Chinese and English prompts are required');
      return;
    }

    try {
      const url = activePrompt
        ? `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/prompts/${activePrompt.id}`
        : `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/prompts`;

      const response = await fetch(url, {
        method: activePrompt ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ ...formData, isActive: true }),
      });

      if (response.ok) {
        toast.success('Prompt saved successfully');
        loadPrompts();
      } else {
        toast.error('Failed to save prompt');
      }
    } catch (error) {
      console.error('Save prompt error:', error);
      toast.error('Failed to save prompt');
    }
  };

  const handleSetActive = async (promptId: string) => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/prompts/${promptId}/activate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      if (response.ok) {
        toast.success('Prompt activated');
        loadPrompts();
      } else {
        toast.error('Failed to activate prompt');
      }
    } catch (error) {
      console.error('Activate prompt error:', error);
      toast.error('Failed to activate prompt');
    }
  };

  if (loading) {
    return <div className="text-white">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <h2 className="text-white text-2xl">占卜提示词配置 / Divination Prompt Configuration</h2>

      <Card className="bg-white/10 border-white/20">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <FileText className="w-5 h-5" />
            当前激活的提示词 / Active Prompt
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-white text-sm mb-2 block">提示词名称 / Prompt Name</label>
            <Input
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g., Default Divination Prompt v1"
              className="bg-white/5 border-white/20 text-white"
            />
          </div>

          <div>
            <label className="text-white text-sm mb-2 block">
              占卜提示词模板 (中文)
            </label>
            <div className="text-white/60 text-xs mb-2">
              可用变量：{'{{question}}'} - 用户问题, {'{{mainStar}}'} - 主星, {'{{auxiliaryStar}}'} - 辅星, {'{{stage}}'} - 十二长生, {'{{knowledge}}'} - 卡牌知识库
            </div>
            <Textarea
              value={formData.promptZh}
              onChange={(e) => setFormData({ ...formData, promptZh: e.target.value })}
              placeholder="你是一位资深的紫微斗数占卜师。用户提出的问题是：{{question}}&#10;&#10;抽取的卡牌：&#10;- 主星：{{mainStar}}&#10;- 辅星：{{auxiliaryStar}}&#10;- 十二长生：{{stage}}&#10;&#10;相关知识库：&#10;{{knowledge}}&#10;&#10;请基于卡牌和知识库，为用户提供详细的占卜解读。"
              rows={12}
              className="bg-white/5 border-white/20 text-white font-mono text-sm"
            />
          </div>

          <div>
            <label className="text-white text-sm mb-2 block">
              Divination Prompt Template (English)
            </label>
            <div className="text-white/60 text-xs mb-2">
              Available variables: {'{{question}}'} - User question, {'{{mainStar}}'} - Main star, {'{{auxiliaryStar}}'} - Auxiliary star, {'{{stage}}'} - Twelve stages, {'{{knowledge}}'} - Card knowledge
            </div>
            <Textarea
              value={formData.promptEn}
              onChange={(e) => setFormData({ ...formData, promptEn: e.target.value })}
              placeholder="You are an experienced Zi Wei Dou Shu diviner. The user's question is: {{question}}&#10;&#10;Drawn cards:&#10;- Main Star: {{mainStar}}&#10;- Auxiliary Star: {{auxiliaryStar}}&#10;- Twelve Stage: {{stage}}&#10;&#10;Related knowledge:&#10;{{knowledge}}&#10;&#10;Please provide a detailed divination interpretation based on the cards and knowledge base."
              rows={12}
              className="bg-white/5 border-white/20 text-white font-mono text-sm"
            />
          </div>

          <Button onClick={handleSave} className="w-full gap-2">
            <Save className="w-4 h-4" />
            Save Prompt
          </Button>
        </CardContent>
      </Card>

      <Card className="bg-white/10 border-white/20">
        <CardHeader>
          <CardTitle className="text-white">历史提示词版本 / Prompt History</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {prompts.map((prompt) => (
              <div
                key={prompt.id}
                className={`border rounded-lg p-4 ${
                  prompt.isActive
                    ? 'bg-purple-500/20 border-purple-400'
                    : 'border-white/10 hover:bg-white/5'
                }`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="text-white flex items-center gap-2">
                      {prompt.name || 'Unnamed Prompt'}
                      {prompt.isActive && (
                        <span className="text-xs bg-green-500/20 text-green-300 px-2 py-0.5 rounded">
                          Active
                        </span>
                      )}
                    </div>
                    <div className="text-white/50 text-sm">ID: {prompt.id}</div>
                  </div>
                  {!prompt.isActive && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleSetActive(prompt.id)}
                    >
                      Activate
                    </Button>
                  )}
                </div>
                <div className="text-white/70 text-sm line-clamp-2 font-mono">
                  {prompt.promptZh.substring(0, 150)}...
                </div>
              </div>
            ))}
            {prompts.length === 0 && (
              <div className="text-white/50 text-center py-6">
                No prompts configured yet
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
