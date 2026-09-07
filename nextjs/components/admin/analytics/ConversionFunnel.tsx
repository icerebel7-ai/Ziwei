import type { AdminAnalyticsResponse } from '@/api/admin'

export default function ConversionFunnel({ funnel, labels }: { funnel: AdminAnalyticsResponse['funnel']; labels: Record<string,string> }) {
  const steps = [
    { label: labels.visitors, value: funnel.visitors, rate: null, color: 'bg-blue-400' },
    { label: labels.rechargeVisitors, value: funnel.rechargeVisitors, rate: funnel.visitToRechargeRate, color: 'bg-indigo-400' },
    { label: labels.checkoutUsers, value: funnel.checkoutUsers, rate: funnel.rechargeToCheckoutRate, color: 'bg-purple-400' },
    { label: labels.payingUsers, value: funnel.payingUsers, rate: funnel.checkoutToPaidRate, color: 'bg-emerald-400' },
  ]
  const max = Math.max(funnel.visitors ?? 0, 1)
  return <section className="rounded-xl border border-purple-400/20 bg-white/[0.045] p-4 backdrop-blur-sm sm:p-5">
    <h3 className="text-base font-semibold text-white">{labels.funnelTitle}</h3>
    <p className="mt-1 text-sm text-gray-400">{labels.funnelDesc}</p>
    <ol className="mt-6 space-y-4">{steps.map((step,index) => <li key={step.label}>
      <div className="mb-1.5 flex items-end justify-between gap-4 text-sm">
        <span className="font-medium text-gray-200">{index + 1}. {step.label}</span>
        <span className="font-mono tabular-nums text-white">{step.value ?? '—'}<span className="ml-2 text-xs text-gray-400">{step.rate == null ? '' : `${step.rate.toFixed(1)}%`}</span></span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-white/[0.07]" aria-hidden="true"><div className={`h-full rounded-full ${step.value == null ? '' : `min-w-1 ${step.color}`}`} style={{ width: `${Math.max(step.value == null ? 0 : 2, ((step.value ?? 0) / max) * 100)}%` }} /></div>
    </li>)}</ol>
  </section>
}
