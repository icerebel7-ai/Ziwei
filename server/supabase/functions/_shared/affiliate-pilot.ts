import { staging } from './affiliate-target.ts'
// Production pilot access is checked from the verified Auth user, never payload.
// Staging keeps its separate fictional-account validation workflow.
export function affiliatePilotAllowed(projectUrl: string, userId: string | null, configuredIds: string | undefined, action?: unknown): boolean {
  if (projectUrl === 'https://nxugldclbeeuhkwoyewg.supabase.co') return true
  if (!userId) return false
  const ids = (configuredIds || '').split(',').map(value => value.trim()).filter(Boolean)
  if (projectUrl === 'https://mpcrbdljwxnpqlddhdbn.supabase.co') return ids.includes(userId)
  if (projectUrl !== staging || ids.length !== 5 || new Set(ids).size !== 5 ||
      !ids.every(id => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) || !ids.includes(userId)) return false
  if (action === 'reconcile') return userId === ids[4]
  if (['create_batch','batch_status','pilot_event','upload','verify_net','pilot_mature','pilot_scenario'].includes(String(action))) {
    return userId === ids[0] || userId === ids[1]
  }
  return true
}
