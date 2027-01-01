import { affiliateText } from '@/i18n'
import { useState } from 'react'
import { creditUsage, type Debit } from '@/api/payment'

const pageSize = 10

export default function CreditUsage({ userId, zh }: { userId: string; zh: boolean }) {
  const [rows, setRows] = useState<Debit[]>([])
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'more' | 'done'>('idle')

  async function load() {
    setState('loading')
    const { data } = await creditUsage(userId, rows.length, pageSize)
    if (!data) return setState('error')
    setRows([...rows, ...data.slice(0, pageSize)])
    setState(data.length > pageSize ? 'more' : 'done')
  }

  return (
    <details className="mb-6 text-sm text-gray-200" onToggle={event => {
      if (event.currentTarget.open && state === 'idle') void load()
    }}>
      <summary className="cursor-pointer py-2">{affiliateText(zh, 'creditUsage')}</summary>
      {rows.map(row => (
        <div key={row.id} className="border-t border-white/10 py-3">
          <p>{new Date(row.created_at).toLocaleString(zh ? 'zh-CN' : 'en-US')} · {row.delta} · {affiliateText(zh, 'balance')} {row.balance_after}</p>
          {row.metadata.allocations?.length ? row.metadata.allocations.map(part => (
            <p key={part.lot_id} className="break-all text-gray-400">{affiliateText(zh, 'lot')} {part.lot_id} · −{part.credits}</p>
          )) : <p>{affiliateText(zh, 'pendingReviewOfHistoricalLots')}</p>}
        </div>
      ))}
      {state === 'loading' && <p role="status">{affiliateText(zh, 'loading')}</p>}
      {state === 'done' && !rows.length && <p>{affiliateText(zh, 'noCreditUsageYet')}</p>}
      {state === 'error' && <p role="alert">{affiliateText(zh, 'couldNotLoadCreditUsage')}</p>}
      {(state === 'more' || state === 'error') && (
        <button className="min-h-11 underline" onClick={load}>
          {state === 'error' ? affiliateText(zh, 'retry') : affiliateText(zh, 'loadMore')}
        </button>
      )}
    </details>
  )
}
