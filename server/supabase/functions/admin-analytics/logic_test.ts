import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts'
import { isAdminAnalyticsResponse, parseAnalyticsDays } from './logic.ts'

Deno.test('parseAnalyticsDays accepts only supported numeric ranges', () => {
  assertEquals(parseAnalyticsDays(7), 7)
  assertEquals(parseAnalyticsDays(30), 30)
  assertEquals(parseAnalyticsDays(90), 90)
  assertEquals(parseAnalyticsDays('30'), null)
  assertEquals(parseAnalyticsDays(14), null)
})

Deno.test('isAdminAnalyticsResponse validates the V2 contract and invariants', () => {
  const daily = Array.from({ length: 7 }, (_, index) => ({
    date: `2026-09-0${index + 1}`,
    uv: index < 2 ? null : index + 1,
    pv: index < 2 ? null : index + 3,
    isPartial: index === 6,
  }))
  const response = {
    timezone: 'Asia/Shanghai',
    definitionVersion: '2',
    generatedAt: '2026-09-07T01:02:03.000Z',
    range: { days: 7, startDate: '2026-09-01', endDate: '2026-09-07' },
    trackingStartedDate: '2026-09-03',
    summary: { uv: 7, pv: 9, overallConversionRate: 14.3 },
    daily,
    funnel: {
      visitors: 20, rechargeVisitors: 8, checkoutUsers: 4, payingUsers: 2,
      visitToRechargeRate: 40, rechargeToCheckoutRate: 50,
      checkoutToPaidRate: 50, overallConversionRate: 10,
    },
  }

  assertEquals(isAdminAnalyticsResponse(response, 7), true)
  response.funnel.overallConversionRate = Number.POSITIVE_INFINITY
  assertEquals(isAdminAnalyticsResponse(response, 7), false)
})

Deno.test('isAdminAnalyticsResponse rejects inconsistent summary values', () => {
  const daily = Array.from({ length: 7 }, (_, index) => ({
    date: `2026-09-0${index + 1}`, uv: 1, pv: 1, isPartial: index === 6,
  }))
  const response = {
    timezone: 'Asia/Shanghai', definitionVersion: '2', generatedAt: new Date().toISOString(),
    range: { days: 7, startDate: '2026-09-01', endDate: '2026-09-07' },
    trackingStartedDate: '2026-09-01', summary: { uv: 2, pv: 1, overallConversionRate: 0 }, daily,
    funnel: {
      visitors: 1, rechargeVisitors: 0, checkoutUsers: 0, payingUsers: 0,
      visitToRechargeRate: 0, rechargeToCheckoutRate: null,
      checkoutToPaidRate: null, overallConversionRate: 0,
    },
  }
  assertEquals(isAdminAnalyticsResponse(response, 7), false)
})
