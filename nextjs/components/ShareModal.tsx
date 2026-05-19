'use client'

import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/contexts/LanguageContext'
import { useReferral } from '@/hooks/useReferral'
import { Copy, Check, X, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'

interface ShareModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export default function ShareModal({ open, onOpenChange }: ShareModalProps) {
  const { t, language } = useLanguage()
  const { inviteUrl, loading, fetchInviteCode } = useReferral()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (open && !inviteUrl) {
      fetchInviteCode()
    }
  }, [open])

  const handleCopy = async () => {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      toast.success(t('referral.copied'))
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error(t('toast.copyFailed'))
    }
  }

  const shareText = language === 'zh'
    ? '刚刚用紫微斗数探索了我的命运 ✨ 快来试试：'
    : 'Just discovered my fate through ancient Chinese Purple Star Astrology ✨ Try yours:'

  const handleTwitter = () => {
    const url = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(inviteUrl || '')}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const handleWhatsApp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${inviteUrl}`)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="text-xl">🎁</span>
            {t('referral.shareTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('referral.shareDescription')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {/* Invite URL */}
          <div className="flex items-center gap-2">
            <div className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-gray-300 truncate">
              {loading ? '...' : inviteUrl}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopy}
              disabled={loading || !inviteUrl}
              className="shrink-0"
            >
              {copied ? (
                <Check className="h-4 w-4 text-green-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span className="ml-1.5">{t('referral.copyLink')}</span>
            </Button>
          </div>

          {/* Social Share Buttons */}
          <div className="flex justify-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleTwitter}
              disabled={!inviteUrl}
              className="gap-1.5 w-32"
            >
              <X className="h-4 w-4" />
              <span className="text-xs">X</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleWhatsApp}
              disabled={!inviteUrl}
              className="gap-1.5 w-32"
            >
              <MessageCircle className="h-4 w-4" />
              <span className="text-xs">WhatsApp</span>
            </Button>
          </div>

          {/* Reward hint */}
          <p className="text-center text-xs text-gray-500">
            {t('referral.perReferralReward')}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
