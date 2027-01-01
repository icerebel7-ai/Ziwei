import { useLanguage } from '@/contexts/LanguageContext'
import { useState } from 'react'
import { creditUsage, type Debit } from '@/api/payment'

const pageSize = 10

export default function CreditUsage({ userId }: { userId: string }) {
  const { language, t } = useLanguage()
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
      <summary className="cursor-pointer py-2">{t('affiliate.creditUsage')}</summary>
      {rows.map(row => (
        <div key={row.id} className="border-t border-white/10 py-3">
          <p>{new Date(row.created_at).toLocaleString(language === 'zh' ? 'zh-CN' : 'en-US')} · {row.delta} · {t('affiliate.balance')} {row.balance_after}</p>
          {row.metadata.allocations?.length ? row.metadata.allocations.map(part => (
            <p key={part.lot_id} className="break-all text-gray-400">{t('affiliate.lot')} {part.lot_id} · −{part.credits}</p>
          )) : <p>{t('affiliate.pendingReviewOfHistoricalLots')}</p>}
        </div>
      ))}
      {state === 'loading' && <p role="status">{t('affiliate.loading')}</p>}
      {state === 'done' && !rows.length && <p>{t('affiliate.noCreditUsageYet')}</p>}
      {state === 'error' && <p role="alert">{t('affiliate.couldNotLoadCreditUsage')}</p>}
      {(state === 'more' || state === 'error') && (
        <button className="min-h-11 underline" onClick={load}>
          {state === 'error' ? t('affiliate.retry') : t('affiliate.loadMore')}
        </button>
      )}
    </details>
  )
}
