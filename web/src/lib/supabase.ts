import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
)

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
          updated_at?: string
        }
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
      }
      examples: {
        Row: {
          id: string
          question: string
          interpretation_summary: string
          stars: string[]
          likes: number
          display_order: number
          created_at: string
        }
        Insert: {
          question: string
          interpretation_summary: string
          stars: string[]
          likes?: number
          display_order?: number
          created_at?: string
        }
        Update: {
          question?: string
          interpretation_summary?: string
          stars?: string[]
          likes?: number
          display_order?: number
        }
      }
      payment_logs: {
        Row: {
          id: string
          user_id: string
          package_id: string
          amount: number
          credits: number
          status: string
          paddle_transaction_id: string
          created_at: string
        }
        Insert: {
          user_id: string
          package_id: string
          amount: number
          credits: number
          status: string
          paddle_transaction_id: string
          created_at?: string
        }
        Update: {
          status?: string
        }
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
      }
      ai_configs: {
        Row: {
          id: string
          key: string
          value: string
          updated_at: string
        }
        Insert: {
          key: string
          value: string
          updated_at?: string
        }
        Update: {
          value?: string
          updated_at?: string
        }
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
      }
    }
  }
}
