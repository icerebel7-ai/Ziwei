import { useState, useEffect } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { toast } from 'sonner@2.0.3';
import { BookOpen, Edit, Plus, Sparkles } from 'lucide-react';
import { projectId, publicAnonKey } from '../../utils/supabase/info';

interface CardKnowledge {
  id: string;
  cardId: string;
  cardName: string;
  cardNameEn: string;
  cardType: 'main' | 'auxiliary' | 'stage';
  isReversed: boolean;
  meaningZh: string;
  meaningEn: string;
  careerZh: string;
  careerEn: string;
  relationshipZh: string;
  relationshipEn: string;
  wealthZh: string;
  wealthEn: string;
  healthZh: string;
  healthEn: string;
}

interface CardKnowledgeProps {
  accessToken: string;
}

export function CardKnowledge({ accessToken }: CardKnowledgeProps) {
  const [knowledgeList, setKnowledgeList] = useState<CardKnowledge[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedType, setSelectedType] = useState<'all' | 'main' | 'auxiliary' | 'stage'>('all');
  const [selectedCard, setSelectedCard] = useState<CardKnowledge | null>(null);

  const [formData, setFormData] = useState({
    cardId: '',
    cardName: '',
    cardNameEn: '',
    cardType: 'main' as 'main' | 'auxiliary' | 'stage',
    isReversed: false,
    meaningZh: '',
    meaningEn: '',
    careerZh: '',
    careerEn: '',
    relationshipZh: '',
    relationshipEn: '',
    wealthZh: '',
    wealthEn: '',
    healthZh: '',
    healthEn: '',
  });

  useEffect(() => {
    loadKnowledge();
  }, []);

  const loadKnowledge = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/card-knowledge`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        setKnowledgeList(data.knowledge || []);
      } else {
        toast.error('Failed to load card knowledge');
      }
    } catch (error) {
      console.error('Load knowledge error:', error);
      toast.error('Failed to load card knowledge');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!formData.cardId || !formData.cardName || !formData.meaningZh) {
      toast.error('Card ID, name, and meaning are required');
      return;
    }

    try {
      const url = selectedCard
        ? `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/card-knowledge/${selectedCard.id}`
        : `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/card-knowledge`;

      const response = await fetch(url, {
        method: selectedCard ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        toast.success(selectedCard ? 'Knowledge updated' : 'Knowledge created');
        setIsEditing(false);
        setSelectedCard(null);
        resetForm();
        loadKnowledge();
      } else {
        toast.error('Failed to save knowledge');
      }
    } catch (error) {
      console.error('Save knowledge error:', error);
      toast.error('Failed to save knowledge');
    }
  };

  const handleEdit = (knowledge: CardKnowledge) => {
    setSelectedCard(knowledge);
    setIsEditing(true);
    setFormData({
      cardId: knowledge.cardId,
      cardName: knowledge.cardName,
      cardNameEn: knowledge.cardNameEn,
      cardType: knowledge.cardType,
      isReversed: knowledge.isReversed,
      meaningZh: knowledge.meaningZh,
      meaningEn: knowledge.meaningEn,
      careerZh: knowledge.careerZh,
      careerEn: knowledge.careerEn,
      relationshipZh: knowledge.relationshipZh,
      relationshipEn: knowledge.relationshipEn,
      wealthZh: knowledge.wealthZh,
      wealthEn: knowledge.wealthEn,
      healthZh: knowledge.healthZh,
      healthEn: knowledge.healthEn,
    });
  };

  const resetForm = () => {
    setFormData({
      cardId: '',
      cardName: '',
      cardNameEn: '',
      cardType: 'main',
      isReversed: false,
      meaningZh: '',
      meaningEn: '',
      careerZh: '',
      careerEn: '',
      relationshipZh: '',
      relationshipEn: '',
      wealthZh: '',
      wealthEn: '',
      healthZh: '',
      healthEn: '',
    });
  };

  const filteredKnowledge = selectedType === 'all' 
    ? knowledgeList 
    : knowledgeList.filter((k) => k.cardType === selectedType);

  if (loading) {
    return <div className="text-white">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-white text-2xl">卡牌知识库 / Card Knowledge Base</h2>
        {!isEditing && (
          <Button onClick={() => setIsEditing(true)} className="gap-2">
            <Plus className="w-4 h-4" />
            Add Knowledge
          </Button>
        )}
      </div>

      {isEditing && (
        <Card className="bg-white/10 border-white/20">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5" />
              {selectedCard ? 'Edit Card Knowledge' : 'Add Card Knowledge'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-white text-sm mb-2 block">卡牌ID</label>
                <Input
                  value={formData.cardId}
                  onChange={(e) => setFormData({ ...formData, cardId: e.target.value })}
                  placeholder="e.g., ziwei"
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
              <div>
                <label className="text-white text-sm mb-2 block">卡牌类型</label>
                <Select
                  value={formData.cardType}
                  onValueChange={(value: 'main' | 'auxiliary' | 'stage') =>
                    setFormData({ ...formData, cardType: value })
                  }
                >
                  <SelectTrigger className="bg-white/5 border-white/20 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="main">主星 Main Star</SelectItem>
                    <SelectItem value="auxiliary">辅星 Auxiliary</SelectItem>
                    <SelectItem value="stage">十二长生 Stage</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-white text-sm mb-2 block">卡牌名称 (中文)</label>
                <Input
                  value={formData.cardName}
                  onChange={(e) => setFormData({ ...formData, cardName: e.target.value })}
                  placeholder="例如：紫微星"
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
              <div>
                <label className="text-white text-sm mb-2 block">Card Name (English)</label>
                <Input
                  value={formData.cardNameEn}
                  onChange={(e) => setFormData({ ...formData, cardNameEn: e.target.value })}
                  placeholder="e.g., Emperor Star"
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.isReversed}
                onChange={(e) => setFormData({ ...formData, isReversed: e.target.checked })}
                className="w-4 h-4"
              />
              <label className="text-white text-sm">逆位 Reversed</label>
            </div>

            <div>
              <label className="text-white text-sm mb-2 block">基本含义 (中文)</label>
              <Textarea
                value={formData.meaningZh}
                onChange={(e) => setFormData({ ...formData, meaningZh: e.target.value })}
                placeholder="详细描述卡牌的基本含义..."
                rows={3}
                className="bg-white/5 border-white/20 text-white"
              />
            </div>

            <div>
              <label className="text-white text-sm mb-2 block">Basic Meaning (English)</label>
              <Textarea
                value={formData.meaningEn}
                onChange={(e) => setFormData({ ...formData, meaningEn: e.target.value })}
                placeholder="Detailed description of card meaning..."
                rows={3}
                className="bg-white/5 border-white/20 text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-white text-sm mb-2 block">事业运 (中文)</label>
                <Textarea
                  value={formData.careerZh}
                  onChange={(e) => setFormData({ ...formData, careerZh: e.target.value })}
                  rows={2}
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
              <div>
                <label className="text-white text-sm mb-2 block">Career (English)</label>
                <Textarea
                  value={formData.careerEn}
                  onChange={(e) => setFormData({ ...formData, careerEn: e.target.value })}
                  rows={2}
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-white text-sm mb-2 block">感情运 (中文)</label>
                <Textarea
                  value={formData.relationshipZh}
                  onChange={(e) => setFormData({ ...formData, relationshipZh: e.target.value })}
                  rows={2}
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
              <div>
                <label className="text-white text-sm mb-2 block">Relationship (English)</label>
                <Textarea
                  value={formData.relationshipEn}
                  onChange={(e) => setFormData({ ...formData, relationshipEn: e.target.value })}
                  rows={2}
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-white text-sm mb-2 block">财运 (中文)</label>
                <Textarea
                  value={formData.wealthZh}
                  onChange={(e) => setFormData({ ...formData, wealthZh: e.target.value })}
                  rows={2}
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
              <div>
                <label className="text-white text-sm mb-2 block">Wealth (English)</label>
                <Textarea
                  value={formData.wealthEn}
                  onChange={(e) => setFormData({ ...formData, wealthEn: e.target.value })}
                  rows={2}
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-white text-sm mb-2 block">健康运 (中文)</label>
                <Textarea
                  value={formData.healthZh}
                  onChange={(e) => setFormData({ ...formData, healthZh: e.target.value })}
                  rows={2}
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
              <div>
                <label className="text-white text-sm mb-2 block">Health (English)</label>
                <Textarea
                  value={formData.healthEn}
                  onChange={(e) => setFormData({ ...formData, healthEn: e.target.value })}
                  rows={2}
                  className="bg-white/5 border-white/20 text-white"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <Button onClick={handleSave} className="flex-1">Save</Button>
              <Button
                onClick={() => {
                  setIsEditing(false);
                  setSelectedCard(null);
                  resetForm();
                }}
                variant="outline"
                className="flex-1"
              >
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2">
        <Button
          variant={selectedType === 'all' ? 'default' : 'outline'}
          onClick={() => setSelectedType('all')}
        >
          All
        </Button>
        <Button
          variant={selectedType === 'main' ? 'default' : 'outline'}
          onClick={() => setSelectedType('main')}
        >
          主星 Main
        </Button>
        <Button
          variant={selectedType === 'auxiliary' ? 'default' : 'outline'}
          onClick={() => setSelectedType('auxiliary')}
        >
          辅星 Auxiliary
        </Button>
        <Button
          variant={selectedType === 'stage' ? 'default' : 'outline'}
          onClick={() => setSelectedType('stage')}
        >
          十二长生 Stages
        </Button>
      </div>

      <div className="grid gap-4">
        {filteredKnowledge.map((knowledge) => (
          <Card key={knowledge.id} className="bg-white/10 border-white/20">
            <CardContent className="pt-6">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <BookOpen className="w-4 h-4 text-purple-300" />
                      <span className="text-white">
                        {knowledge.cardName} / {knowledge.cardNameEn}
                      </span>
                      {knowledge.isReversed && (
                        <span className="text-xs bg-red-500/20 text-red-300 px-2 py-0.5 rounded">
                          逆位 Reversed
                        </span>
                      )}
                    </div>
                    <div className="text-purple-300 text-sm">
                      ID: {knowledge.cardId} | Type: {knowledge.cardType}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleEdit(knowledge)}
                    className="gap-2"
                  >
                    <Edit className="w-4 h-4" />
                    Edit
                  </Button>
                </div>
                <div>
                  <div className="text-white/70 text-sm line-clamp-2">
                    {knowledge.meaningZh}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {filteredKnowledge.length === 0 && !isEditing && (
          <div className="text-white/50 text-center py-12">
            No knowledge entries yet. Click "Add Knowledge" to create one.
          </div>
        )}
      </div>
    </div>
  );
}
