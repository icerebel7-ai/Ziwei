'use client'

import { useEffect, useState } from 'react'

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return reduced
}

export const axisStyle = { fill: '#9ca3af', fontSize: 12 }

export function shortDate(value: string) {
  return value.slice(5).replace('-', '/')
}

export function ChartCard({ title, description, children }: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <section className="min-w-0 rounded-xl border border-purple-400/20 bg-white/[0.045] p-4 backdrop-blur-sm sm:p-5">
      <h3 className="text-base font-semibold text-white">{title}</h3>
      <p className="mt-1 text-sm text-gray-400">{description}</p>
      <div className="mt-5 h-72 min-w-0" role="img" aria-label={`${title}。${description}`}>
        {children}
      </div>
    </section>
  )
}

export function ChartTooltip({ active, label, payload }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-white/15 bg-gray-950/95 px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 font-medium text-gray-200">{label}</p>
      {payload.map((item: any) => (
        <p key={item.dataKey} className="py-0.5" style={{ color: item.color }}>
          {item.name}: {item.value == null ? '—' : item.value}
        </p>
      ))}
    </div>
  )
}
