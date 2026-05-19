export interface BaseProfile {
  id: string
  email: string
  full_name: string | null
  created_at: string
}

export interface AppProfile extends BaseProfile {
  credits: number
  language: 'zh' | 'en'
  role: 'user' | 'admin'
  daily_fortune_claimed_at: string | null
  invite_code: string | null
  invited_by: string | null
}

export type Profile = AppProfile
