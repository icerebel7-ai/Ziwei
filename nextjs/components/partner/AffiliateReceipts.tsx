'use client'
import { useEffect, useRef, useState } from 'react'
import { affiliateOperations } from '@/api/affiliate-operations'
import { affiliateOperationMessageKey, type AffiliateReceipt } from '@/lib/affiliate-operations'
import { useLanguage } from '@/contexts/LanguageContext'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'

export default function AffiliateReceipts({ batchId, admin, zh, onScopeLost }: { batchId: string; admin: boolean; zh: boolean; onScopeLost: () => void }) {
  const { t } = useLanguage(); const { user } = useAuth(); const identity = user?.id; const generation = useRef(0)
  const [items, setItems] = useState<AffiliateReceipt[]>([]); const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const fileInput = useRef<HTMLInputElement>(null)
  const load = async (version: number, throwOnFailure = false) => {
    const result = await affiliateOperations.listReceipts(batchId)
    if (generation.current !== version) return
    if (result.discarded) return
    if (!result.data) {
      setItems([])
      if (result.category === 'forbidden' || result.category === 'unauthenticated') onScopeLost()
      const feedback = t(affiliateOperationMessageKey(result))
      setMessage(feedback)
      if (throwOnFailure) throw new Error(feedback)
      return
    }
    setItems(result.data.receipts)
  }
  useEffect(() => {
    const version = ++generation.current; setItems([]); setFile(null); setMessage(''); setBusy(false)
    if (identity) void load(version)
    return () => { generation.current++ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, batchId])
  const upload = async () => {
    if (!file || !identity || busy) return
    const version = generation.current; setBusy(true); setMessage('')
    try {
      const result = await affiliateOperations.uploadReceipt(batchId, file, () => load(version, true))
      if (generation.current !== version || result.discarded) return
      if (result.category === 'forbidden' || result.category === 'unauthenticated') { setItems([]); setFile(null); onScopeLost() }
      if (result.category === 'applied') {
        if (fileInput.current) fileInput.current.value = ''
        setFile(null)
      }
      setMessage(t(affiliateOperationMessageKey(result)) + (result.refreshFailed ? ' ' + t('affiliateOperations.refreshFailed') : ''))
    } finally {
      if (generation.current === version) setBusy(false)
    }
  }
  const download = async (item: AffiliateReceipt) => {
    if (!identity || busy) return
    const version = generation.current; setBusy(true); setMessage('')
    try {
      const result = await affiliateOperations.downloadReceipt(item.id)
      if (generation.current !== version) return
      if (result.discarded) return
      if (result.category === 'forbidden' || result.category === 'unauthenticated') { setItems([]); setFile(null); onScopeLost() }
      if (!(result.data instanceof Blob)) { setMessage(t(affiliateOperationMessageKey(result))); return }
      const url = URL.createObjectURL(result.data); const link = document.createElement('a'); link.href = url
      link.download = `simulation-receipt-${item.id}.${item.mime === 'application/pdf' ? 'pdf' : item.mime === 'image/png' ? 'png' : 'jpg'}`
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch { if (generation.current === version) setMessage(zh ? '下载失败或访问权限已变化。' : 'Download failed or access has changed.') }
    finally { if (generation.current === version) setBusy(false) }
  }
  return <section className="space-y-3 border-t border-white/10 pt-3"><h4 className="text-sm font-medium text-white">{zh ? '私有模拟回执' : 'Private test receipts'}</h4>
    <p className="text-sm text-gray-400">{zh ? '仅供测试；上传和下载不会确认付款或改变批次状态。' : 'For testing only; upload and download do not confirm payment or change the batch status.'}</p>
    {admin && <div className="space-y-2"><label className="block text-sm text-gray-300">{zh ? '选择模拟回执（PDF、PNG、JPEG，最多 5 MB）' : 'Choose a test receipt (PDF, PNG or JPEG, up to 5 MB)'}<input ref={fileInput} disabled={busy} className="mt-2 block w-full text-sm" type="file" accept="application/pdf,image/png,image/jpeg" onChange={event => setFile(event.target.files?.[0] || null)} /></label><Button type="button" variant="secondary" disabled={!file || busy} onClick={() => void upload()}>{zh ? '上传模拟回执' : 'Upload test receipt'}</Button></div>}
    {message && <p role="status" className="text-sm text-gray-300">{message}</p>}
    {!items.length ? <p className="text-sm text-gray-400">{zh ? '暂无私有回执。' : 'No private receipts yet.'}</p> : <ul className="space-y-2">{items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-300"><span>{new Date(item.created_at).toLocaleString(zh ? 'zh-CN' : 'en-US')} · {item.mime} · {Math.ceil(item.size / 1024)} KB</span><Button type="button" variant="secondary" disabled={busy} onClick={() => void download(item)}>{zh ? '下载回执' : 'Download receipt'}</Button></li>)}</ul>}
  </section>
}
