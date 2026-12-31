export type PartnerStatus = 'pending' | 'active' | 'suspended' | 'terminated'
export type CommissionMode = 'first_only' | 'limited' | 'lifetime'

export interface AffiliatePartner {
  id: string
  user_id: string
  code: string
  can_share?: boolean
  status: PartnerStatus
  created_at: string
  updated_at: string
  email?: string
}

export interface AffiliateRule {
  id: string
  partner_id: string | null
  first_bps: number
  repeat_bps: number
  mode: CommissionMode
  months: number | null
  effective_at: string
}

export interface AffiliateCommission {
  id: string
  payment_id: string
  partner_id: string
  environment: string
  currency: string
  gross_minor: number | null
  tax_minor: number | null
  payment_fee_minor: number | null
  fx_fee_minor: number | null
  net_minor: number | null
  commission_minor: number | null
  reversed_minor: number
  review_version?: string
  state: 'pending_net' | 'verified' | 'held'
  paid_at: string | null
  mature_at: string | null
  rule_snapshot: Record<string, unknown>
  evidence: string | null
}

export type BatchStatus = 'draft' | 'approved' | 'submitted' | 'unknown' | 'failed' | 'paid_simulated'
export type LookupResult = 'unknown' | 'processing' | 'mismatch' | 'success' | 'not_debited'
export interface AffiliateBatch {
  can_reconcile?: boolean
  reconciliation?: { channel_id: string; receipt_id: string; verifier: string; verified_at: string } | null
  lookup_version?: number
  lookup_result?: LookupResult
  review_digest?: string
  review?: {
    creator: string
    account_version: number
    items: { ledger: string; payment: string; delta: number; evidence: string | null }[]
  }
  approved_by?: string
  return_reason?: string
  cutoff_at?: string
  arrival_evidence?: string
  minimum_minor?: number
  id: string
  partner_id: string
  currency: string
  amount_minor: number
  status: BatchStatus
  simulation: true
  receipt_reference: string | null
  created_at: string
}

export interface AffiliatePaymentJob {
  payment_id: string
  state: string
  reason_code: string | null
  attempts: number
  updated_at: string
}

export interface AffiliatePaymentFactIssue {
  id: string
  payment_id: string | null
  webhook_id: string
  state: string
  reason_code: string | null
  received_at: string
}

export interface AffiliatePolicy {
  id: string
  partner_id: string | null
  proposer: string
  reviewer: string | null
  proposed_at: string
  reviewed_at: string | null
  effective_at: string
  reason: string
  rate_bps: number
  window_hours: number
  freeze_hours: number
  cycle_days: number
  minimum_minor: number
  limit_minor: number
  payout_enabled: boolean
}

export interface AffiliateOverview {
  traffic?: { clicks: number; visitors: number; registrations: number }
  conversions?: { currency: string; buyers: number; orders: number; net_minor: number | null; commission_minor: number }[]
  membership?: { id: string; status: PartnerStatus; can_share: boolean; code: string | null }
  registration_count?: number
  verified_buyers?: number
  policies?: AffiliatePolicy[]
  current_policy?: Pick<AffiliatePolicy, 'rate_bps' | 'window_hours' | 'freeze_hours'> | null
  settings: {
    payoutsEnabled: false
    feePolicy: Record<string, unknown>
    policyStatus: 'unconfirmed'
    simulationOnly: true
  }
  payment_jobs?: AffiliatePaymentJob[]
  payment_fact_issues?: AffiliatePaymentFactIssue[]
  rules: AffiliateRule[]
  commissions: AffiliateCommission[]
  batches: AffiliateBatch[]
  events: {
    id: string
    environment: string
    webhook_id: string
    event_type: string
    provider_payment_id: string
    provider_event_id: string | null
    amount_minor: number | null
    currency: string | null
    resolved: boolean
    created_at: string
  }[]
  summary: {
    currency: string
    verified_minor: number
    pending_count: number
    eligible_minor: number
    paid_minor: number
    clawback_minor: number
    gross_minor: number
    net_minor: number
    commission_due_minor: number
    company_before_aggregate_minor: number | null
    final_company_minor: null
  }[]
}

export interface AffiliateMe {
  partner: AffiliatePartner | null
  payoutsEnabled: false
}

export interface AffiliateSearchUser {
  id: string
  email: string | null
  full_name: string | null
}

export interface AffiliateBatchDetail {
  batch: Omit<AffiliateBatch, 'amount_minor'> & { amount_minor: string }
  items: {
    ledger_id: string
    commission_id: string
    payment_id: string
    delta_minor: string
    kind: string
    currency: string
    rule_snapshot: Record<string, unknown>
  }[]
  composition_complete: boolean
}
