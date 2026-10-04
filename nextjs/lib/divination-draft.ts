import type { DrawnCard } from './cards-data'

const KEY = 'whatsfate-divination-draft-v1'
const MAX_AGE_MS = 24 * 60 * 60 * 1000

export interface DivinationDraft {
  question: string
  pendingAuth: boolean
  requestId?: string
  cards?: DrawnCard[]
  ownerUserId?: string
  savedAt: number
}

export function readDivinationDraft(): DivinationDraft | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as DivinationDraft
    if (typeof draft.question !== 'string' || typeof draft.savedAt !== 'number' || Date.now() - draft.savedAt > MAX_AGE_MS) {
      sessionStorage.removeItem(KEY)
      return null
    }
    return draft
  } catch {
    return null
  }
}

export function saveDivinationDraft(draft: Omit<DivinationDraft, 'savedAt'>): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...draft, savedAt: Date.now() }))
    return true
  } catch { return false }
}

export function clearDivinationDraft(): void {
  try { sessionStorage.removeItem(KEY) } catch { /* ignore */ }
}

export function pauseDivinationDraft(): void {
  const draft = readDivinationDraft()
  if (draft) setDivinationDraftPending(draft.question, false)
}

export function setDivinationDraftPending(question: string, pendingAuth: boolean): boolean {
  const draft = readDivinationDraft()
  return saveDivinationDraft(draft?.question === question
    ? { question, pendingAuth, requestId: draft.requestId, cards: draft.cards, ownerUserId: draft.ownerUserId }
    : { question, pendingAuth })
}
