import { supabase, invokeFunction, queryTable } from './client'
import type { ApiResponse } from './types'
import type { StarInput } from '@/lib/cards-data'

export interface DivinationResult {
  id: string
  interpretation: string
  reading: string
  locale: 'zh' | 'en'
  follow_up: {
    intro: string
    questions: string[]
    action_label: string
    credits_required: number
  }
  credits_remaining: number
  request_id: string
  idempotent_replay?: boolean
  function_version: string
  prompt_version?: number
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
  requestId?: string,
): Promise<ApiResponse<DivinationResult>> {
  return invokeFunction<DivinationResult>('divination-draw', {
    question,
    starInput,
    ...(requestId ? { request_id: requestId } : {}),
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
