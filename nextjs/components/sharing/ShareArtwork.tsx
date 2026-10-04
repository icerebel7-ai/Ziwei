'use client'

import { useEffect, useState } from 'react'
import { Sparkles, QrCode } from 'lucide-react'
import { parseStoredDrawnCard } from '@/lib/cards-data'
import { shareExcerpt, shareQrDataUrl, type ShareImageKind } from '@/lib/share-image'
import type { ShareSnapshot } from '@/api/shares'
import InterpretationMarkdown from '@/components/InterpretationMarkdown'

export function ShareStars({ cards, locale }: { cards: string[]; locale: 'zh' | 'en' }) {
  return <div className="grid grid-cols-3 gap-2 py-5 sm:gap-3" aria-label={locale === 'zh' ? '抽取的星曜' : 'Drawn stars'}>
    {cards.map((raw, index) => {
      const drawn = parseStoredDrawnCard(raw)
      if (!drawn) return null
      return <div key={`${raw}-${index}`} className={`relative aspect-[3/4] min-w-0 overflow-hidden rounded-xl border border-[#F4CE86]/40 bg-[#14233B] ${index === 1 ? '-translate-y-2' : ''}`}>
        <img src={drawn.card.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A1628] via-[#0A1628]/10 to-transparent" />
        <div className="absolute inset-x-0 bottom-2 px-1 text-center">
          <p className="font-display text-sm font-semibold leading-snug text-[#F5F2FA] sm:text-base">{locale === 'zh' ? drawn.card.nameZh : drawn.card.nameEn}</p>
          <p className="mt-1 text-xs text-[#F4CE86]">{drawn.isReversed ? (locale === 'zh' ? '逆位' : 'Reversed') : (locale === 'zh' ? '正位' : 'Upright')}</p>
        </div>
      </div>
    })}
  </div>
}

export default function ShareArtwork({ kind, snapshot, url, locale }: { kind: ShareImageKind; snapshot: ShareSnapshot | null; url?: string | null; locale: 'zh' | 'en' }) {
  const zh = locale === 'zh'
  const [qr, setQr] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    setQr(null)
    if (url) shareQrDataUrl(url).then(value => { if (live) setQr(value) }).catch(() => {})
    return () => { live = false }
  }, [url])
  return <div className="overflow-hidden rounded-2xl border border-[#F4CE86]/25 bg-[#0A1628] p-5 text-[#F5F2FA] shadow-2xl sm:p-7" style={{ backgroundImage: 'radial-gradient(ellipse at 50% 12%, #33294B 0%, transparent 65%)' }}>
    <div className="flex items-center gap-2 text-[#F4CE86]"><Sparkles className="h-5 w-5" aria-hidden="true" /><span className="font-semibold tracking-wide">WhatsFate</span></div>
    <p className="mt-2 text-xs tracking-widest text-[#AEBBD0]">{zh ? '紫微星曜 · 一份新的视角' : 'THREE STARS · A NEW PERSPECTIVE'}</p>
    {kind === 'invite' ? <div className="py-12">
      <h3 className="font-display text-3xl leading-relaxed text-[#F4CE86]">{zh ? '送你一次占卜' : 'Your first reading'}</h3>
      <p className="my-7 flex items-baseline gap-3"><span className="font-display text-7xl text-[#F5F2FA]">10</span><span className="text-[#AEBBD0]">{zh ? '积分 · 注册即可领取' : 'credits at signup'}</span></p>
      <p className="text-base leading-8">{zh ? '有些问题，换个角度就有了答案。抽取三张星曜牌，看看属于你的解读。' : 'A different perspective can open new possibilities. Draw three stars and discover your own reading.'}</p>
    </div> : <>
      <ShareStars cards={snapshot?.cards || []} locale={locale} />
      {snapshot?.question && <div className="mb-5 rounded-lg border border-white/10 p-3"><p className="mb-2 text-xs text-[#AEBBD0]">{zh ? '我的问题' : 'MY QUESTION'}</p><p className="break-words text-sm leading-7">{snapshot.question}</p></div>}
      {kind === 'full' ? <div className="break-words py-3"><InterpretationMarkdown content={snapshot?.interpretation || ''} /></div> : <>
        <p className="mb-3 text-xs text-[#AEBBD0]">{zh ? '解读节选' : 'FROM THE READING'}</p>
        <blockquote className="break-words font-display text-xl leading-relaxed text-[#F5F2FA]">{shareExcerpt(snapshot?.interpretation || '', locale)}</blockquote>
        <p className="mt-4 text-xs text-[#AEBBD0]">{zh ? '扫码阅读完整解读' : 'Scan to read the full interpretation'}</p>
      </>}
    </>}
    <div className="mt-7 flex items-center justify-between gap-3 border-t border-[#F4CE86]/20 pt-5">
      <div className="min-w-0"><p className="font-display text-base text-[#F4CE86]">{zh ? '看看属于你的解读' : 'Discover your reading'}</p><p className="mt-2 text-xs leading-5 text-[#AEBBD0]">{zh ? '注册领 10 积分 · 体验一次占卜' : 'Sign up for 10 credits · One reading'}</p><p className="mt-2 break-all text-xs text-[#F5F2FA]">www.whatsfate.net</p></div>
      {qr ? <img src={qr} alt={zh ? '分享链接二维码' : 'QR code for the share link'} className="h-20 w-20 shrink-0 rounded bg-white" /> : <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded bg-white/5 text-[#AEBBD0]"><QrCode className="h-7 w-7" aria-hidden="true" /><span className="text-center text-xs">{zh ? '创建后生成' : 'After publishing'}</span></div>}
    </div>
    <p className="mt-4 text-xs text-[#AEBBD0]">{zh ? '仅供娱乐与自我探索' : 'For entertainment and self-reflection'}</p>
  </div>
}
