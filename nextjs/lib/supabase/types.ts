export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string
          full_name: string | null
          credits: number
          language: 'zh' | 'en'
          role: 'user' | 'admin'
          daily_fortune_claimed_at: string | null
          invite_code: string | null
          invited_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          email: string
          full_name?: string | null
          credits?: number
          language?: 'zh' | 'en'
          role?: 'user' | 'admin'
          daily_fortune_claimed_at?: string | null
          invite_code?: string | null
          invited_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          email?: string
          full_name?: string | null
          credits?: number
          language?: 'zh' | 'en'
          role?: 'user' | 'admin'
          daily_fortune_claimed_at?: string | null
          invite_code?: string | null
          invited_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      divinations: {
        Row: {
          id: string
          user_id: string
          question: string
          cards: string[]
          interpretation: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          question: string
          cards: string[]
          interpretation: string
          created_at?: string
        }
        Update: {
          question?: string
          cards?: string[]
          interpretation?: string
        }
        Relationships: []
      }
      daily_fortunes: {
        Row: {
          id: string
          user_id: string
          stars: string[]
          message: string
          claimed_at: string
        }
        Insert: {
          id?: string
          user_id: string
          stars: string[]
          message: string
          claimed_at?: string
        }
        Update: {
          stars?: string[]
          message?: string
          claimed_at?: string
        }
        Relationships: []
      }
      examples: {
        Row: {
          id: string
          locale: 'zh' | 'en'
          source_case_id: string
          pair_id: string
          domain: string
          time_horizon: string
          question: string
          interpretation_summary: string
          stars: string[]
          cards: Array<{
            role: 'main' | 'auxiliary' | 'stage'
            id: string
            position: 'upright' | 'reversed'
          }>
          likes: number
          display_order: number
          created_at: string
        }
        Insert: {
          id?: string
          locale: 'zh' | 'en'
          source_case_id: string
          pair_id: string
          domain: string
          time_horizon: string
          question: string
          interpretation_summary: string
          stars: string[]
          cards: Array<{
            role: 'main' | 'auxiliary' | 'stage'
            id: string
            position: 'upright' | 'reversed'
          }>
          likes?: number
          display_order?: number
          created_at?: string
        }
        Update: {
          locale?: 'zh' | 'en'
          source_case_id?: string
          pair_id?: string
          domain?: string
          time_horizon?: string
          question?: string
          interpretation_summary?: string
          stars?: string[]
          cards?: Array<{
            role: 'main' | 'auxiliary' | 'stage'
            id: string
            position: 'upright' | 'reversed'
          }>
          likes?: number
          display_order?: number
        }
        Relationships: []
      }
      credit_ledger: {
        Row: {
          id: string
          user_id: string
          kind: string
          created_at: string
          delta: number
          balance_after: number
          metadata: { allocations?: { lot_id: string; credits: number }[] }
        }
        Insert: never
        Update: never
        Relationships: []
      }
      payment_logs: {
        Row: {
          id: string
          user_id: string
          package_id: string
          amount: number
          credits: number
          status: string
          paddle_transaction_id: string | null
          provider: string
          provider_payment_id: string | null
          provider_checkout_session_id: string | null
          checkout_started_at: string | null
          checkout_terms_version: string | null
          checkout_terms_accepted_at: string | null
          provider_product_id: string | null
          provider_webhook_id: string | null
          currency: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          package_id: string
          amount: number
          credits: number
          status?: string
          paddle_transaction_id?: string | null
          provider?: string
          provider_payment_id?: string | null
          provider_checkout_session_id?: string | null
          checkout_started_at?: string | null
          checkout_terms_version?: string | null
          checkout_terms_accepted_at?: string | null
          provider_product_id?: string | null
          provider_webhook_id?: string | null
          currency?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          status?: string
          provider?: string
          provider_payment_id?: string | null
          provider_checkout_session_id?: string | null
          checkout_started_at?: string | null
          checkout_terms_version?: string | null
          checkout_terms_accepted_at?: string | null
          provider_product_id?: string | null
          provider_webhook_id?: string | null
          currency?: string
          updated_at?: string
        }
        Relationships: []
      }
      knowledge_base: {
        Row: {
          id: string
          title: string
          content: string
          embedding: string
          metadata: Record<string, unknown>
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          content: string
          embedding?: string
          metadata?: Record<string, unknown>
          created_at?: string
          updated_at?: string
        }
        Update: {
          title?: string
          content?: string
          embedding?: string
          metadata?: Record<string, unknown>
          updated_at?: string
        }
        Relationships: []
      }
      prompts: {
        Row: {
          id: string
          name: string
          content: string
          version: number
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          content: string
          version?: number
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          name?: string
          content?: string
          version?: number
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      ai_configs: {
        Row: {
          id: string
          key: string
          value: string
          updated_at: string
        }
        Insert: {
          id?: string
          key: string
          value: string
          updated_at?: string
        }
        Update: {
          value?: string
          updated_at?: string
        }
        Relationships: []
      }
      blessings: {
        Row: {
          id: string
          content_zh: string
          content_en: string
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          content_zh: string
          content_en: string
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          content_zh?: string
          content_en?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      referrals: {
        Row: {
          id: string
          inviter_id: string
          invitee_id: string
          credits_awarded: number
          status: 'pending' | 'completed' | 'revoked'
          completed_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          inviter_id: string
          invitee_id: string
          credits_awarded?: number
          created_at?: string
        }
        Update: {
          credits_awarded?: number
        }
        Relationships: []
      }
      almanac_cache: {
        Row: {
          id: string
          date: string
          language: string
          data: Record<string, unknown>
          created_at: string
        }
        Insert: {
          id?: string
          date: string
          language: string
          data: Record<string, unknown>
          created_at?: string
        }
        Update: {
          data?: Record<string, unknown>
        }
        Relationships: []
      }
      articles: {
        Row: {
          id: string
          category: string
          slug: string
          title_zh: string
          title_en: string
          summary_zh: string
          summary_en: string
          content_zh: string
          content_en: string
          tags: string[]
          tags_en: string[]
          is_published: boolean
          display_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          category: string
          slug: string
          title_zh: string
          title_en: string
          summary_zh?: string
          summary_en?: string
          content_zh?: string
          content_en?: string
          tags?: string[]
          tags_en?: string[]
          is_published?: boolean
          display_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          category?: string
          slug?: string
          title_zh?: string
          title_en?: string
          summary_zh?: string
          summary_en?: string
          content_zh?: string
          content_en?: string
          tags?: string[]
          tags_en?: string[]
          is_published?: boolean
          display_order?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      reconcile_order_loss: {
        Args: { p_id: string; p_total: number; p_net: number; p_policy: string; p_proof: string }
        Returns: Exclude<Database['public']['Functions']['support_order_refund']['Returns'], string[]>
      }
      support_order_refund: {
        Args: { p_payment_id: string | null; p_action: string; p_evidence: string; p_email: string }
        Returns: string[] | {
          payment_id: string; provider_id: string | null; paid_at: string | null
          environment: string; amount: number | null; currency: string | null
          credits: number; balance: number
          events: { type: string; amount_minor: number | null; currency: string | null
            occurred_at: string; resolved: boolean; conflict: boolean }[]
          source: 'site' | 'email' | null; accepted_at: string | null; intake: string | null
          status: 'pending' | 'rejected' | 'refunded' | 'partial' | 'chargeback' | null; decision: string | null; closed_at: string | null
        }
      }
      my_refund_orders: {
        Args: Record<string, never>
        Returns: {
          payment_id: string
          ordered_at: string
          credits: number
          eligible: boolean
          refund_status: 'pending' | 'rejected' | 'refunded' | 'partial' | 'chargeback' | null
        }[]
      }
      request_order_refund: {
        Args: { p_payment_id: string }
        Returns: 'pending' | 'rejected' | 'refunded'
      }
      generate_invite_code: {
        Args: { p_user_id: string }
        Returns: string
      }
      complete_referral: {
        Args: { p_invite_code: string; p_invitee_id: string }
        Returns: boolean
      }
      is_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
      get_inviter_name: {
        Args: { p_invite_code: string }
        Returns: string | null
      }
      complete_dodo_payment: {
        Args: {
          p_payment_id: string
          p_user_id: string
          p_package_id: string
          p_provider_payment_id: string
          p_provider_webhook_id: string
          p_amount: number
          p_currency: string
        }
        Returns: boolean
      }
      claim_signup_trial: {
        Args: Record<string, never>
        Returns: number
      }
      consume_credits: {
        Args: { p_user_id: string; p_amount: number; p_reference_id: string }
        Returns: number
      }
      admin_update_user_role: {
        Args: { p_user_id: string; p_role: string }
        Returns: undefined
      }
      admin_set_user_credits: {
        Args: { p_user_id: string; p_credits: number }
        Returns: undefined
      }
      affiliate_verify_net_command: {
        Args: {
          p_actor_id: string
          p_request_id: string
          p_payload: Record<string, unknown>
        }
        Returns: Record<string, unknown>
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
