export interface DailyExampleCandidate {
  pair_id: string
  domain: string
}

const DAY_MS = 86_400_000
const DAILY_EXAMPLE_COUNT = 6

export function getShanghaiDateKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function selectDailyPairIds(
  candidates: DailyExampleCandidate[],
  dateKey: string,
  limit: number = DAILY_EXAMPLE_COUNT,
): string[] {
  if (limit <= 0) return []

  const pairsByDomain = new Map<string, string[]>()
  for (const candidate of candidates) {
    if (!candidate.pair_id || !candidate.domain) continue
    const pairs = pairsByDomain.get(candidate.domain) ?? []
    if (!pairs.includes(candidate.pair_id)) pairs.push(candidate.pair_id)
    pairsByDomain.set(candidate.domain, pairs)
  }

  const domains = [...pairsByDomain.keys()].sort()
  const firstSlot = shanghaiDayNumber(dateKey) * limit

  return Array.from({ length: Math.min(limit, domains.length) }, (_, offset) => {
    const slot = firstSlot + offset
    const domain = domains[slot % domains.length]
    const pairs = pairsByDomain.get(domain)!.sort()
    return pairs[Math.floor(slot / domains.length) % pairs.length]
  })
}

export function shanghaiDayNumber(dateKey: string): number {
  return Math.floor(Date.parse(`${dateKey}T00:00:00+08:00`) / DAY_MS)
}
