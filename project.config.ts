export const projectConfig = {
  app: {
    name: 'WhatsFate',
    internalName: 'ziwei-divination',
    domain: 'whatsfate.net',
    description: 'AI-powered cultural personality insights and self-discovery platform',
    defaultLanguage: 'zh' as 'zh' | 'en',
    supportedLanguages: ['zh', 'en'] as const,
    supportEmail: 'whatsfate@yeah.net',
  },

  auth: {
    providers: ['email', 'google', 'apple', 'facebook'] as const,
    requireEmailVerification: false,
  },

  payment: {
    provider: 'dodo' as const,
    currency: 'USD',
    plans: [
      { id: 'basic', credits: 10, price: 3.99, bonus: 0, popular: false, dodoProductId: 'DODO_PRODUCT_ID_BASIC' },
      { id: 'standard', credits: 30, price: 9.99, bonus: 0, popular: false, dodoProductId: 'DODO_PRODUCT_ID_STANDARD' },
      { id: 'premium', credits: 50, price: 15.99, bonus: 0, popular: true, dodoProductId: 'DODO_PRODUCT_ID_PREMIUM' },
      { id: 'ultimate', credits: 100, price: 31.99, bonus: 0, popular: false, dodoProductId: 'DODO_PRODUCT_ID_ULTIMATE' },
    ],
  },

  credits: {
    perDivination: 10,
    perReferral: 10,
  },

  ai: {
    provider: 'deepseek' as const,
    model: 'deepseek-chat',
    baseUrl: 'https://api.deepseek.com/chat/completions',
    defaultTemperature: 0.7,
    defaultMaxTokens: 2000,
    defaultTopP: 0.95,
  },

  theme: {
    primary: 'purple',
    accent: 'amber',
  },

  supabase: {
    projectRef: 'mpcrbdljwxnpqlddhdbn',
    storageBucket: 'cards',
  },

  referral: {
    cookieName: 'whatsfate_ref',
    cookieDays: 7,
  },
} as const

export type ProjectConfig = typeof projectConfig
