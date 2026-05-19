import type { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://whatsfate.net'
  const today = new Date().toISOString().split('T')[0]
  return [
    { url: base, lastModified: today, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/daily-fortune`, lastModified: today, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/divination`, lastModified: today, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/auth`, lastModified: today, changeFrequency: 'yearly', priority: 0.3 },
  ]
}
