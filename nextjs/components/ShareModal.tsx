'use client'

import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/contexts/LanguageContext'
import { useReferral } from '@/hooks/useReferral'
import { Copy, Check, Download, ExternalLink, Gift, Loader2, ShieldCheck, Link2 } from 'lucide-react'
import { toast } from 'sonner'
import { createResultShare, listResultShares, revokeResultShare, shareUrl, type ResultShare, type ShareSnapshot } from '@/api/shares'
import { renderShareImages, type ShareImageKind } from '@/lib/share-image'
import ShareArtwork from '@/components/sharing/ShareArtwork'

export interface ShareableResult {
  id: string
  question: string
  cards: string[]
  interpretation: string
  created_at?: string
}
interface ShareModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  result?: ShareableResult | null
}

export default function ShareModal({ open, onOpenChange, result }: ShareModalProps) {
  const { language } = useLanguage()
  const zh = language === 'zh'
  const { inviteUrl, loading: inviteLoading, error: inviteError, fetchInviteCode } = useReferral()
  const [kind, setKind] = useState<ShareImageKind>(result ? 'compact' : 'invite')
  const [showQuestion, setShowQuestion] = useState(false)
  const [published, setPublished] = useState<ResultShare | null>(null)
  const [busy, setBusy] = useState<'load' | 'publish' | 'image' | 'revoke' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const [images, setImages] = useState<string[]>([])
  const imageUrls = useRef<string[]>([])
  const generation = useRef(0)
  const fetchInviteRef = useRef(fetchInviteCode)
  fetchInviteRef.current = fetchInviteCode

  const clearImages = () => {
    imageUrls.current.forEach(url => URL.revokeObjectURL(url))
    imageUrls.current = []
    setImages([])
  }
  useEffect(() => () => imageUrls.current.forEach(url => URL.revokeObjectURL(url)), [])

  const loadShare = async (recordId: string, ticket: number) => {
    setBusy('load')
    try {
      const shares = await listResultShares(recordId)
      if (generation.current !== ticket) return
      const active = shares.find(share => !share.revoked_at)
      setPublished(active || null)
      setShowQuestion(active?.show_question || false)
    } catch {
      if (generation.current === ticket) setError(zh ? '无法读取分享状态，请重试。' : 'Could not load sharing status. Please retry.')
    } finally {
      if (generation.current === ticket) setBusy(null)
    }
  }

  useEffect(() => {
    const ticket = ++generation.current
    clearImages(); setError(null); setCopied(false); setConfirmRevoke(false); setPublished(null); setShowQuestion(false)
    setKind(result ? 'compact' : 'invite'); setBusy(null)
    if (open) {
      void fetchInviteRef.current()
      if (result) void loadShare(result.id, ticket)
    }
    return () => { generation.current++ }
  }, [open, result?.id])

  const changed = Boolean(published && ((published.snapshot.question !== null) !== showQuestion || published.snapshot.locale !== language))
  const url = kind === 'invite' ? inviteUrl : published && !changed ? shareUrl(published.token) : null
  const snapshot: ShareSnapshot | null = result ? {
    question: showQuestion ? result.question : null,
    cards: result.cards,
    interpretation: result.interpretation,
    created_at: result.created_at || '',
    locale: language,
  } : null
  const visibleSnapshot = kind !== 'invite' && published && !changed ? published.snapshot : snapshot

  const publish = async () => {
    if (!result) return
    const ticket = generation.current
    setBusy('publish'); setError(null); clearImages()
    try {
      const value = await createResultShare(result.id, showQuestion, language)
      if (ticket !== generation.current) return
      setPublished(value)
      toast.success(zh ? '分享链接已创建' : 'Share link created')
    } catch {
      if (ticket === generation.current) setError(zh ? '创建失败，请重试。你的占卜结果仍然保留。' : 'Could not create the link. Please retry; your reading is saved.')
    } finally { if (ticket === generation.current) setBusy(null) }
  }
  const revoke = async () => {
    if (!published) return
    const ticket = generation.current
    setBusy('revoke'); setError(null)
    try {
      await revokeResultShare(published.token)
      if (ticket !== generation.current) return
      setPublished(null); setConfirmRevoke(false); clearImages()
      toast.success(zh ? '分享已撤销，旧链接和二维码已失效' : 'Share revoked. The old link and QR code are no longer available.')
    } catch {
      if (ticket === generation.current) setError(zh ? '撤销失败，链接仍可访问，请重试。' : 'Could not revoke the share. The link is still active; please retry.')
    } finally { if (ticket === generation.current) setBusy(null) }
  }
  const copy = async () => {
    if (!url) return
    try { await navigator.clipboard.writeText(url); setCopied(true); toast.success(zh ? '链接已复制' : 'Link copied') }
    catch { setError(zh ? '无法自动复制，请选中下方链接手动复制。' : 'Select the link below and copy it manually.') }
  }
  const generateImage = async () => {
    if (!url) return
    const ticket = generation.current
    setBusy('image'); setError(null); clearImages()
    try {
      const blobs = await renderShareImages({ kind, snapshot: visibleSnapshot, url, locale: language })
      if (ticket !== generation.current) return
      const urls = blobs.map(blob => URL.createObjectURL(blob))
      imageUrls.current = urls; setImages(urls)
    } catch {
      if (ticket === generation.current) setError(zh ? '图片生成失败，请检查网络后重试。也可以先复制链接分享。' : 'Could not generate the image. Check your connection and retry, or share the link.')
    } finally { if (ticket === generation.current) setBusy(null) }
  }
  const selectKind = (value: ShareImageKind) => { setKind(value); setCopied(false); setError(null); clearImages() }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent closeLabel={zh ? '关闭分享' : 'Close sharing'} closeButtonClassName="h-11 w-11 flex items-center justify-center right-2 top-2" className="flex max-h-[92dvh] w-[calc(100%-1rem)] max-w-[1040px] flex-col gap-0 overflow-hidden rounded-2xl border-white/10 bg-[#101D32] p-0 sm:max-w-[1040px]">
      <DialogHeader className="shrink-0 border-b border-white/8 px-5 py-5 pr-14 text-left sm:px-7">
        <DialogTitle className="text-xl text-[#F5F2FA]">{zh ? '把这份启发，分享出去' : 'Share a new perspective'}</DialogTitle>
        <DialogDescription className="mt-2 text-[#AEBBD0]">{zh ? '分享结果，或送朋友一次探索自己的机会。' : 'Share your reading, or invite a friend to discover theirs.'}</DialogDescription>
      </DialogHeader>
      <div className="grid min-h-0 min-w-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] md:overflow-hidden">
        <div className="order-2 min-w-0 border-t border-white/8 bg-[#0A1628]/55 p-4 sm:p-6 md:order-1 md:border-r md:border-t-0">
          <div className="mb-3 flex items-center justify-between gap-2 text-xs text-[#AEBBD0]"><span>{zh ? '分享内容预览' : 'SHARE PREVIEW'}</span><span>{kind === 'full' ? (zh ? '全文 · 不截断' : 'Full reading') : (zh ? '匿名分享' : 'Anonymous')}</span></div>
          <div className={`${kind === 'full' ? 'max-h-[56dvh] overflow-y-auto' : 'overflow-visible'} mx-auto max-w-[430px] rounded-2xl`} tabIndex={kind === 'full' ? 0 : undefined} aria-label={kind === 'full' ? (zh ? '滚动查看完整分享内容' : 'Scroll through the full share preview') : undefined}>
            <ShareArtwork kind={kind} snapshot={visibleSnapshot} url={url} locale={language} />
          </div>
        </div>
        <div className="order-1 min-w-0 space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 md:order-2 md:overflow-y-auto">
          <div className="flex gap-3 rounded-xl bg-white/[0.045] p-4">
            <Gift className="mt-0.5 h-5 w-5 shrink-0 text-[#F4CE86]" aria-hidden="true" />
            <div><div className="font-semibold text-[#F5F2FA]">{zh ? '好友通过邀请码完成注册，你得 10 积分' : 'Earn 10 credits when a friend signs up with your invite'}</div>
            <p className="mt-1 text-sm leading-6 text-[#AEBBD0]">{zh ? '好友验证邮箱后奖励到账，不设上限。' : 'Credits arrive after your friend verifies their email. No reward limit.'}</p></div>
          </div>
          {result && <fieldset disabled={Boolean(busy)}><legend className="mb-2 text-sm text-[#AEBBD0]">{zh ? '分享形式' : 'Share format'}</legend><div className="grid grid-cols-3 gap-2">
            {(['compact', 'full', 'invite'] as const).map(value => <button key={value} type="button" aria-pressed={kind === value} onClick={() => selectKind(value)} className={`min-h-12 rounded-lg border px-2 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-400 disabled:opacity-50 ${kind === value ? 'border-purple-400 bg-purple-500/20 text-white' : 'border-white/15 text-[#AEBBD0] hover:bg-white/5'}`}>{({ compact: zh ? '精简卡片' : 'Short card', full: zh ? '完整长图' : 'Full image', invite: zh ? '邀请卡' : 'Invite card' })[value]}</button>)}
          </div></fieldset>}
          {kind !== 'invite' && <div className="space-y-2">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-white/10 px-3 text-sm text-[#F5F2FA]"><span>{zh ? '展示我的原问题' : 'Show my original question'}</span><input type="checkbox" checked={showQuestion} disabled={Boolean(busy)} onChange={event => { setShowQuestion(event.target.checked); setCopied(false); clearImages() }} className="h-5 w-5 accent-purple-500" /></label>
            <p className="flex gap-2 text-xs leading-5 text-[#AEBBD0]"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span>{zh ? '匿名公开完整解读。隐藏原问题不会删除解读中提到的个人信息，请先检查全文。任何拿到链接的人都能查看。' : 'The complete reading is shared anonymously. Hiding the question does not remove personal details within the interpretation. Review the full text; anyone with the link can read it.'}</span></p>
            {changed && <p className="text-xs leading-5 text-[#F4CE86]">{zh ? '确认重新发布后，旧链接将失效。在此之前，旧链接仍保留原公开设置。' : 'Republishing replaces the old link. Until then, its original visibility settings remain active.'}</p>}
          </div>}
          {(error || (kind === 'invite' && inviteError)) && <div role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200"><p>{error || inviteError}</p>{error?.includes(zh ? '状态' : 'status') && result && <Button variant="ghost" className="mt-2 min-h-11" onClick={() => { setError(null); void loadShare(result.id, generation.current) }}>{zh ? '重试' : 'Retry'}</Button>}</div>}
          {busy && <p role="status" className="flex items-center gap-2 text-sm text-[#AEBBD0]"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />{busy === 'image' ? (zh ? '正在生成完整图片…' : 'Generating your image…') : (zh ? '正在处理…' : 'Working…')}</p>}
          {kind !== 'invite' && !url && <Button disabled={Boolean(busy)} onClick={publish} className="min-h-12 w-full bg-none bg-[#7656D6] hover:bg-[#8467DD]"><Link2 className="mr-2 h-4 w-4" aria-hidden="true" />{changed ? (zh ? '确认公开并重新发布' : 'Confirm and republish') : (zh ? '确认公开并创建链接' : 'Confirm and create link')}</Button>}
          {kind === 'invite' && !inviteUrl && <Button disabled={inviteLoading} onClick={() => void fetchInviteCode()} className="min-h-12 w-full">{zh ? '生成邀请链接' : 'Generate invitation link'}</Button>}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={!url || Boolean(busy)} onClick={copy} className="min-h-12">{copied ? <Check className="mr-2 h-4 w-4" aria-hidden="true" /> : <Copy className="mr-2 h-4 w-4" aria-hidden="true" />}{zh ? '复制链接' : 'Copy link'}</Button>
            <Button variant="accent" disabled={!url || Boolean(busy)} onClick={generateImage} className="min-h-12"><Download className="mr-2 h-4 w-4" aria-hidden="true" />{zh ? '生成分享图片' : 'Create image'}</Button>
          </div>
          {url && <div className="space-y-2"><input readOnly aria-label={zh ? '分享链接' : 'Share link'} value={url} onFocus={event => event.target.select()} className="min-h-11 w-full rounded-lg border border-white/10 bg-[#0A1628] px-3 text-xs text-[#AEBBD0]" /><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm text-purple-300 underline underline-offset-4"><ExternalLink className="h-4 w-4" aria-hidden="true" />{zh ? '打开访客页面' : 'Open visitor page'}</a></div>}
          {images.length > 0 && <div className="space-y-3 rounded-xl bg-white/[0.045] p-3" role="status"><div><p className="text-sm font-medium text-[#F5F2FA]">{zh ? '分享图片已生成' : 'Your share image is ready'}</p><p className="mt-1 text-xs leading-5 text-[#AEBBD0]">{images.length > 1 ? (zh ? `内容已分为 ${images.length} 张，请逐张保存。` : `The reading spans ${images.length} images. Save each one.`) : (zh ? '点击保存；手机也可以长按缩略图。' : 'Save it below, or touch and hold the thumbnail on mobile.')}</p></div>{images.map((image, i) => <div key={image} className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#0A1628]/70 p-2"><a href={image} target="_blank" rel="noopener noreferrer" className="shrink-0"><img src={image} alt={zh ? `可长按保存的分享图片 ${i + 1}` : `Share image ${i + 1}; touch and hold to save`} className="h-20 w-16 rounded-md object-cover object-top" /></a><div className="min-w-0 flex-1"><p className="mb-2 text-xs text-[#AEBBD0]">{images.length > 1 ? (zh ? `第 ${i + 1} 张` : `Image ${i + 1}`) : (zh ? 'PNG 图片' : 'PNG image')}</p><div className="flex flex-wrap gap-2"><a href={image} download={`whatsfate-${kind}-${i + 1}.png`} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#7656D6] px-3 text-sm font-medium text-white hover:bg-[#8467DD]"><Download className="h-4 w-4" aria-hidden="true" />{zh ? '保存图片' : 'Save image'}</a><a href={image} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm text-[#C9B6F6] hover:bg-white/5">{zh ? '查看大图' : 'View full size'}</a></div></div></div>)}</div>}
          {published && kind !== 'invite' && <div className="border-t border-white/10 pt-2">{confirmRevoke ? <div className="space-y-2"><p className="text-sm leading-6 text-[#AEBBD0]">{zh ? '撤销后，旧链接和二维码无法查看结果。已保存或转发的图片无法收回。' : 'Revoking disables this link and QR code. Previously saved or forwarded images cannot be recalled.'}</p><div className="flex gap-3"><Button variant="destructive" disabled={Boolean(busy)} onClick={revoke} className="min-h-11">{zh ? '确认撤销' : 'Revoke share'}</Button><Button variant="ghost" disabled={Boolean(busy)} onClick={() => setConfirmRevoke(false)} className="min-h-11">{zh ? '取消' : 'Cancel'}</Button></div></div> : <Button variant="ghost" disabled={Boolean(busy)} onClick={() => setConfirmRevoke(true)} className="min-h-11 px-0 text-[#AEBBD0]">{zh ? '撤销这次结果分享' : 'Revoke this result share'}</Button>}</div>}
        </div>
      </div>
    </DialogContent>
  </Dialog>
}
