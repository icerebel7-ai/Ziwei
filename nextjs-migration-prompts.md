# Next.js 迁移 Prompt 套件

> **使用方式**：按顺序执行，每条 Prompt 完成后再执行下一条。
> **目标**：在仓库根目录新建 `nextjs/` 项目，最终替换 `web/`。

---

## Prompt 1 — 初始化 Next.js 项目

```
在仓库根目录 /Users/luowei10/ziwei/Ziwei 下创建 Next.js 项目，目录名 `nextjs/`。

要求：
1. 使用 `npx create-next-app@latest nextjs --typescript --tailwind --app --no-src-dir --import-alias "@/*"` 初始化
2. 初始化完成后，安装以下依赖（与 web/ 保持一致）：
   - @supabase/supabase-js
   - @supabase/ssr（Next.js 专用 SSR 客户端）
   - framer-motion
   - lucide-react
   - sonner
   - class-variance-authority
   - clsx
   - tailwind-merge
   - @radix-ui/react-dialog
   - @radix-ui/react-dropdown-menu
   - @radix-ui/react-label
   - @radix-ui/react-slot
   - @radix-ui/react-tabs
   - @radix-ui/react-tooltip
   - @hookform/resolvers
   - react-hook-form
   - zod
   - @paddle/paddle-js

3. 将 web/tailwind.config.js 的 theme.extend 全部复制到 nextjs/tailwind.config.ts，包括：
   - colors.primary / colors.accent
   - fontFamily.sans/display/serif
   - animation float/glow/shimmer 及对应 keyframes
   - backgroundImage（gradient-radial、hero-gradient、gold-gradient、card-gradient）

4. 将 web/src/index.css 的全部自定义类（btn-primary、btn-accent、card-glass、card-dark 等）复制到 nextjs/app/globals.css 的 @layer components 中，保留 Tailwind 的三行 directives。

5. 在 nextjs/tsconfig.json 确认 paths 中 "@/*" 已指向 "./*"（create-next-app 默认配置）。

完成后输出 nextjs/package.json 的 dependencies 列表确认安装成功。
```

---

## Prompt 2 — 迁移共享工具库

```
将 web/src/lib/ 和 web/src/i18n/ 迁移到 nextjs/lib/ 和 nextjs/i18n/。

### 2.1 复制以下文件，路径保持结构：
- web/src/lib/utils.ts → nextjs/lib/utils.ts（无需修改）
- web/src/lib/cards-data.ts → nextjs/lib/cards-data.ts（无需修改）
- web/src/lib/auth-config.ts → nextjs/lib/auth-config.ts
- web/src/lib/referral.ts → nextjs/lib/referral.ts
- web/src/i18n/zh.ts → nextjs/i18n/zh.ts
- web/src/i18n/en.ts → nextjs/i18n/en.ts
- web/src/i18n/types.ts → nextjs/i18n/types.ts
- web/src/i18n/index.ts → nextjs/i18n/index.ts
- web/src/types/profile.ts → nextjs/types/profile.ts

### 2.2 创建 Supabase 客户端（Next.js App Router 需要两个客户端）：

**nextjs/lib/supabase/client.ts**（浏览器端，用于 Client Components）：
```ts
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/lib/supabase/types'

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

**nextjs/lib/supabase/server.ts**（服务端，用于 Server Components 和 Route Handlers）：
```ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/lib/supabase/types'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return cookieStore.getAll() },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {}
        },
      },
    }
  )
}
```

**nextjs/lib/supabase/types.ts**：将 web/src/lib/supabase.ts 中的 Database 类型定义完整复制过来。

### 2.3 创建 API 层：
将 web/src/api/ 整体复制到 nextjs/api/，然后做以下修改：
- **nextjs/api/client.ts**：将 `import { supabase } from '@/lib/supabase'` 改为：
  ```ts
  import { createClient } from '@/lib/supabase/client'
  const supabase = createClient()
  ```
