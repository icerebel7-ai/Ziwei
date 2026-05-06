import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: string | Date, locale: string = 'zh'): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

export function formatDateTime(date: string | Date, locale: string = 'zh'): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatRelativeTime(date: string | Date, locale: string = 'zh'): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  const diffMin = Math.floor(diffSec / 60)
  const diffHour = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHour / 24)

  if (locale === 'zh') {
    if (diffSec < 60) return '刚刚'
    if (diffMin < 60) return `${diffMin}分钟前`
    if (diffHour < 24) return `${diffHour}小时前`
    if (diffDay < 7) return `${diffDay}天前`
    return formatDate(d, locale)
  } else {
    if (diffSec < 60) return 'just now'
    if (diffMin < 60) return `${diffMin} minutes ago`
    if (diffHour < 24) return `${diffHour} hours ago`
    if (diffDay < 7) return `${diffDay} days ago`
    return formatDate(d, locale)
  }
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength) + '...'
}

export function debounce<T extends (...args: Parameters<T>) => ReturnType<T>>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null
  
  return function (this: ThisParameterType<T>, ...args: Parameters<T>) {
    if (timeoutId) {
      clearTimeout(timeoutId)
    }
    timeoutId = setTimeout(() => {
      func.apply(this, args)
    }, wait)
  }
}

export function generateId(): string {
  return Math.random().toString(36).substring(2) + Date.now().toString(36)
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export const CREDITS_PER_DIVINATION = 10

export const RECHARGE_PACKAGES = [
  {
    id: 'basic',
    credits: 100,
    price: 9.99,
    label: { zh: '基础版', en: 'Basic' },
    bonus: 0,
    popular: false,
    paddleProductId: 'pri_basic',
  },
  {
    id: 'standard',
    credits: 300,
    price: 24.99,
    label: { zh: '标准版', en: 'Standard' },
    bonus: 0,
    popular: true,
    paddleProductId: 'pri_standard',
  },
  {
    id: 'premium',
    credits: 600,
    price: 49.99,
    label: { zh: '高级版', en: 'Premium' },
    bonus: 50,
    popular: false,
    paddleProductId: 'pri_premium',
  },
  {
    id: 'ultimate',
    credits: 1200,
    price: 89.99,
    label: { zh: '终极版', en: 'Ultimate' },
    bonus: 200,
    popular: false,
    paddleProductId: 'pri_ultimate',
  },
]

export const SOCIAL_PROVIDERS = [
  { id: 'google', name: 'Google', icon: '🔍' },
  { id: 'apple', name: 'Apple', icon: '🍎' },
  { id: 'facebook', name: 'Facebook', icon: '📘' },
]
