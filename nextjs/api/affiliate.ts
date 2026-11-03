import { invokeFunction } from './client'
import type { ApiResponse } from './types'
import type { AffiliateMe, AffiliateOverview, AffiliatePartner, AffiliateBatchDetail, AffiliateSearchUser, BatchStatus, CommissionMode, PartnerStatus } from '@/types/affiliate'

export const affiliateEnabled = process.env.NEXT_PUBLIC_AFFILIATE_ENABLED === 'true'

function call<T>(body: Record<string, unknown>): Promise<ApiResponse<T>> {
  if (!affiliateEnabled) return Promise.resolve({ data: null, error: { code: 'AFFILIATE_DISABLED', message: 'Affiliate access is not enabled.' } })
  return invokeFunction<T>('affiliate', body)
}

export const getAffiliatePilotAccess = () => call<{ enabled: boolean }>({ action: 'pilot_access' })
export const getAffiliateMe = () => call<AffiliateMe>({ action: 'me' })
export const getAdminOverview = () => call<AffiliateOverview>({ action: 'admin_overview' })
export const getPartnerOverview = () => call<AffiliateOverview>({ action: 'partner_overview' })
export const listPartners = () => call<{ partners: AffiliatePartner[] }>({ action: 'admin_list' })
export const savePartner = (data: { user_id: string; code: string; status: PartnerStatus }) =>
  call<{ partner: AffiliatePartner }>({ action: 'admin_upsert', ...data })
export const saveRules = (data: { partner_id: string | null; first_bps: number; repeat_bps: number; mode: CommissionMode; months: number | null }) =>
  call<unknown>({ action: 'save_rules', ...data })
export const saveSettings = (feePolicy: Record<string, unknown>) =>
  call<unknown>({ action: 'save_settings', feePolicy })
export const verifyNet = (data: { payment_id: string; currency: string; gross_minor: number; tax_minor: number; payment_fee_minor: number; fx_fee_minor: number; evidence: string }) =>
  call<unknown>({ action: 'verify_net', ...data, simulation: true })
export const createBatch = (data: { partner_id: string; currency: string; min_amount: number }) =>
  call<unknown>({ action: 'create_batch', ...data, simulation: true })
export const updateBatchStatus = (data: { batch_id: string; status: BatchStatus; receipt_reference: string }) =>
  call<unknown>({ action: 'batch_status', ...data })
export const syncPayments = () => call<unknown>({ action: 'sync_payments' })
export const reviewEvent = (data: { event_id: string; cumulative_refunded_gross_minor?: number; evidence: string }) =>
  call<unknown>({ action: 'review_event', ...data, simulation: true })
export const releaseHold = (data: { payment_id: string; evidence: string }) =>
  call<unknown>({ action: 'release_hold', ...data, simulation: true })

export const searchAffiliateUsers = (search: string) => call<{ users: AffiliateSearchUser[] }>({ action: 'admin_users', search })
export const getAffiliateBatchDetail = (batch_id: string) => call<AffiliateBatchDetail>({ action: 'batch_detail', batch_id })

export interface PilotScenario { payment_id: string; partner_id: string; occurred_at: string; simulation: true }
export const createPilotScenario = (partner_id: string, request_id: string) => call<PilotScenario>({ action: 'pilot_scenario', partner_id, request_id })
export const sendPilotEvent = (data: Record<string, unknown>) => call<unknown>({ action: 'pilot_event', ...data })
export const maturePilotScenario = (payment_id: string) => call<unknown>({ action: 'pilot_mature', payment_id })
