export default function AnalyticsSkeleton() {
  return <div className="space-y-5" aria-busy="true" aria-label="Loading analytics">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-32 animate-pulse rounded-xl border border-white/10 bg-white/[0.06] motion-reduce:animate-none" />)}</div>
    <div className="grid gap-4 xl:grid-cols-2">{Array.from({ length: 2 }, (_, i) => <div key={i} className="h-80 animate-pulse rounded-xl border border-white/10 bg-white/[0.06] motion-reduce:animate-none" />)}</div>
    <div className="h-80 animate-pulse rounded-xl border border-white/10 bg-white/[0.06] motion-reduce:animate-none" />
  </div>
}
