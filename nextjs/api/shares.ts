import { invokeFunction } from './client'

export interface ShareSnapshot {
  question: string | null
  cards: string[]
  interpretation: string
  created_at: string
  locale: 'zh' | 'en'
}

export interface ResultShare {
  token: string
  snapshot: ShareSnapshot
  invite_code: string
}

export interface OwnedShare extends ResultShare {
  show_question: boolean
  created_at: string
  revoked_at: string | null
}

export const shareUrl = (token: string) => `https://www.whatsfate.net/share/${encodeURIComponent(token)}`

export async function createResultShare(divinationId: string, showQuestion: boolean, locale: 'zh' | 'en') {
  const { data, error } = await invokeFunction<ResultShare>('result-share', {
    action: 'create', divination_id: divinationId, show_question: showQuestion, locale,
  })
  if (error || !data) throw new Error(error?.message || 'Could not create share')
  return data
}

export async function listResultShares(divinationId: string) {
  const { data, error } = await invokeFunction<{ shares: OwnedShare[] }>('result-share', {
    action: 'list', divination_id: divinationId,
  })
  if (error || !data) throw new Error(error?.message || 'Could not load shares')
  return data.shares
}

export async function revokeResultShare(token: string) {
  const { error } = await invokeFunction<{ success: boolean }>('result-share', { action: 'revoke', token })
  if (error) throw new Error(error.message)
}

export async function getPublicShare(token: string, signal?: AbortSignal): Promise<ResultShare | null> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/result-share?token=${encodeURIComponent(token)}`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! }, cache: 'no-store', signal,
  })
  if (response.status === 404 || response.status === 410) return null
  if (!response.ok) throw new Error('Could not load share')
  return response.json()
}
