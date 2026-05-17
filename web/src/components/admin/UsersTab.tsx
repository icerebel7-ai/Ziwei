import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { supabase } from '@/lib/supabase'
import { useLanguage } from '@/contexts/LanguageContext'
import { toast } from 'sonner'
import { Search, CreditCard } from 'lucide-react'

interface UserProfile {
  id: string
  email: string
  full_name: string | null
  credits: number
  role: 'user' | 'admin'
  created_at: string
}

export default function UsersTab() {
  const { t } = useLanguage()
  const [users, setUsers] = useState<UserProfile[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null)
  const [creditAdjustment, setCreditAdjustment] = useState('')
  const pageSize = 20

  useEffect(() => {
    loadUsers()
  }, [page, searchQuery])

  const loadUsers = async () => {
    let query = supabase
      .from('profiles')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize - 1)

    if (searchQuery) {
      query = query.ilike('email', `%${searchQuery}%`)
    }

    const { data, count, error } = await query
    if (error) {
      toast.error(t('toast.loadFailed'))
      return
    }
    setUsers(data || [])
    setTotal(count || 0)
  }

  const handleAdjustCredits = async () => {
    if (!selectedUser || !creditAdjustment) return
    const adjustment = parseInt(creditAdjustment)
    if (isNaN(adjustment)) {
      toast.error(t('toast.invalidAmount'))
      return
    }

    const newCredits = Math.max(0, selectedUser.credits + adjustment)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ credits: newCredits })
        .eq('id', selectedUser.id)
      if (error) throw error
      toast.success(`${t('toast.creditsAdjusted')}: ${selectedUser.credits} → ${newCredits}`)
      setSelectedUser(null)
      setCreditAdjustment('')
      loadUsers()
    } catch {
      toast.error(t('toast.creditsAdjustFailed'))
    }
  }

  const handleToggleRole = async (user: UserProfile) => {
    const newRole = user.role === 'admin' ? 'user' : 'admin'
    if (!confirm(`Change ${user.email} role to ${newRole}?`)) return
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ role: newRole })
        .eq('id', user.id)
      if (error) throw error
      toast.success(`${t('toast.roleUpdated')}: ${newRole}`)
      loadUsers()
    } catch {
      toast.error(t('toast.roleUpdateFailed'))
    }
  }

  const totalPages = Math.ceil(total / pageSize)

  return (
    <div>
      <div className="flex items-center gap-4 mb-6">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            className="pl-10"
            placeholder={t('admin.searchUsers')}
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(0) }}
          />
        </div>
        <span className="text-sm text-gray-400">{total} users</span>
      </div>

      {users.length === 0 ? (
        <div className="text-center py-12 text-gray-400">{t('admin.noUsers')}</div>
      ) : (
        <Card className="bg-gray-900/80 border-purple-500/20">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">{t('admin.email')}</th>
                    <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">{t('admin.name')}</th>
                    <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">{t('admin.currentCredits')}</th>
                    <th className="text-left px-4 py-3 text-sm font-medium text-gray-400">{t('admin.role')}</th>
                    <th className="text-right px-4 py-3 text-sm font-medium text-gray-400"></th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                      <td className="px-4 py-3 text-sm text-white">{user.email}</td>
                      <td className="px-4 py-3 text-sm text-gray-300">{user.full_name || '-'}</td>
                      <td className="px-4 py-3 text-sm text-purple-300 font-medium">{user.credits}</td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => handleToggleRole(user)}
                          className={`px-2 py-0.5 text-xs rounded-full ${
                            user.role === 'admin'
                              ? 'bg-amber-500/20 text-amber-400'
                              : 'bg-gray-500/20 text-gray-400'
                          }`}
                        >
                          {user.role}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => { setSelectedUser(user); setCreditAdjustment('') }}
                        >
                          <CreditCard className="h-4 w-4 mr-1" />
                          {t('admin.adjustCredits')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-4 mt-4">
          <Button
            size="sm"
            variant="ghost"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            {t('common.prev')}
          </Button>
          <span className="text-sm text-gray-400">
            {page + 1} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={page >= totalPages - 1}
            onClick={() => setPage(page + 1)}
          >
            {t('common.next')}
          </Button>
        </div>
      )}

      <Dialog open={!!selectedUser} onOpenChange={() => setSelectedUser(null)}>
        <DialogContent className="bg-gray-900 border-purple-500/20">
          <DialogHeader>
            <DialogTitle className="text-white">{t('admin.adjustCredits')}</DialogTitle>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-4 pt-4">
              <div className="text-gray-300 text-sm">
                {selectedUser.email}
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg bg-white/5">
                <span className="text-gray-400">{t('admin.currentCredits')}</span>
                <span className="text-lg font-bold text-purple-400">{selectedUser.credits}</span>
              </div>
              <div>
                <label className="block text-gray-300 text-sm mb-1">{t('admin.creditAdjustment')}</label>
                <Input
                  type="number"
                  value={creditAdjustment}
                  onChange={(e) => setCreditAdjustment(e.target.value)}
                  placeholder="+100 or -50"
                />
                {creditAdjustment && !isNaN(parseInt(creditAdjustment)) && (
                  <p className="text-sm mt-1 text-gray-400">
                    Result: {Math.max(0, selectedUser.credits + parseInt(creditAdjustment))} credits
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <Button variant="ghost" onClick={() => setSelectedUser(null)}>
                  {t('admin.cancel')}
                </Button>
                <Button onClick={handleAdjustCredits}>
                  {t('admin.save')}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
