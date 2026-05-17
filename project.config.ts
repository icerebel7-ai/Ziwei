export const projectConfig = {
  app: {
    name: 'WhatsFate',
    internalName: 'ziwei-divination',
    domain: 'whatsfate.net',
    description: 'AI-powered Zi Wei Dou Shu (Purple Star Astrology) divination platform',
    defaultLanguage: 'zh' as 'zh' | 'en',
    supportedLanguages: ['zh', 'en'] as const,
    supportEmail: 'support@ziwei-divination.com',
  },

  auth: {
    providers: ['email', 'google', 'apple', 'facebook'] as const,
    requireEmailVerification: false,
  },

  payment: {
    provider: 'paddle' as const,
    currency: 'USD',
    plans: [
      { id: 'basic', credits: 10, price: 3.99, bonus: 0, popular: false, paddleProductId: 'pri_01krtr4st3kw4tyqdj71rvkptt' },
      { id: 'standard', credits: 30, price: 9.99, bonus: 0, popular: false, paddleProductId: 'pri_01krtr78vyftt7d0e617qf6zpk' },
      { id: 'premium', credits: 50, price: 15.99, bonus: 0, popular: true, paddleProductId: 'pri_01krtr7sfz0c7gb38cmjthpvyd' },
      { id: 'ultimate', credits: 100, price: 31.99, bonus: 0, popular: false, paddleProductId: 'pri_01krtr8v89aar054sypbpdjw2p' },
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
