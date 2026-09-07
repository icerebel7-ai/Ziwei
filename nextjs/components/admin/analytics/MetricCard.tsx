import { ArrowDownRight, ArrowUpRight, Minus, CircleHelp } from 'lucide-react'

export default function MetricCard({ label, value, previous, description, asOf, accent = 'purple', format, changeMode = 'percent' }: {
  label: string
  value: number | null
  previous?: number | null
  description: string
  asOf: string
  accent?: 'blue' | 'purple' | 'cyan' | 'green'
  format?: (value: number) => string
  changeMode?: 'percent' | 'points'
}) {
  const delta = value != null && previous != null && previous !== 0
    ? changeMode === 'points' ? value - previous : ((value - previous) / previous) * 100
    : null
  const positive = delta != null && delta > 0
  const negative = delta != null && delta < 0
  const Icon = positive ? ArrowUpRight : negative ? ArrowDownRight : Minus
  const colors = {
    blue: 'from-blue-400/25 to-blue-400/0 border-blue-400/25',
    purple: 'from-purple-400/25 to-purple-400/0 border-purple-400/25',
    cyan: 'from-cyan-400/25 to-cyan-400/0 border-cyan-400/25',
    green: 'from-emerald-400/25 to-emerald-400/0 border-emerald-400/25',
  }

  return (
    <article className={`relative overflow-hidden rounded-xl border bg-gradient-to-br ${colors[accent]} bg-white/[0.035] p-4`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-gray-300">{label}</p>
        <span title={description} aria-label={description} className="text-gray-500">
          <CircleHelp className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 font-mono text-2xl font-semibold tabular-nums text-white sm:text-3xl">
        {value == null ? '—' : format ? format(value) : value}
      </p>
      <div className="mt-2 flex min-h-5 items-center justify-between gap-2 text-xs">
        <span className={positive ? 'text-emerald-300' : negative ? 'text-rose-300' : 'text-gray-500'}>
          <Icon className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
          {delta == null ? '—' : `${Math.abs(delta).toFixed(1)}${changeMode === 'points' ? 'pt' : '%'}`}
        </span>
        <span className="text-right text-gray-500">{asOf}</span>
      </div>
    </article>
  )
}
