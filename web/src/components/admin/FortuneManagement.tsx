import { useState, useEffect } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { toast } from 'sonner@2.0.3';
import { Calendar, Save } from 'lucide-react';
import { projectId, publicAnonKey } from '../../utils/supabase/info';

interface Fortune {
  date: string;
  message: string;
  messageEn: string;
}

interface FortuneManagementProps {
  accessToken: string;
}

export function FortuneManagement({ accessToken }: FortuneManagementProps) {
  const [fortunes, setFortunes] = useState<Fortune[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [formData, setFormData] = useState({
    message: '',
    messageEn: '',
  });

  useEffect(() => {
    loadFortunes();
  }, []);

  useEffect(() => {
    // Load fortune for selected date
    const fortune = fortunes.find((f) => f.date === selectedDate);
    if (fortune) {
      setFormData({
        message: fortune.message,
        messageEn: fortune.messageEn,
      });
    } else {
      setFormData({ message: '', messageEn: '' });
    }
  }, [selectedDate, fortunes]);

  const loadFortunes = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/fortunes`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        setFortunes(data.fortunes || []);
      } else {
        toast.error('Failed to load fortunes');
      }
    } catch (error) {
      console.error('Load fortunes error:', error);
      toast.error('Failed to load fortunes');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!formData.message || !formData.messageEn) {
      toast.error('Both Chinese and English messages are required');
      return;
    }

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/fortunes`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            date: selectedDate,
            ...formData,
          }),
        }
      );

      if (response.ok) {
        toast.success('Fortune saved');
        loadFortunes();
      } else {
        toast.error('Failed to save fortune');
      }
    } catch (error) {
      console.error('Save fortune error:', error);
      toast.error('Failed to save fortune');
    }
  };

  if (loading) {
    return <div className="text-white">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <h2 className="text-white text-2xl">今日运势配置 / Daily Fortune Configuration</h2>

      <Card className="bg-white/10 border-white/20">
        <CardHeader>
          <CardTitle className="text-white flex items-center gap-2">
            <Calendar className="w-5 h-5" />
            Configure Fortune for Date
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-white text-sm mb-2 block">选择日期 / Select Date</label>
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-white/5 border-white/20 text-white"
            />
          </div>

          <div>
            <label className="text-white text-sm mb-2 block">运势文案 (中文)</label>
            <Input
              value={formData.message}
              onChange={(e) => setFormData({ ...formData, message: e.target.value })}
              placeholder="例如：今日星象吉祥，适宜开展新计划"
              className="bg-white/5 border-white/20 text-white"
            />
          </div>

          <div>
            <label className="text-white text-sm mb-2 block">Fortune Message (English)</label>
            <Input
              value={formData.messageEn}
              onChange={(e) => setFormData({ ...formData, messageEn: e.target.value })}
              placeholder="e.g., Auspicious stars today, good for new plans"
              className="bg-white/5 border-white/20 text-white"
            />
          </div>

          <Button onClick={handleSave} className="w-full gap-2">
            <Save className="w-4 h-4" />
            Save Fortune
          </Button>
        </CardContent>
      </Card>

      <Card className="bg-white/10 border-white/20">
        <CardHeader>
          <CardTitle className="text-white">近期配置记录 / Recent Fortunes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {fortunes.slice(0, 10).map((fortune) => (
              <div
                key={fortune.date}
                className="border border-white/10 rounded-lg p-3 cursor-pointer hover:bg-white/5"
                onClick={() => setSelectedDate(fortune.date)}
              >
                <div className="text-purple-300 text-sm mb-1">{fortune.date}</div>
                <div className="text-white text-sm">{fortune.message}</div>
                <div className="text-white/70 text-sm">{fortune.messageEn}</div>
              </div>
            ))}
            {fortunes.length === 0 && (
              <div className="text-white/50 text-center py-6">
                No fortunes configured yet
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
