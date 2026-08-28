'use client'

import { useEffect, useState } from 'react'
import { CreditCard, Loader2, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { adminApi } from '@/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/contexts/LanguageContext'

type PaymentEnvironment = 'test_mode' | 'live_mode'

export default function PaymentTab() {
  const { language } = useLanguage()
  const zh = language === 'zh'
  const [environment, setEnvironment] = useState<PaymentEnvironment>('test_mode')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void loadEnvironment()
  }, [])

  const loadEnvironment = async () => {
    setLoading(true)
    const { data, error } = await adminApi.getAIConfigs()
    if (error) {
      toast.error(zh ? '读取支付环境失败' : 'Failed to load payment environment')
    } else {
      const config = (data as Array<{ key: string; value: string }> | null)
        ?.find((item) => item.key === 'payment_environment')
      if (config?.value === 'live_mode' || config?.value === 'test_mode') {
        setEnvironment(config.value)
      }
    }
    setLoading(false)
  }

  const switchEnvironment = async (next: PaymentEnvironment) => {
    if (next === environment) return
    if (next === 'live_mode' && !window.confirm(
      zh
        ? '切换后新订单会产生真实扣款。请确认生产密钥、产品和 webhook 已配置。是否继续？'
        : 'New orders will create real charges. Confirm that live keys, products, and webhook are configured. Continue?',
    )) return

    setSaving(true)
    const { error } = await adminApi.upsertAIConfig('payment_environment', next)
    if (error) {
      toast.error(zh ? '支付环境切换失败' : 'Failed to switch payment environment')
    } else {
      setEnvironment(next)
      toast.success(zh ? '支付环境已更新' : 'Payment environment updated')
    }
    setSaving(false)
  }

  return (
    <Card className="bg-gray-900/80 border-purple-500/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-white">
          <CreditCard className="h-5 w-5" />
          {zh ? '支付环境' : 'Payment Environment'}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-100">
          <div className="flex gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              {zh
                ? '该设置同时控制 Checkout API、产品 ID 和 webhook 密钥。切换只影响之后创建和接收的支付。'
                : 'This setting controls the Checkout API, product IDs, and webhook key. It affects new checkouts and incoming webhooks.'}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-gray-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            {zh ? '读取中…' : 'Loading…'}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <Button
              variant={environment === 'test_mode' ? 'default' : 'secondary'}
              disabled={saving}
              onClick={() => switchEnvironment('test_mode')}
              className="h-auto flex-col items-start gap-1 p-5"
            >
              <span className="font-semibold">{zh ? '沙盒环境' : 'Test Mode'}</span>
              <span className="text-xs opacity-75">{zh ? '测试卡，不产生真实扣款' : 'Test cards; no real charges'}</span>
            </Button>
            <Button
              variant={environment === 'live_mode' ? 'destructive' : 'secondary'}
              disabled={saving}
              onClick={() => switchEnvironment('live_mode')}
              className="h-auto flex-col items-start gap-1 p-5"
            >
              <span className="font-semibold">{zh ? '线上环境' : 'Live Mode'}</span>
              <span className="text-xs opacity-75">{zh ? '真实支付，需要生产配置' : 'Real payments; live configuration required'}</span>
            </Button>
          </div>
        )}

        <p className="text-sm text-gray-400">
          {zh ? '当前环境：' : 'Current environment: '}
          <span className={environment === 'live_mode' ? 'font-medium text-red-400' : 'font-medium text-green-400'}>
            {environment === 'live_mode' ? (zh ? '线上环境' : 'Live Mode') : (zh ? '沙盒环境' : 'Test Mode')}
          </span>
        </p>
      </CardContent>
    </Card>
  )
}
