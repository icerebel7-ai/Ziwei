import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-expect-error Node's type-stripping test runner requires the explicit extension.
import { getShanghaiDateKey, selectDailyPairIds, shanghaiDayNumber } from './daily-examples.ts'

const candidates = Array.from({ length: 20 }, (_, domainIndex) =>
  Array.from({ length: 5 }, (_, pairIndex) => ({
    domain: `domain-${domainIndex + 1}`,
    pair_id: `P${String(domainIndex * 5 + pairIndex + 1).padStart(3, '0')}`,
  })),
).flat()

test('uses the Shanghai calendar date', () => {
  assert.equal(getShanghaiDateKey(new Date('2026-09-03T15:59:59Z')), '2026-09-03')
  assert.equal(getShanghaiDateKey(new Date('2026-09-03T16:00:00Z')), '2026-09-04')
})

test('selects six stable pairs from six different domains', () => {
  const first = selectDailyPairIds(candidates, '2026-09-04')
  const second = selectDailyPairIds([...candidates].reverse(), '2026-09-04')

  assert.equal(first.length, 6)
  assert.equal(new Set(first).size, 6)
  assert.deepEqual(first, second)
  assert.equal(
    new Set(first.map((pairId) => candidates.find((item) => item.pair_id === pairId)!.domain)).size,
    6,
  )
})

test('changes the selection on the following day', () => {
  assert.notDeepEqual(
    selectDailyPairIds(candidates, '2026-09-04'),
    selectDailyPairIds(candidates, '2026-09-05'),
  )
  assert.equal(shanghaiDayNumber('2026-09-05') - shanghaiDayNumber('2026-09-04'), 1)
})

test('covers all one hundred pairs before repeating a slot', () => {
  const selected = new Set<string>()
  const firstDay = shanghaiDayNumber('2026-09-04')
  for (let offset = 0; offset < 17; offset += 1) {
    const date = new Date((firstDay + offset) * 86_400_000).toISOString().slice(0, 10)
    for (const pairId of selectDailyPairIds(candidates, date)) selected.add(pairId)
  }
  assert.equal(selected.size, 100)
})
