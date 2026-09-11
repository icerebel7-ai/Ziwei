'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Loader2, ShieldCheck, Sparkles, Link2Off } from 'lucide-react'
import { useLanguage } from '@/contexts/LanguageContext'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import InterpretationMarkdown from '@/components/InterpretationMarkdown'
import { ShareStars } from './ShareArtwork'
import { getPublicShare, type ResultShare } from '@/api/shares'
import { setRefCookie } from '@/lib/referral'

export default function PublicSharePage({ token }: { token: string }) {
  const { language } = useLanguage()
  const { user } = useAuth()
  const zh = language === 'zh'
  const [share, setShare] = useState<ResultShare | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    setShare(null)
    getPublicShare(token, controller.signal).then(value => {
      if (controller.signal.aborted) return
      setShare(value)
      setState(value ? 'ready' : 'unavailable')
      if (value?.invite_code) setRefCookie(value.invite_code)
    }).catch(() => { if (!controller.signal.aborted) setState('error') })
    const refreshOnFocus = () => setAttempt(value => value + 1)
    window.addEventListener('focus', refreshOnFocus)
    return () => { controller.abort(); window.removeEventListener('focus', refreshOnFocus) }
  }, [token, attempt])
  const registerUrl = share ? `/auth?mode=register&redirect=%2Fdivination&ref=${encodeURIComponent(share.invite_code)}` : '/auth?mode=register&redirect=%2Fdivination'
  const cta = <Button asChild variant="accent" className="min-h-12 whitespace-normal text-center"><Link href={user ? '/divination' : registerUrl}>{user ? (zh ? '测测我的' : 'Start my reading') : (zh ? '注册领 10 积分，测测我的' : 'Get 10 credits · Try my reading')}<ArrowRight className="ml-2 h-4 w-4 shrink-0" aria-hidden="true" /></Link></Button>

  return <main className="mx-auto min-h-[70vh] max-w-3xl px-4 py-8 sm:py-12">
    {state === 'loading' && <div role="status" className="flex min-h-72 flex-col items-center justify-center gap-4 text-[#AEBBD0]"><Loader2 className="h-8 w-8 animate-spin motion-reduce:animate-none text-[#F4CE86]" aria-hidden="true" /><p>{zh ? '正在打开分享的解读…' : 'Opening the shared reading…'}</p></div>}
    {(state === 'unavailable' || state === 'error') && <div className="rounded-2xl border border-[#F4CE86]/20 bg-[#14233B] p-8 text-center sm:p-12"><Link2Off className="mx-auto mb-5 h-10 w-10 text-[#F4CE86]" aria-hidden="true" /><h1 className="font-display text-2xl text-[#F5F2FA]">{state === 'error' ? (zh ? '暂时无法打开' : 'Could not open this reading') : (zh ? '这份分享已不可查看' : 'This share is no longer available')}</h1><p className="my-5 leading-7 text-[#AEBBD0]">{state === 'error' ? (zh ? '请检查网络连接后重试。' : 'Check your connection and try again.') : (zh ? '链接可能已被撤销或不存在。你仍然可以探索属于自己的解读。' : 'The link may have been revoked or may not exist. You can still discover your own reading.')}</p>{state === 'error' ? <Button onClick={() => setAttempt(value => value + 1)}>{zh ? '重新加载' : 'Try again'}</Button> : cta}</div>}
    {state === 'ready' && share && <>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><p className="flex items-center gap-2 text-sm text-[#F4CE86]"><Sparkles className="h-4 w-4" aria-hidden="true" />{zh ? '一位朋友分享了这份解读' : 'A friend shared this reading'}</p>{cta}</div>
      <article className="overflow-hidden rounded-2xl border border-[#F4CE86]/25 bg-[#0A1628] p-5 shadow-xl sm:p-9" style={{ backgroundImage: 'radial-gradient(ellipse at 50% 0%, #33294B 0%, transparent 55%)' }}>
        <p className="mb-3 text-xs tracking-widest text-[#AEBBD0]">WHATSFATE · {zh ? '紫微星曜' : 'ZI WEI DOU SHU'}</p>
        <h1 className="text-balance font-display text-3xl leading-snug text-[#F5F2FA]">{zh ? '三张星曜，一份新的视角' : 'Three stars. A new perspective.'}</h1>
        <div className="mx-auto mt-5 max-w-lg"><ShareStars cards={share.snapshot.cards} locale={language} /></div>
        {share.snapshot.question ? <section className="my-7 rounded-xl border border-white/10 bg-[#14233B]/60 p-5"><h2 className="mb-3 text-sm text-[#AEBBD0]">{zh ? '朋友的问题' : 'Their question'}</h2><p className="break-words text-lg leading-8 text-[#F5F2FA]">{share.snapshot.question}</p></section> : <p className="my-5 flex items-center gap-2 text-sm text-[#AEBBD0]"><ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />{zh ? '原问题已隐藏，以下是朋友选择分享的完整解读。' : 'The original question is hidden. Your friend shared the complete interpretation below.'}</p>}
        <div className="break-words border-t border-[#F4CE86]/20 pt-7"><InterpretationMarkdown content={share.snapshot.interpretation} /></div>
        <p className="mt-8 border-t border-white/10 pt-5 text-xs leading-6 text-[#AEBBD0]">{zh ? '这份解读保留了分享时的内容，仅供娱乐与自我探索。每个人的问题和星曜组合都不同，你的解读也会不同。' : 'This reading preserves the content at the time it was shared, for entertainment and self-reflection. Your question and stars will create a different reading.'}</p>
      </article>
      <section className="mt-7 rounded-2xl border border-purple-400/30 bg-[#14233B] p-6 text-center sm:p-9"><h2 className="text-balance font-display text-2xl text-[#F4CE86]">{zh ? '现在，看看属于你的解读' : 'Now discover your own reading'}</h2><p className="mb-6 mt-3 leading-7 text-[#AEBBD0]">{user ? (zh ? '带着你的问题，抽取属于你的三张星曜牌。' : 'Bring your question and draw your own three stars.') : (zh ? '新用户注册赠送 10 积分，刚好体验一次占卜。' : 'New members get 10 credits at signup — enough for one reading.')}</p>{cta}{!user && <p className="mt-4 text-xs leading-6 text-[#AEBBD0]">{zh ? '完成首次占卜后，分享给你的朋友也会获得 10 积分。' : 'After your first completed reading, your friend receives 10 credits too.'}</p>}</section>
    </>}
  </main>
}
