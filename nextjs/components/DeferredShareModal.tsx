'use client'

import { lazy, Suspense, useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useLanguage } from '@/contexts/LanguageContext'

const ShareModal = lazy(() => import('@/components/ShareModal'))

export default function DeferredShareModal({ open, onOpenChange }: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { language } = useLanguage()
  const [hasOpened, setHasOpened] = useState(false)
  const zh = language === 'zh'

  useEffect(() => { if (open) setHasOpened(true) }, [open])
  if (!open && !hasOpened) return null

  return <Suspense fallback={
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-1rem)] rounded-2xl text-white" closeButtonClassName="h-11 w-11 flex items-center justify-center right-2 top-2" closeLabel={zh ? '关闭分享' : 'Close sharing'}>
        <DialogHeader>
          <DialogTitle>{zh ? '分享与邀请' : 'Share and invite'}</DialogTitle>
          <DialogDescription role="status">{zh ? '正在加载分享面板…' : 'Loading sharing options…'}</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  }>
    <ShareModal open={open} onOpenChange={onOpenChange} />
  </Suspense>
}
