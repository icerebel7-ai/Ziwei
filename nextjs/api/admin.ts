import { supabase, queryTable, invokeFunction } from './client'
import type { ApiResponse } from './types'
import type { Database } from '@/lib/supabase/types'

type ExamplesRow = Database['public']['Tables']['examples']['Row']
type ExamplesInsert = Database['public']['Tables']['examples']['Insert']
type ExamplesUpdate = Database['public']['Tables']['examples']['Update']
type KnowledgeInsert = Database['public']['Tables']['knowledge_base']['Insert']
type KnowledgeUpdate = Database['public']['Tables']['knowledge_base']['Update']
type PromptUpdate = Database['public']['Tables']['prompts']['Update']
type BlessingInsert = Database['public']['Tables']['blessings']['Insert']
type BlessingUpdate = Database['public']['Tables']['blessings']['Update']
type ArticleRow = Database['public']['Tables']['articles']['Row']
type ArticleInsert = Database['public']['Tables']['articles']['Insert']
type ArticleUpdate = Database['public']['Tables']['articles']['Update']

export type AnalyticsDays = 7 | 30 | 90
export interface AnalyticsDailyRow {
  date: string
  uv: number | null
  anonymousUv: number | null
  pv: number | null
  isPartial: boolean
}

export interface AdminAnalyticsResponse {
  timezone: 'Asia/Shanghai'
  definitionVersion: '3'
  generatedAt: string
  range: { days: AnalyticsDays; startDate: string; endDate: string }
  trackingStartedDate: string | null
  summary: {
    uv: number | null
    anonymousUv: number | null
    pv: number | null
    overallConversionRate: number | null
  }
  daily: AnalyticsDailyRow[]
  funnel: {
    visitors: number | null
    rechargeVisitors: number | null
    checkoutUsers: number
    payingUsers: number
    visitToRechargeRate: number | null
    rechargeToCheckoutRate: number | null
    checkoutToPaidRate: number | null
    overallConversionRate: number | null
  }
}

export async function getAnalytics(days: AnalyticsDays): Promise<ApiResponse<AdminAnalyticsResponse>> {
  const result = await invokeFunction<AdminAnalyticsResponse>('admin-analytics', { days })
  // Do not label an older browser-based response as UID-based UV during rollout.
  if (result.data && result.data.definitionVersion !== '3') {
    return { data: null, error: { code: 'ANALYTICS_VERSION_MISMATCH', message: 'Analytics backend needs the V3 update.' } }
  }
  return result
}

// ---- Overview ----

export interface OverviewStats {
  casesCount: number
  usersCount: number
  knowledgeCount: number
  promptsCount: number
  fortuneToday: number
}

export async function getOverviewStats(): Promise<OverviewStats> {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const [cases, users, knowledge, prompts, fortune] = await Promise.all([
    supabase.from('examples').select('*', { count: 'exact', head: true }),
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('knowledge_base').select('*', { count: 'exact', head: true }),
    supabase.from('prompts').select('*', { count: 'exact', head: true }),
    supabase
      .from('daily_fortunes')
      .select('*', { count: 'exact', head: true })
      .gte('claimed_at', today.toISOString()),
  ])

  return {
    casesCount: cases.count || 0,
    usersCount: users.count || 0,
    knowledgeCount: knowledge.count || 0,
    promptsCount: prompts.count || 0,
    fortuneToday: fortune.count || 0,
  }
}

// ---- Users ----

export async function getUsers(options: {
  page: number
  pageSize: number
  search?: string
}) {
  const { page, pageSize, search } = options
  let query = supabase
    .from('profiles')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(page * pageSize, (page + 1) * pageSize - 1)

  if (search) {
    query = query.ilike('email', `%${search}%`)
  }

  return query
}

export async function updateUserCredits(userId: string, credits: number): Promise<ApiResponse<null>> {
  return queryTable(async () => {
    const result = await supabase.rpc('admin_set_user_credits', { p_user_id: userId, p_credits: credits })
    return { ...result, data: null }
  })
}

export async function toggleUserRole(userId: string, role: 'user' | 'admin'): Promise<ApiResponse<null>> {
  return queryTable(async () => {
    const result = await supabase.rpc('admin_update_user_role', { p_user_id: userId, p_role: role })
    return { ...result, data: null }
  })
}

// ---- Cases (Examples) ----

export async function getCases(): Promise<ApiResponse<ExamplesRow[]>> {
  return queryTable(() =>
    supabase.from('examples').select('*').order('display_order', { ascending: true }),
  )
}

export async function getCasesFallback(): Promise<ApiResponse<ExamplesRow[]>> {
  return queryTable(() =>
    supabase.from('examples').select('*').order('created_at', { ascending: false }),
  )
}

export async function createCase(data: ExamplesInsert): Promise<ApiResponse<ExamplesRow>> {
  return queryTable(() => supabase.from('examples').insert(data).select().single())
}

export async function updateCase(id: string, data: ExamplesUpdate): Promise<ApiResponse<null>> {
  return queryTable(() => supabase.from('examples').update(data).eq('id', id))
}

