import { useState, useEffect } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { toast } from 'sonner@2.0.3';
import { Trash2, Edit, Plus, ArrowUp, ArrowDown } from 'lucide-react';
import { projectId, publicAnonKey } from '../../utils/supabase/info';

interface Case {
  id: string;
  question: string;
  questionEn: string;
  result: string;
  resultEn: string;
  feedback: string;
}

interface CaseManagementProps {
  accessToken: string;
}

export function CaseManagement({ accessToken }: CaseManagementProps) {
  const [cases, setCases] = useState<Case[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCase, setEditingCase] = useState<Case | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const [formData, setFormData] = useState({
    question: '',
    questionEn: '',
    result: '',
    resultEn: '',
    feedback: '⭐⭐⭐⭐⭐',
  });

  useEffect(() => {
    loadCases();
  }, []);

  const loadCases = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/cases`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        setCases(data.cases || []);
      } else {
        toast.error('Failed to load cases');
      }
    } catch (error) {
      console.error('Load cases error:', error);
      toast.error('Failed to load cases');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!formData.question || !formData.result) {
      toast.error('Question and result are required');
      return;
    }

    try {
      const url = editingCase
        ? `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/cases/${editingCase.id}`
        : `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/cases`;

      const response = await fetch(url, {
        method: editingCase ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        toast.success(editingCase ? 'Case updated' : 'Case created');
        setEditingCase(null);
        setIsAdding(false);
        setFormData({
          question: '',
          questionEn: '',
          result: '',
          resultEn: '',
          feedback: '⭐⭐⭐⭐⭐',
        });
        loadCases();
      } else {
        toast.error('Failed to save case');
      }
    } catch (error) {
      console.error('Save case error:', error);
      toast.error('Failed to save case');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this case?')) {
      return;
    }

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/cases/${id}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      if (response.ok) {
        toast.success('Case deleted');
        loadCases();
      } else {
        toast.error('Failed to delete case');
      }
    } catch (error) {
      console.error('Delete case error:', error);
      toast.error('Failed to delete case');
    }
  };

  const handleEdit = (caseItem: Case) => {
    setEditingCase(caseItem);
    setIsAdding(true);
    setFormData({
      question: caseItem.question,
      questionEn: caseItem.questionEn,
      result: caseItem.result,
      resultEn: caseItem.resultEn,
      feedback: caseItem.feedback,
    });
  };

  const handleCancel = () => {
    setEditingCase(null);
    setIsAdding(false);
    setFormData({
      question: '',
      questionEn: '',
      result: '',
      resultEn: '',
      feedback: '⭐⭐⭐⭐⭐',
    });
  };

  const handleReorder = async (id: string, direction: 'up' | 'down') => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/cases/${id}/reorder`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ direction }),
        }
      );

      if (response.ok) {
        toast.success('Case order updated');
        loadCases();
      } else {
        toast.error('Failed to reorder case');
      }
    } catch (error) {
      console.error('Reorder case error:', error);
      toast.error('Failed to reorder case');
    }
  };

  if (loading) {
    return <div className="text-white">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-white text-2xl">案例展示管理 / Case Management</h2>
        {!isAdding && (
          <Button onClick={() => setIsAdding(true)} className="gap-2">
            <Plus className="w-4 h-4" />
            Add Case
          </Button>
        )}
      </div>

      {isAdding && (
        <Card className="bg-white/10 border-white/20">
          <CardHeader>
            <CardTitle className="text-white">
              {editingCase ? 'Edit Case' : 'Add New Case'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-white text-sm mb-2 block">问题 (中文)</label>
              <Input
                value={formData.question}
                onChange={(e) => setFormData({ ...formData, question: e.target.value })}
                placeholder="例如：今年是否适合跳槽？"
                className="bg-white/5 border-white/20 text-white"
              />
            </div>
            <div>
              <label className="text-white text-sm mb-2 block">Question (English)</label>
              <Input
                value={formData.questionEn}
                onChange={(e) => setFormData({ ...formData, questionEn: e.target.value })}
                placeholder="e.g., Is this year suitable for changing jobs?"
                className="bg-white/5 border-white/20 text-white"
              />
            </div>
            <div>
              <label className="text-white text-sm mb-2 block">解读结果 (中文)</label>
              <Textarea
                value={formData.result}
                onChange={(e) => setFormData({ ...formData, result: e.target.value })}
                placeholder="详细的占卜解读..."
                rows={6}
                className="bg-white/5 border-white/20 text-white"
              />
            </div>
            <div>
              <label className="text-white text-sm mb-2 block">Result (English)</label>
              <Textarea
                value={formData.resultEn}
                onChange={(e) => setFormData({ ...formData, resultEn: e.target.value })}
                placeholder="Detailed divination interpretation..."
                rows={6}
                className="bg-white/5 border-white/20 text-white"
              />
            </div>
            <div>
              <label className="text-white text-sm mb-2 block">用户评价</label>
              <Input
                value={formData.feedback}
                onChange={(e) => setFormData({ ...formData, feedback: e.target.value })}
                placeholder="⭐⭐⭐⭐⭐"
                className="bg-white/5 border-white/20 text-white"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={handleSave} className="flex-1">Save</Button>
              <Button onClick={handleCancel} variant="outline" className="flex-1">
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4">
        {cases.map((caseItem) => (
          <Card key={caseItem.id} className="bg-white/10 border-white/20">
            <CardContent className="pt-6">
              <div className="space-y-3">
                <div>
                  <div className="text-purple-300 text-sm mb-1">问题 / Question</div>
                  <div className="text-white">{caseItem.question}</div>
                  <div className="text-white/70 text-sm">{caseItem.questionEn}</div>
                </div>
                <div>
                  <div className="text-purple-300 text-sm mb-1">解读 / Result</div>
                  <div className="text-white text-sm line-clamp-3">{caseItem.result}</div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="text-yellow-300">{caseItem.feedback}</div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleEdit(caseItem)}
                      className="gap-2"
                    >
                      <Edit className="w-4 h-4" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleDelete(caseItem.id)}
                      className="gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleReorder(caseItem.id, 'up')}
                      className="gap-2"
                    >
                      <ArrowUp className="w-4 h-4" />
                      Up
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleReorder(caseItem.id, 'down')}
                      className="gap-2"
                    >
                      <ArrowDown className="w-4 h-4" />
                      Down
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {cases.length === 0 && !isAdding && (
          <div className="text-white/50 text-center py-12">
            No cases yet. Click "Add Case" to create one.
          </div>
        )}
      </div>
    </div>
  );
}