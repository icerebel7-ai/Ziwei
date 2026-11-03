// Production pilot access is checked from the verified Auth user, never payload.
// Staging keeps its separate fictional-account validation workflow.
export function affiliatePilotAllowed(projectUrl: string, userId: string | null, configuredIds: string | undefined): boolean {
  if (projectUrl === 'https://nxugldclbeeuhkwoyewg.supabase.co') return true
  if (projectUrl !== 'https://mpcrbdljwxnpqlddhdbn.supabase.co' || !userId) return false
  const ids = (configuredIds || '').split(',').map(value => value.trim()).filter(Boolean)
  return ids.includes(userId)
}
