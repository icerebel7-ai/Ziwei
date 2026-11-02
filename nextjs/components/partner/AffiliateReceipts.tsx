'use client'
import { useEffect, useRef, useState } from 'react'
import { invokeFunction } from '@/api/client'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'

type Receipt = { id: string; mime: string; size: number; created_at: string }
export default function AffiliateReceipts({ batchId, admin, zh }: { batchId: string; admin: boolean; zh: boolean }) {
  const { user } = useAuth(); const identity = user?.id; const generation = useRef(0)
  const [items, setItems] = useState<Receipt[]>([]); const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const requestKey = useRef<{ digest: string; id: string } | null>(null); const fileInput = useRef<HTMLInputElement>(null)
  const load = async (version: number) => {
    const result = await invokeFunction<{ receipts: Receipt[] }>('affiliate-receipts', { action: 'list', batch_id: batchId })
    if (generation.current !== version) return
    if (result.error || !result.data) { setItems([]); setMessage(zh ? '无法读取私有模拟回执。' : 'Could not load private test receipts.'); return }
    setItems(result.data.receipts)
  }
  useEffect(() => {
    const version = ++generation.current; setItems([]); setFile(null); setMessage(''); setBusy(false); requestKey.current = null
    if (identity) void load(version)
    return () => { generation.current++ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, batchId])
  const upload = async () => {
    if (!file || !identity || busy) return
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024) { setMessage(zh ? '请选择不超过 5 MB 的 PDF、PNG 或 JPEG。' : 'Choose a PDF, PNG or JPEG up to 5 MB.'); return }
    const version = generation.current; setBusy(true); setMessage('')
    try {
      const content = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onerror = () => reject(new Error()); r.onload = () => resolve(String(r.result).split(',')[1]); r.readAsDataURL(file) })
      if (generation.current !== version) return
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))).map(n => n.toString(16).padStart(2, '0')).join('')
      if (generation.current !== version) return
      const storageKey = `affiliate-receipt:${identity}:${batchId}:${digest}`
      const remembered = requestKey.current?.digest === digest ? requestKey.current.id : null
      let id: string
      try { id = sessionStorage.getItem(storageKey) || remembered || crypto.randomUUID(); sessionStorage.setItem(storageKey, id) }
      catch { id = remembered || crypto.randomUUID() }
      requestKey.current = { digest, id }
      const result = await invokeFunction('affiliate-receipts', { action: 'upload', batch_id: batchId, request_id: id, mime: file.type, content })
      if (generation.current !== version) return
      if (result.error) throw new Error()
      try { sessionStorage.removeItem(storageKey) } catch { /* storage may be unavailable */ }
      requestKey.current = null; if (fileInput.current) fileInput.current.value = ''; setFile(null); setMessage(zh ? '模拟回执已保存；批次状态未改变。' : 'Test receipt saved. Batch status is unchanged.'); await load(version)
    } catch { if (generation.current === version) setMessage(zh ? '上传失败，请检查文件后重试。' : 'Upload failed. Check the file and retry.') }
    finally { if (generation.current === version) setBusy(false) }
  }
  const download = async (item: Receipt) => {
    if (!identity || busy) return
    const version = generation.current; setBusy(true); setMessage('')
    try {
      const result = await invokeFunction<Blob>('affiliate-receipts', { action: 'download', receipt_id: item.id })
      if (generation.current !== version) return
      if (result.error || !(result.data instanceof Blob)) throw new Error()
      const url = URL.createObjectURL(result.data); const link = document.createElement('a'); link.href = url
      link.download = `simulation-receipt-${item.id}.${item.mime === 'application/pdf' ? 'pdf' : item.mime === 'image/png' ? 'png' : 'jpg'}`
      document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch { if (generation.current === version) setMessage(zh ? '下载失败或访问权限已变化。' : 'Download failed or access has changed.') }
    finally { if (generation.current === version) setBusy(false) }
  }
  return <section className="space-y-3 border-t border-white/10 pt-3"><h4 className="text-sm font-medium text-white">{zh ? '私有模拟回执' : 'Private test receipts'}</h4>
    <p className="text-sm text-gray-400">{zh ? '仅供测试；上传和下载不会确认付款或改变批次状态。' : 'For testing only; upload and download do not confirm payment or change the batch status.'}</p>
    {admin && <div className="space-y-2"><label className="block text-sm text-gray-300">{zh ? '选择模拟回执（PDF、PNG、JPEG，最多 5 MB）' : 'Choose a test receipt (PDF, PNG or JPEG, up to 5 MB)'}<input ref={fileInput} disabled={busy} className="mt-2 block w-full text-sm" type="file" accept="application/pdf,image/png,image/jpeg" onChange={event => { requestKey.current = null; setFile(event.target.files?.[0] || null) }} /></label><Button type="button" variant="secondary" disabled={!file || busy} onClick={() => void upload()}>{zh ? '上传模拟回执' : 'Upload test receipt'}</Button></div>}
    {message && <p role="status" className="text-sm text-gray-300">{message}</p>}
    {!items.length ? <p className="text-sm text-gray-400">{zh ? '暂无私有回执。' : 'No private receipts yet.'}</p> : <ul className="space-y-2">{items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-300"><span>{new Date(item.created_at).toLocaleString(zh ? 'zh-CN' : 'en-US')} · {item.mime} · {Math.ceil(item.size / 1024)} KB</span><Button type="button" variant="secondary" disabled={busy} onClick={() => void download(item)}>{zh ? '下载回执' : 'Download receipt'}</Button></li>)}</ul>}
  </section>
}
