export const ANALYTICS_DAYS = [7, 30, 90] as const
export type AnalyticsDays = (typeof ANALYTICS_DAYS)[number]

export function parseAnalyticsDays(value: unknown): AnalyticsDays | null {
  return typeof value === 'number' && ANALYTICS_DAYS.includes(value as AnalyticsDays)
    ? value as AnalyticsDays
    : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNullableCount(value: unknown): boolean {
  return value === null || (Number.isInteger(value) && (value as number) >= 0)
}

function isRate(value: unknown): boolean {
  return value === null || (
    typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
  )
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function nextDate(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + 1)
  return date.toISOString().slice(0, 10)
}

export function isAdminAnalyticsResponse(value: unknown, days: AnalyticsDays): boolean {
  if (!isRecord(value) || value.timezone !== 'Asia/Shanghai' || value.definitionVersion !== '3') return false
  if (typeof value.generatedAt !== 'string' || !Number.isFinite(Date.parse(value.generatedAt))) return false
  if (!isRecord(value.range) || value.range.days !== days) return false
  if (!isIsoDate(value.range.startDate) || !isIsoDate(value.range.endDate)) return false
  if (value.trackingStartedDate !== null && !isIsoDate(value.trackingStartedDate)) return false

  if (!isRecord(value.summary) || !isNullableCount(value.summary.uv) ||
    !isNullableCount(value.summary.anonymousUv) || !isNullableCount(value.summary.pv) || !isRate(value.summary.overallConversionRate)) return false

  if (!Array.isArray(value.daily) || value.daily.length !== days) return false
  if (!value.daily.every((row) => isRecord(row) && isIsoDate(row.date) &&
    isNullableCount(row.uv) && isNullableCount(row.anonymousUv) && isNullableCount(row.pv) && typeof row.isPartial === 'boolean')) return false
  const daily = value.daily as Array<Record<string, unknown>>
  if (daily[0].date !== value.range.startDate || daily.at(-1)?.date !== value.range.endDate) return false
  if (!daily.every((row, index) => index === 0 || row.date === nextDate(daily[index - 1].date as string))) return false
  if (!daily.every((row, index) => row.isPartial === (index === daily.length - 1))) return false
  if (value.summary.uv !== daily.at(-1)?.uv || value.summary.anonymousUv !== daily.at(-1)?.anonymousUv || value.summary.pv !== daily.at(-1)?.pv) return false

  if (!isRecord(value.funnel)) return false
  const funnel = value.funnel
  if (!isNullableCount(funnel.visitors) || !isNullableCount(funnel.rechargeVisitors)) return false
  for (const key of ['checkoutUsers', 'payingUsers']) {
    if (!Number.isInteger(funnel[key]) || (funnel[key] as number) < 0) return false
  }
  return ['visitToRechargeRate', 'rechargeToCheckoutRate', 'checkoutToPaidRate', 'overallConversionRate']
    .every((key) => isRate(funnel[key]))
}