- 其他 api/*.ts 文件无需修改，只更新导入路径中的 `@/lib/supabase` → `@/lib/supabase/client` 实例

### 2.4 创建 nextjs/.env.local：
```
NEXT_PUBLIC_SUPABASE_URL=（从 web/.env 复制 VITE_SUPABASE_URL 的值）
NEXT_PUBLIC_SUPABASE_ANON_KEY=（从 web/.env 复制 VITE_SUPABASE_ANON_KEY 的值）
```

完成后确认所有文件已创建，无 TypeScript 报错。
```

---

## Prompt 3 — 迁移 Context、Hooks 和 UI 组件

```
将 contexts、hooks、components/ui 迁移到 nextjs/，并适配 Next.js App Router。

### 3.1 UI 组件（无需修改，直接复制）：
将 web/src/components/ui/ 所有文件复制到 nextjs/components/ui/

### 3.2 Language Context：
将 web/src/contexts/LanguageContext.tsx 复制到 nextjs/contexts/LanguageContext.tsx，
在文件顶部加上 `'use client'`，其余保持不变（该 context 只用于 Client Components）。

### 3.3 Auth Context：
将 web/src/contexts/AuthContext.tsx 复制到 nextjs/contexts/AuthContext.tsx，
做以下修改：
1. 文件顶部加上 `'use client'`
2. 将所有 `import { supabase } from '@/lib/supabase'` 改为：
   ```ts
   import { createClient } from '@/lib/supabase/client'
   const supabase = createClient()
   ```
3. 如果有使用 `useNavigate`，改为 `import { useRouter } from 'next/navigation'` + `const router = useRouter()`，
   并将 `navigate('/path')` 改为 `router.push('/path')`

### 3.4 Hooks（全部加 'use client'）：
将以下 hooks 复制到 nextjs/hooks/，并在每个文件顶部加上 `'use client'`：
- web/src/hooks/useCredits.ts → nextjs/hooks/useCredits.ts
- web/src/hooks/useReferral.ts → nextjs/hooks/useReferral.ts
- web/src/hooks/useDailyBlessing.ts → nextjs/hooks/useDailyBlessing.ts

将所有 `import { supabase }` 改为 `import { createClient }` + 在函数内部调用 `createClient()`。

### 3.5 Payment lib：
将 web/src/lib/payment/ 整体复制到 nextjs/lib/payment/，顶部加 `'use client'`（只在客户端用）。

### 3.6 Root Layout（nextjs/app/layout.tsx）：
创建或替换该文件为：
```tsx
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { LanguageProvider } from '@/contexts/LanguageContext'
import { AuthProvider } from '@/contexts/AuthContext'
import { Toaster } from 'sonner'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  metadataBase: new URL('https://whatsfate.net'),
  title: { default: 'WhatsFate — Zi Wei Dou Shu AI Divination', template: '%s | WhatsFate' },
  description: 'Discover your destiny through AI-powered Zi Wei Dou Shu (Purple Star Astrology). Bilingual Chinese/English divination platform.',
  openGraph: {
    siteName: 'WhatsFate',
    type: 'website',
    locale: 'en_US',
    alternateLocale: 'zh_CN',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <LanguageProvider>
          <AuthProvider>
            {children}
            <Toaster
              position="bottom-center"
              toastOptions={{
                style: {
                  background: 'rgba(15, 15, 15, 0.95)',
                  border: '1px solid rgba(147, 51, 234, 0.3)',
                  color: '#fff',
                },
              }}
            />
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  )
}
```

### 3.7 Shared layout wrapper：
创建 nextjs/components/PageLayout.tsx（client component，包含 Header + Footer）：
将 web/src/components/Header.tsx 复制到 nextjs/components/Header.tsx，顶部加 `'use client'`，
将 `import { Link, useNavigate, useLocation } from 'react-router-dom'` 替换为：
`import Link from 'next/link'`，并用 `useRouter`/`usePathname` 替代相应 API。

完成后确认 TypeScript 无报错。
```

---

## Prompt 4 — 迁移首页和每日运势页（SSG + ISR）

```
这两个页面是 SEO 核心，用 Next.js Server Components + ISR 实现。

### 4.1 项目结构说明
- web/src/components/HomePage.tsx 是当前首页
- web/src/components/DailyFortune.tsx 是每日运势页
- 两个页面均调用 Supabase Edge Function（daily-almanac）和直接 DB 查询
- 页面使用 useLanguage() 获取语言，使用 framer-motion 动画

### 4.2 首页 nextjs/app/page.tsx
策略：Server Component 预取数据，静态生成，每24小时 revalidate。

```tsx
import { Suspense } from 'react'
import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import HomePageClient from '@/components/HomePageClient'

export const revalidate = 3600 * 24

export const metadata: Metadata = {
  title: 'WhatsFate — AI-Powered Zi Wei Dou Shu Divination',
  description: 'Unlock your destiny with AI-powered Purple Star Astrology. Free daily fortune, personalized Zi Wei Dou Shu readings in Chinese and English.',
  keywords: ['zi wei dou shu', 'purple star astrology', 'chinese astrology', 'daily fortune', 'divination'],
  alternates: {
    canonical: 'https://whatsfate.net',
    languages: { 'zh': 'https://whatsfate.net?lang=zh', 'en': 'https://whatsfate.net?lang=en' },
  },
  openGraph: {
    title: 'WhatsFate — AI Zi Wei Dou Shu',
    description: 'Your personalized destiny reading powered by ancient Chinese astrology and modern AI.',
    url: 'https://whatsfate.net',
  },
}

async function getHomeData() {
  const supabase = await createClient()
  const [examplesRes, blessingsRes] = await Promise.all([
    supabase.from('examples').select('*').order('display_order', { ascending: true }).limit(6),
    supabase.from('blessings').select('content_zh, content_en').eq('is_active', true),
  ])
  return {
    examples: examplesRes.data ?? [],
    blessings: blessingsRes.data ?? [],
  }
}

export default async function HomePage() {
  const { examples, blessings } = await getHomeData()
  return <HomePageClient examples={examples} blessings={blessings} />
}
```

创建 nextjs/components/HomePageClient.tsx：
- 将 web/src/components/HomePage.tsx 的内容整体复制过来
- 顶部加 `'use client'`
- 改为接收 `{ examples, blessings }` 作为 props（不再在组件内 fetch）
- 将 `import { Link } from 'react-router-dom'` → `import Link from 'next/link'`
- 将 `useNavigate` → `useRouter` from `next/navigation`
- 保持所有动画、样式、逻辑不变

### 4.3 每日运势页 nextjs/app/daily-fortune/page.tsx
策略：Server Component 预取当天运势，ISR 每小时刷新。

```tsx
import type { Metadata } from 'next'
import DailyFortuneClient from '@/components/DailyFortuneClient'

export const revalidate = 3600

export async function generateMetadata(): Promise<Metadata> {
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  return {
    title: `Daily Zi Wei Dou Shu Fortune — ${today}`,
    description: `Today's Gan-Zhi almanac and AI-powered Zi Wei Dou Shu fortune reading for ${today}. Discover auspicious activities, wealth direction, and daily guidance.`,
    keywords: ['daily fortune', 'zi wei dou shu today', 'gan zhi calendar', 'chinese almanac', 'daily horoscope'],
    alternates: {
      canonical: 'https://whatsfate.net/daily-fortune',
      languages: {
        'zh': 'https://whatsfate.net/daily-fortune?lang=zh',
        'en': 'https://whatsfate.net/daily-fortune?lang=en',
      },
    },
    openGraph: {
      title: `Daily Fortune — ${today} | WhatsFate`,
      description: `Your Zi Wei Dou Shu daily reading for ${today}`,
      url: 'https://whatsfate.net/daily-fortune',
    },
  }
}

export default function DailyFortunePage() {
  return <DailyFortuneClient />
}
```

创建 nextjs/components/DailyFortuneClient.tsx：
- 将 web/src/components/DailyFortune.tsx 的内容整体复制过来
- 顶部加 `'use client'`
- 将 `useNavigate` → `useRouter` from `next/navigation`
- 将 `import { Link } from 'react-router-dom'` → `import Link from 'next/link'`
- 保持所有 API 调用、样式、动画不变

### 4.4 JSON-LD 结构化数据
在 nextjs/app/daily-fortune/page.tsx 的 return 中加入：
```tsx
<>
  <script
    type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Article",
      "headline": `Daily Zi Wei Dou Shu Fortune — ${today}`,
      "datePublished": new Date().toISOString().split('T')[0],
      "publisher": { "@type": "Organization", "name": "WhatsFate", "url": "https://whatsfate.net" }
    })}}
  />
  <DailyFortuneClient />
</>
```

完成后运行 `cd nextjs && npm run build` 确认首页和 daily-fortune 页面可以静态构建。
```

---

## Prompt 5 — 迁移其余客户端页面

```
将剩余页面迁移到 nextjs/app/ 下，均为 Client Components（不需要 SEO）。

### 页面列表
| 路由 | 源文件 | 目标 |
|------|--------|------|
| /auth | AuthPage.tsx | nextjs/app/auth/page.tsx |
| /auth/callback | App.tsx 内嵌 | nextjs/app/auth/callback/page.tsx |
| /divination | DivinationPage.tsx | nextjs/app/divination/page.tsx |
| /history | DivinationHistory.tsx | nextjs/app/history/page.tsx |
| /profile | ProfilePage.tsx | nextjs/app/profile/page.tsx |
| /recharge | RechargePage.tsx | nextjs/app/recharge/page.tsx |
| /recharge/success | RechargePage.tsx | nextjs/app/recharge/success/page.tsx |
| /admin | AdminPage.tsx | nextjs/app/admin/page.tsx |

### 各 app/xxx/page.tsx 的统一模板
```tsx
'use client'
import ComponentName from '@/components/ComponentName'
export default function XxxPage() {
  return <ComponentName />
}
```

### 组件迁移规则（以下操作对所有组件执行）：
1. 将 web/src/components/xxx.tsx 复制到 nextjs/components/xxx.tsx
2. 顶部加 `'use client'`
3. 替换 react-router-dom 导入：
   - `import { Link } from 'react-router-dom'` → `import Link from 'next/link'`
   - `import { useNavigate } from 'react-router-dom'` → `import { useRouter } from 'next/navigation'`
   - `import { useLocation } from 'react-router-dom'` → `import { usePathname } from 'next/navigation'`
   - `navigate('/path')` → `router.push('/path')`
   - `navigate(-1)` → `router.back()`
   - `location.pathname` → `pathname`（来自 usePathname()）
4. 将所有 supabase 直接引用改为 `createClient()` from `@/lib/supabase/client`

### /auth/callback 特殊处理
创建 nextjs/app/auth/callback/page.tsx：
```tsx
'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export default function AuthCallbackPage() {
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      router.replace(user ? '/' : '/auth')
    })
  }, [])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary-500 border-t-transparent" />
    </div>
  )
}
```

### Admin 组件
将 web/src/components/admin/ 整体复制到 nextjs/components/admin/，
每个文件顶部加 `'use client'`，替换 router/supabase 导入。

### 共享 Header / Footer
已在 Prompt 3 中迁移了 Header.tsx。
在每个 page.tsx 外层使用 nextjs/components/PageLayout.tsx 包裹（若需要 header），
或直接在 app/layout.tsx 加入 Header，确保所有页面都有导航栏。

完成后运行 `npm run build`，确认无编译错误。
```

---

## Prompt 6 — Sitemap、Robots 和 Vercel 部署配置

```
添加 SEO 必备文件并配置 Vercel 部署。

### 6.1 自动 Sitemap（nextjs/app/sitemap.ts）：
```ts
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
```

### 6.2 Robots（nextjs/app/robots.ts）：
```ts
import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: ['/admin', '/profile', '/history', '/recharge'] }
    ],
    sitemap: 'https://whatsfate.net/sitemap.xml',
  }
}
```

### 6.3 Vercel 配置（nextjs/vercel.json）：
```json
{
  "framework": "nextjs",
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://mpcrbdljwxnpqlddhdbn.supabase.co/functions/v1/:path*" }
  ]
}
```

### 6.4 Vercel 环境变量
在 Vercel Dashboard 的 nextjs/ 项目中设置：
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_ANON_KEY

### 6.5 package.json 脚本（确认 nextjs/package.json 包含）：
```json
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start"
}
```

### 6.6 最终验证
在 nextjs/ 目录执行：
```bash
npm run build
```
确认输出中：
- `/` 标注为 ○ Static 或 ◐ ISR
- `/daily-fortune` 标注为 ◐ ISR
- `/divination`、`/history`、`/profile` 标注为 ƒ Dynamic（Client）

构建成功后即可在 Vercel 创建新项目，Root Directory 设为 `nextjs/`，完成部署。
```

---

## 快速参考：依赖替换对照表

| 旧（Vite / react-router-dom） | 新（Next.js App Router） |
|-------------------------------|--------------------------|
| `import { Link } from 'react-router-dom'` | `import Link from 'next/link'` |
| `import { useNavigate }` | `import { useRouter } from 'next/navigation'` |
| `navigate('/path')` | `router.push('/path')` |
| `import { useLocation }` | `import { usePathname } from 'next/navigation'` |
| `import { supabase } from '@/lib/supabase'` | `import { createClient } from '@/lib/supabase/client'` |
| `VITE_SUPABASE_URL` | `NEXT_PUBLIC_SUPABASE_URL` |
| `VITE_SUPABASE_ANON_KEY` | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `window.location.href` | `usePathname()` + `useSearchParams()` |
| `<BrowserRouter>` | 无需（App Router 内置） |
