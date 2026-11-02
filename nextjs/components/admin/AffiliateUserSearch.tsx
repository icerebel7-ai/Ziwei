'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { searchAffiliateUsers } from '@/api/affiliate'
import type { AffiliateSearchUser } from '@/types/affiliate'

export default function AffiliateUserSearch({ language, onSelect }: { language: string; onSelect: (user: AffiliateSearchUser) => void }) {
  const { user } = useAuth()
  const identity = user?.id || null
  const identityRef = useRef(identity)
  identityRef.current = identity
  const sequence = useRef(0)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ userId: string; users: AffiliateSearchUser[] } | null>(null)
  const zh = language === 'zh'
  const users = result?.userId === identity ? result.users : null

  useEffect(() => {
    sequence.current++
    setQuery(''); setBusy(false); setError(''); setResult(null)
    return () => { sequence.current++ }
  }, [identity])

  const changeQuery = (value: string) => {
    sequence.current++; setQuery(value); setBusy(false); setError(''); setResult(null)
  }
  const search = async (event: FormEvent) => {
    event.preventDefault()
    const searchText = query.trim()
    if (!identity || busy || searchText.length < 3 || searchText.length > 100) return
    const currentUser = identity
    const request = ++sequence.current
    setBusy(true); setError(''); setResult(null)
    try {
      const response = await searchAffiliateUsers(searchText)
      if (sequence.current !== request || identityRef.current !== currentUser) return
      if (response.error || !response.data) throw new Error(response.error?.message || (zh ? '用户搜索暂时不可用，请重试。' : 'User search is unavailable. Retry.'))
      setResult({ userId: currentUser, users: response.data.users })
    } catch (failure) {
      if (sequence.current === request && identityRef.current === currentUser) setError(failure instanceof Error ? failure.message : (zh ? '用户搜索失败，请重试。' : 'User search failed. Retry.'))
    } finally {
      if (sequence.current === request && identityRef.current === currentUser) setBusy(false)
    }
  }
  return <div className="mb-5 rounded-lg border border-white/10 p-4">
    <form onSubmit={search} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="min-w-0 flex-1 space-y-2 text-sm text-gray-300"><span>{zh ? '查找已有网站用户' : 'Find an existing website user'}</span><Input aria-label={zh ? '用户邮箱或姓名' : 'User email or name'} value={query} onChange={event => changeQuery(event.target.value)} maxLength={100} placeholder={zh ? '邮箱或姓名，至少3个字符' : 'Email or name, at least 3 characters'} /></label>
      <Button type="submit" variant="secondary" disabled={!identity || busy || query.trim().length < 3}>{busy ? (zh ? '搜索中…' : 'Searching…') : (zh ? '查找用户' : 'Find users')}</Button>
    </form>
    <p className="mt-3 text-xs leading-relaxed text-gray-400">{zh ? '最多显示20位匹配用户。点击“选择用户”后才会填入下方用户 ID；搜索本身不会更改资格或原有输入。' : 'Up to 20 matching users. Choose a user to fill the ID below. Searching alone does not change access or the current input.'}</p>
    {busy && <p role="status" className="mt-3 text-sm text-gray-300">{zh ? '正在查找用户…' : 'Finding users…'}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
    {users && <div className="mt-3">
      <p role="status" className="mb-2 text-sm text-gray-400">{users.length ? (zh ? `找到 ${users.length} 位用户，请明确选择。` : `${users.length} users found. Choose the intended account.`) : (zh ? '没有匹配用户，可调整搜索词重试。' : 'No matching users. Try a different search.')}</p>
      <ul className="max-h-80 space-y-2 overflow-y-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400" tabIndex={users.length ? 0 : undefined}>
        {users.map(found => <li key={found.id} className="min-w-0 rounded-lg border border-white/10 p-3">
          <p className="break-all text-sm text-white">{found.full_name || found.email || found.id}</p>
          {found.full_name && found.email && <p className="mt-1 break-all text-sm text-gray-400">{found.email}</p>}
          <p className="mt-1 break-all font-mono text-xs text-gray-400">{found.id}</p>
          <Button type="button" variant="ghost" className="mt-2" onClick={() => onSelect(found)}>{zh ? '选择用户' : 'Choose user'}</Button>
        </li>)}
      </ul>
    </div>}
  </div>
}
