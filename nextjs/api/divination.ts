import { supabase, invokeFunction, queryTable } from './client'
import type { ApiResponse } from './types'
import type { StarInput } from '@/lib/cards-data'

export interface DivinationResult {
  interpretation: string
  model?: string
  lang?: string
}

export interface DivinationRecord {
  id: string
  user_id: string
  question: string
  cards: string[]
  interpretation: string
  created_at: string
}

export async function drawDivination(
  question: string,
  starInput: StarInput,
): Promise<ApiResponse<DivinationResult>> {
  return invokeFunction<DivinationResult>('divination-draw', {
    user_question: question,
    star: starInput,
  })
}

export async function saveDivination(record: {
  user_id: string
  question: string
  cards: string[]
  interpretation: string
}): Promise<ApiResponse<DivinationRecord>> {
  return queryTable(() =>
    supabase.from('divinations').insert(record).select().single(),
  )
}

export async function getHistory(
  userId: string,
  options: { limit?: number; offset?: number } = {},
): Promise<ApiResponse<DivinationRecord[]>> {
  const { limit = 50, offset = 0 } = options
  return queryTable(() =>
    supabase
      .from('divinations')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1),
  )
}
