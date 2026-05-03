import { useState, useEffect } from 'react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { toast } from 'sonner@2.0.3';
import { Search, Gift, TrendingUp } from 'lucide-react';
import { projectId, publicAnonKey } from '../../utils/supabase/info';

interface User {
  id: string;
  email: string;
  name: string;
  points: number;
  createdAt: string;
}

interface UserManagementProps {
  accessToken: string;
}

export function UserManagement({ accessToken }: UserManagementProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchEmail, setSearchEmail] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [adjustPoints, setAdjustPoints] = useState('');

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/users`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      } else {
        toast.error('Failed to load users');
      }
    } catch (error) {
      console.error('Load users error:', error);
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchEmail.trim()) {
      loadUsers();
      return;
    }

    const filtered = users.filter((user) =>
      user.email.toLowerCase().includes(searchEmail.toLowerCase())
    );
    setUsers(filtered);
  };

  const handleAdjustPoints = async () => {
    if (!selectedUser || !adjustPoints) {
      toast.error('Please select a user and enter points to adjust');
      return;
    }

    const pointsValue = parseInt(adjustPoints);
    if (isNaN(pointsValue)) {
      toast.error('Please enter a valid number');
      return;
    }

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-e7cf20d0/admin/users/${selectedUser.id}/points`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ points: pointsValue }),
        }
      );

      if (response.ok) {
        toast.success('Points adjusted successfully');
        setAdjustPoints('');
        setSelectedUser(null);
        loadUsers();
      } else {
        toast.error('Failed to adjust points');
      }
    } catch (error) {
      console.error('Adjust points error:', error);
      toast.error('Failed to adjust points');
    }
  };

  if (loading) {
    return <div className="text-white">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <h2 className="text-white text-2xl">用户积分管理 / User Points Management</h2>

      <Card className="bg-white/10 border-white/20">
        <CardHeader>
          <CardTitle className="text-white">搜索用户 / Search Users</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={searchEmail}
              onChange={(e) => setSearchEmail(e.target.value)}
              placeholder="Search by email..."
              className="bg-white/5 border-white/20 text-white flex-1"
            />
            <Button onClick={handleSearch} className="gap-2">
              <Search className="w-4 h-4" />
              Search
            </Button>
          </div>
        </CardContent>
      </Card>

      {selectedUser && (
        <Card className="bg-white/10 border-white/20">
          <CardHeader>
            <CardTitle className="text-white flex items-center gap-2">
              <Gift className="w-5 h-5" />
              调整积分 / Adjust Points
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="text-white text-sm mb-2">Selected User</div>
              <div className="bg-white/5 rounded-lg p-3">
                <div className="text-white">{selectedUser.email}</div>
                <div className="text-purple-300 text-sm">
                  Current Points: {selectedUser.points}
                </div>
              </div>
            </div>
            <div>
              <label className="text-white text-sm mb-2 block">
                积分调整 (正数增加，负数减少)
              </label>
              <Input
                type="number"
                value={adjustPoints}
                onChange={(e) => setAdjustPoints(e.target.value)}
                placeholder="e.g., 100 or -50"
                className="bg-white/5 border-white/20 text-white"
              />
            </div>
            <div className="flex gap-2">
              <Button onClick={handleAdjustPoints} className="flex-1 gap-2">
                <TrendingUp className="w-4 h-4" />
                Apply Adjustment
              </Button>
              <Button
                onClick={() => {
                  setSelectedUser(null);
                  setAdjustPoints('');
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

      <Card className="bg-white/10 border-white/20">
        <CardHeader>
          <CardTitle className="text-white">用户列表 / Users List</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {users.map((user) => (
              <div
                key={user.id}
                className={`border rounded-lg p-3 cursor-pointer transition-colors ${
                  selectedUser?.id === user.id
                    ? 'bg-purple-500/20 border-purple-400'
                    : 'border-white/10 hover:bg-white/5'
                }`}
                onClick={() => setSelectedUser(user)}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-white">{user.email}</div>
                    <div className="text-white/70 text-sm">
                      Joined: {new Date(user.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-yellow-300">{user.points} points</div>
                    <div className="text-white/50 text-sm">{user.name || 'No name'}</div>
                  </div>
                </div>
              </div>
            ))}
            {users.length === 0 && (
              <div className="text-white/50 text-center py-6">No users found</div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