export async function deleteCase(id: string): Promise<ApiResponse<null>> {
  return queryTable(() => supabase.from('examples').delete().eq('id', id))
}

export async function reorderCases(
  id1: string,
  order1: number,
  id2: string,
  order2: number,
): Promise<void> {
  await Promise.all([
    supabase.from('examples').update({ display_order: order1 }).eq('id', id1),
    supabase.from('examples').update({ display_order: order2 }).eq('id', id2),
  ])
}

// ---- Knowledge Base ----

export async function getKnowledgeItems(): Promise<ApiResponse<any[]>> {
  return queryTable(() =>
    supabase.from('knowledge_base').select('*').order('created_at', { ascending: false }),
  )
}

export async function createKnowledgeItem(data: KnowledgeInsert): Promise<ApiResponse<any>> {
  return queryTable(() => supabase.from('knowledge_base').insert(data).select().single())
}

export async function updateKnowledgeItem(id: string, data: KnowledgeUpdate): Promise<ApiResponse<null>> {
  return queryTable(() => supabase.from('knowledge_base').update(data).eq('id', id))
}

export async function deleteKnowledgeItem(id: string): Promise<ApiResponse<null>> {
  return queryTable(() => supabase.from('knowledge_base').delete().eq('id', id))
}

// ---- Prompts ----

export async function getPrompts(): Promise<ApiResponse<any[]>> {
  return queryTable(() =>
    supabase.from('prompts').select('*').order('version', { ascending: false }),
  )
}

export async function createPrompt(data: { name: string; content: string }): Promise<ApiResponse<any>> {
  return queryTable(() =>
    supabase.from('prompts').insert({ ...data, version: 1, is_active: true }).select().single(),
  )
}

export async function updatePrompt(id: string, data: PromptUpdate): Promise<ApiResponse<null>> {
  return queryTable(() => supabase.from('prompts').update(data).eq('id', id))
}

export async function deletePrompt(id: string): Promise<ApiResponse<null>> {
  return queryTable(() => supabase.from('prompts').delete().eq('id', id))
}

// ---- AI Configs ----

export async function getAIConfigs(): Promise<ApiResponse<any[]>> {
  return queryTable(() => supabase.from('ai_configs').select('*'))
}

export async function upsertAIConfig(key: string, value: string): Promise<ApiResponse<null>> {
  return queryTable(() =>
    supabase.from('ai_configs').upsert({ key, value }, { onConflict: 'key' }),
  )
}

// ---- Blessings ----

export async function getBlessings(): Promise<ApiResponse<any[]>> {
  return queryTable(() =>
    supabase.from('blessings').select('*').order('created_at', { ascending: true }),
  )
}

export async function createBlessing(data: BlessingInsert): Promise<ApiResponse<any>> {
  return queryTable(() => supabase.from('blessings').insert(data).select().single())
}

export async function updateBlessing(id: string, data: BlessingUpdate): Promise<ApiResponse<null>> {
  return queryTable(() => supabase.from('blessings').update(data).eq('id', id))
}

export async function deleteBlessing(id: string): Promise<ApiResponse<null>> {
  return queryTable(() => supabase.from('blessings').delete().eq('id', id))
}

// ---- Fortune Stats ----

export async function getFortuneClaimedToday(): Promise<number> {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const { count } = await supabase
    .from('daily_fortunes')
    .select('*', { count: 'exact', head: true })
    .gte('claimed_at', today.toISOString())
  return count || 0
}

export async function getTotalFortuneClaims(): Promise<number> {
  const { count } = await supabase
    .from('daily_fortunes')
    .select('*', { count: 'exact', head: true })
  return count || 0
}

// ---- Articles ----

export async function getArticles(category?: string): Promise<ApiResponse<ArticleRow[]>> {
  return queryTable(() => {
    let q = supabase.from('articles').select('*').order('display_order', { ascending: true })
    if (category) q = q.eq('category', category)
    return q
  })
}

export async function createArticle(data: ArticleInsert): Promise<ApiResponse<ArticleRow>> {
  return queryTable(() => supabase.from('articles').insert(data).select().single())
}

export async function updateArticle(id: string, data: ArticleUpdate): Promise<ApiResponse<null>> {
  return queryTable(() =>
    supabase.from('articles').update({ ...data, updated_at: new Date().toISOString() }).eq('id', id),
  )
}

export async function deleteArticle(id: string): Promise<ApiResponse<null>> {
  return queryTable(() => supabase.from('articles').delete().eq('id', id))
}

export function supportRefund(action: string, key: string, input: {
  total: string; net: string; policy: string; proof: string; email: string
}) {
  const { total, net, policy, proof, email } = input
  return action === 'loss'
    ? supabase.rpc('reconcile_order_loss', {
      p_id: key, p_total: Number(total), p_net: Number(net), p_policy: policy, p_proof: proof.trim(),
    })
    : supabase.rpc('support_order_refund', {
      p_payment_id: action === 'pending' ? null : key, p_action: action,
      p_evidence: proof.trim(), p_email: email.trim(),
    })
}
