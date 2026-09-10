import type { AnalyticsDailyRow } from '@/api/admin'

export default function TrafficTable({ rows, labels }: { rows: AnalyticsDailyRow[]; labels: Record<string,string> }) {
  return <section className="rounded-xl border border-purple-400/20 bg-white/[0.045] backdrop-blur-sm">
    <div className="p-4 sm:p-5"><h3 className="text-base font-semibold text-white">{labels.detailsTitle}</h3><p className="mt-1 text-sm text-gray-400">{labels.detailsDesc}</p></div>
    <div className="max-h-96 overflow-auto rounded-b-xl" tabIndex={0} aria-label={labels.detailsTitle}>
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-gray-950/95 text-gray-300 backdrop-blur"><tr><th scope="col" className="border-y border-white/10 px-4 py-3 text-left font-medium">{labels.date}</th><th scope="col" className="border-y border-white/10 px-4 py-3 text-right font-medium">{labels.uv}</th><th scope="col" className="border-y border-white/10 px-4 py-3 text-right font-medium">{labels.anonymousUv}</th><th scope="col" className="border-y border-white/10 px-4 py-3 text-right font-medium">{labels.pv}</th></tr></thead>
        <tbody className="divide-y divide-white/[0.06] text-gray-300">{[...rows].reverse().map(row => <tr key={row.date} className="hover:bg-white/[0.035]"><th scope="row" className="px-4 py-3 text-left font-medium text-white">{row.date}{row.isPartial && <span className="ml-2 rounded-full bg-purple-400/15 px-2 py-0.5 text-[11px] text-purple-200">{labels.partial}</span>}</th><td className="px-4 py-3 text-right font-mono tabular-nums">{row.uv ?? '—'}</td><td className="px-4 py-3 text-right font-mono tabular-nums">{row.anonymousUv ?? '—'}</td><td className="px-4 py-3 text-right font-mono tabular-nums">{row.pv ?? '—'}</td></tr>)}</tbody>
      </table>
    </div>
  </section>
}
