import { affiliatePilotAllowed } from './affiliate-pilot.ts'
Deno.test('production requires verified user ID in configured pilot list', () => {
  const prod = 'https://mpcrbdljwxnpqlddhdbn.supabase.co'
  for (const [id, list, expected] of [[null, 'a', false], ['a', undefined, false], ['a', 'b', false], ['a', ' b, a ', true]] as const) {
    if (affiliatePilotAllowed(prod, id, list) !== expected) throw new Error('pilot boundary failed')
  }
  if (affiliatePilotAllowed('https://unknown.supabase.co', 'a', 'a')) throw new Error('unknown project allowed')
  if (!affiliatePilotAllowed('https://nxugldclbeeuhkwoyewg.supabase.co', null, undefined)) throw new Error('staging changed')
})
