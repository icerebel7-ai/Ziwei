import { supabase, invokeFunction, queryTable } from './client'
import type { ApiResponse } from './types'

export interface AlmanacData {
  date: string
  ganZhi: string
  animal: string
  yi: string[]
  ji: string[]
  wealthDir: string
  clash: string
}

export interface DailyAlmanacResponse {
  date: string
  almanac: AlmanacData
  fortune: string
  cached: boolean
}

export interface BlessingContent {
  content_zh: string
  content_en: string
}

export async function getDailyAlmanac(
  language: 'zh' | 'en',
): Promise<ApiResponse<DailyAlmanacResponse>> {
  return invokeFunction<DailyAlmanacResponse>('daily-almanac', { language })
}

export async function checkFortuneEnabled(): Promise<ApiResponse<boolean>> {
  const result = await queryTable<{ value: string }>(() =>
    supabase.from('ai_configs').select('value').eq('key', 'fortune_enabled').single(),
  )
  return {
    data: result.data ? result.data.value === 'true' : true,
    error: result.error,
  }
}

export async function getTodayBlessing(
  userId: string,
): Promise<ApiResponse<{ message: string; claimed_at: string } | null>> {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return queryTable(() =>
    supabase
      .from('daily_fortunes')
      .select('message, claimed_at')
      .eq('user_id', userId)
      .gte('claimed_at', today.toISOString())
      .limit(1)
      .single(),
  )
}

export async function getActiveBlessings(): Promise<ApiResponse<BlessingContent[]>> {
  return queryTable(() =>
    supabase.from('blessings').select('content_zh, content_en').eq('is_active', true),
  )
}

export async function claimDailyBlessing(
  userId: string,
  message: string,
): Promise<ApiResponse<any>> {
  return queryTable(() =>
    supabase.from('daily_fortunes').insert({
      user_id: userId,
      stars: [],
      message,
    }),
  )
}

export async function getExamples(limit: number = 6): Promise<ApiResponse<any[]>> {
  return queryTable(() =>
    supabase.from('examples').select('*').order('display_order', { ascending: true }).limit(limit),
  )
}
