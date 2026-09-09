import type { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Use an anonymous, cookie-free client so the cached sitemap is always public.
  const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  const base = 'https://www.whatsfate.net'
  const entries: MetadataRoute.Sitemap = [
    { url: base },
    { url: `${base}/daily-fortune` },
    { url: `${base}/privacy` },
    { url: `${base}/terms` },
    { url: `${base}/refund` },
  ]
  const categories = new Set<string>()
  const pageSize = 1000

  // Paginate rather than silently losing articles at the Data API row limit.
  for (let offset = 0; ; ) {
    const { data, error } = await supabase
      .from('articles')
      .select('category, slug, updated_at')
      .eq('is_published', true)
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1)

    // A database outage must not replace a good sitemap with an incomplete one.
    if (error) throw error
    if (!data.length) break

    for (const article of data) {
      categories.add(article.category)
      entries.push({
        url: `${base}/knowledge/${encodeURIComponent(article.category)}/${encodeURIComponent(article.slug)}`,
        lastModified: article.updated_at,
      })
    }
    offset += data.length
  }

  return [
    ...entries,
    ...Array.from(categories).sort().map((category) => ({
      url: `${base}/knowledge/${encodeURIComponent(category)}`,
    })),
  ]
}
