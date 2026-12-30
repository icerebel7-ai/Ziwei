import { useState } from 'react'
import { queryTable, supabase } from '@/api/client'
import type { Database } from '@/lib/supabase/types'

type Debit = Pick<Database['public']['Tables']['credit_ledger']['Row'], 'id' | 'created_at' | 'delta' | 'balance_after' | 'metadata'>
const pageSize = 10

export default function CreditUsage({ userId, zh }: { userId: string; zh: boolean }) {
  const [rows, setRows] = useState<Debit[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'more' | 'done'>('idle')

  async function load() {
    setState('loading')
    const { data } = await queryTable<Debit[]>(() => supabase.from('credit_ledger')
      .select('id,created_at,delta,balance_after,metadata')
      .eq('user_id', userId).eq('kind', 'consume')
      .order('created_at', { ascending: false }).order('id')
      .range(rows.length, rows.length + pageSize))
    if (!data) return setState('error')
    setRows([...rows, ...data.slice(0, pageSize)])
    setState(data.length > pageSize ? 'more' : 'done')
  }

  return (
    <details className="mb-6 text-sm text-gray-200" onToggle={event => {
      if (event.currentTarget.open && state === 'idle') void load()
    }}>
      <summary className="cursor-pointer py-2">{zh ? '积分消费记录' : 'Credit usage'}</summary>
      {rows.map(row => (
        <div key={row.id} className="border-t border-white/10 py-3">
          <p>{new Date(row.created_at).toLocaleString(zh ? 'zh-CN' : 'en-US')} · {row.delta} · {zh ? '余额' : 'Balance'} {row.balance_after}</p>
          {row.metadata.allocations?.length ? row.metadata.allocations.map(part => (
            <p key={part.lot_id} className="break-all text-gray-400">{zh ? '批次' : 'Lot'} {part.lot_id} · −{part.credits}</p>
          )) : <p>{zh ? '历史批次待核' : 'Pending review of historical lots'}</p>}
        </div>
      ))}
      {state === 'loading' && <p role="status">{zh ? '加载中…' : 'Loading…'}</p>}
      {state === 'done' && !rows.length && <p>{zh ? '暂无消费记录' : 'No credit usage yet'}</p>}
      {state === 'error' && <p role="alert">{zh ? '无法加载消费记录' : 'Could not load credit usage'}</p>}
      {(state === 'more' || state === 'error') && (
        <button className="min-h-11 underline" onClick={load}>
          {state === 'error' ? (zh ? '重试' : 'Retry') : (zh ? '加载更多' : 'Load more')}
        </button>
      )}
    </details>
  )
}
