# WhatsFate — 紫微斗数 AI 占卜平台

[中文](#中文) | [English](#english)

---

## 中文

**WhatsFate**（[whatsfate.net](https://whatsfate.net)）是一个面向海外用户的中英双语 AI 紫微斗数占卜平台。

![TypeScript](https://img.shields.io/badge/typescript-5.3-blue.svg)
![Next.js](https://img.shields.io/badge/next.js-16-black.svg)
![Supabase](https://img.shields.io/badge/supabase-edge_functions-3ecf8e.svg)
![License](https://img.shields.io/badge/license-MIT-blue.svg)

### 功能特性

- 用户注册/登录（邮箱 + Google OAuth）
- 三维一体占卜：提问 → 动画抽卡（主星/辅星/十二宫）→ AI 解读
- 每日运势：干支历法 + AI 生成双语建议
- 积分系统 + Dodo Payments 托管支付充值
- 占卜历史记录
- 基于 pgvector 的 RAG 增强 AI 解读
- 管理后台：知识库、提示词模板、AI 配置、用户管理、案例管理

### 技术架构

```
浏览器 (whatsfate.net)
  ├── Vercel CDN ─────→ Next.js 16 App Router (React 19)
  └── Supabase Cloud ─→ Edge Functions (Deno) + PostgreSQL + Auth
```

| 层级 | 技术 | 托管 |
|------|------|------|
| 前端 | Next.js 16 App Router + React 19 + TypeScript | Vercel |
| 后端 API | Supabase Edge Functions (Deno) | Supabase Cloud |
| 数据库 | PostgreSQL + pgvector | Supabase Cloud |
| 认证 | Supabase Auth（邮箱 + OAuth） | Supabase Cloud |
| AI | DeepSeek API（OpenAI 兼容接口） | — |
| 支付 | Dodo Payments Hosted Checkout | — |

### 项目结构

```
├── nextjs/                        # Next.js 前端
│   ├── app/                       # App Router 页面
│   │   ├── page.tsx               # 首页（ISR，每日刷新）
│   │   ├── auth/                  # 登录/注册
│   │   ├── divination/            # 占卜页面（消耗 10 积分）
│   │   ├── history/               # 占卜历史
│   │   ├── daily-fortune/         # 每日运势
│   │   ├── profile/               # 个人中心
│   │   ├── recharge/              # 充值（Dodo Payments）
│   │   └── admin/                 # 管理后台
│   ├── api/                       # 前端 API 层（封装 Edge Function 调用）
│   ├── components/                # UI 组件
│   │   └── ui/                    # shadcn/ui 基础组件
│   ├── contexts/                  # AuthContext、LanguageContext
│   ├── hooks/                     # useCredits、useReferral 等
│   ├── i18n/                      # 翻译文件（zh.ts / en.ts）
│   ├── lib/
│   │   ├── cards-data.ts          # 39 主星 + 19 辅星 + 12 宫位数据
│   │   ├── supabase/              # client.ts（浏览器）/ server.ts（SSR）
│   │   └── supabase/types.ts      # 手动维护的数据库类型
│   └── project.config.ts          # 全局业务配置（根目录）
├── server/
│   └── supabase/
│       ├── schema.sql             # 完整建表 + RLS 策略
│       ├── migrations/            # 增量迁移
│       └── functions/             # 8 个 Edge Functions
│           ├── admin-auth/
│           ├── daily-almanac/
│           ├── divination-draw/
│           ├── divination-history/
│           ├── examples/
│           ├── payment-checkout/
│           ├── payment-webhook/
│           └── referral/
├── project.config.ts              # 全局业务配置（品牌、支付、AI、主题等）
├── deploy-nextjs.sh               # 一键部署脚本
└── CLAUDE.md                      # AI 编码助手指引
```

### 数据库表

| 表名 | 用途 |
|------|------|
| `profiles` | 用户信息、积分余额、语言偏好、角色 |
| `divinations` | 占卜记录（问题、牌组、AI 解读） |
| `referrals` | 邀请码与推荐关系 |
| `daily_fortunes` | 每日运势领取记录 |
| `almanac_cache` | 干支日历 + AI 运势缓存 |
| `knowledge_base` | RAG 语料库（pgvector 1536 维） |
| `prompts` | 版本化 AI 提示词模板 |
| `ai_configs` | 运行时 AI 参数（temperature 等） |
| `examples` | 首页展示案例 |
| `payment_logs` | 支付交易记录（保留历史 Paddle 数据） |
| `blessings` | 首页每日祝福语 |

所有表均启用行级安全（RLS）。管理员访问通过 `is_admin()` 函数控制。

### 本地开发

**前置要求：** Node.js ≥ 18、Supabase CLI、DeepSeek API Key

```bash
# 前端开发服务器
cd nextjs
cp .env.example .env.local   # 填入 NEXT_PUBLIC_SUPABASE_URL 和 ANON_KEY
npm install
npm run dev                   # http://localhost:3000

# TypeScript 类型检查
npx tsc --noEmit

# 本地 Edge Functions
cd server/supabase
supabase start
supabase functions serve
```

**前端环境变量** (`nextjs/.env.local`)：
```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

**Edge Functions 密钥**（通过 `supabase secrets set` 设置）：
```
DEEPSEEK_API_KEY=your-deepseek-key
ADMIN_PASSWORD=your-admin-password
DODO_PAYMENTS_ENVIRONMENT=test_mode
DODO_PAYMENTS_API_KEY=your-test-api-key
DODO_PAYMENTS_WEBHOOK_KEY=your-test-webhook-key
DODO_PRODUCT_ID_BASIC=your-test-product-id
DODO_PRODUCT_ID_BASIC_PROD=your-live-product-id
DODO_PRODUCT_ID_STANDARD=your-test-product-id
DODO_PRODUCT_ID_PREMIUM=your-test-product-id
DODO_PRODUCT_ID_ULTIMATE=your-test-product-id
DODO_PAYMENTS_RETURN_URL=https://whatsfate.net/recharge
```

### 部署

```bash
./deploy-nextjs.sh           # 仅部署前端（Vercel）
./deploy-nextjs.sh --all     # 前端 + 全部 8 个 Edge Functions
```

### 作为模板使用

本项目可作为同类 AI SaaS 平台的模板。所有业务配置集中在根目录 [`project.config.ts`](project.config.ts)：

| 配置项 | 说明 |
|--------|------|
| `app` | 应用名、域名、默认语言、客服邮箱 |
| `auth` | OAuth 提供商、邮箱验证 |
| `payment` | Dodo Payments 套餐（积分、定价、产品 ID 占位符） |
| `credits` | 单次占卜消耗、推荐奖励 |
| `ai` | 服务商、模型、API 端点、生成参数 |
| `theme` | 主色调/强调色（→ Tailwind） |
| `supabase` | 项目 Ref、存储桶 |
| `referral` | Cookie 名称与有效期 |

---

## English

**WhatsFate** ([whatsfate.net](https://whatsfate.net)) is a bilingual (Chinese/English) AI-powered Zi Wei Dou Shu (Purple Star Astrology) divination platform targeting overseas users.

### Features

- User registration / login (Email + Google OAuth)
- Core divination flow: ask question → animated card draw (Main Star / Support Star / Life Stage) → AI interpretation
- Daily fortune: Gan-Zhi almanac + AI-generated bilingual advice
- Credit system with Dodo Payments hosted checkout
- Divination history
- RAG-enhanced AI readings via pgvector similarity search
- Admin dashboard: knowledge base, prompt templates, AI config, user management, example cases

### Architecture

```
Browser (whatsfate.net)
  ├── Vercel CDN ─────→ Next.js 16 App Router (React 19)
  └── Supabase Cloud ─→ Edge Functions (Deno) + PostgreSQL + Auth
```

| Layer | Tech | Hosting |
|-------|------|---------|
| Frontend | Next.js 16 App Router + React 19 + TypeScript | Vercel |
| Backend API | Supabase Edge Functions (Deno) | Supabase Cloud |
| Database | PostgreSQL + pgvector | Supabase Cloud |
| Auth | Supabase Auth (Email + OAuth) | Supabase Cloud |
| AI | DeepSeek API (OpenAI-compatible) | — |
| Payment | Dodo Payments Hosted Checkout | — |

### Project Structure

```
├── nextjs/                        # Next.js frontend
│   ├── app/                       # App Router pages
│   │   ├── page.tsx               # Home (ISR, daily revalidation)
│   │   ├── auth/                  # Login / register
│   │   ├── divination/            # Divination (costs 10 credits)
│   │   ├── history/               # Reading history
│   │   ├── daily-fortune/         # Daily fortune
│   │   ├── profile/               # User profile
│   │   ├── recharge/              # Top-up (Dodo Payments)
│   │   └── admin/                 # Admin dashboard
│   ├── api/                       # Frontend API layer (wraps Edge Function calls)
│   ├── components/                # UI components
│   │   └── ui/                    # shadcn/ui primitives
│   ├── contexts/                  # AuthContext, LanguageContext
│   ├── hooks/                     # useCredits, useReferral, etc.
│   ├── i18n/                      # Translation files (zh.ts / en.ts)
│   └── lib/
│       ├── cards-data.ts          # 39 main stars + 19 support stars + 12 life stages
│       ├── supabase/              # client.ts (browser) / server.ts (SSR)
│       └── supabase/types.ts      # Manually-maintained DB types
├── server/
│   └── supabase/
│       ├── schema.sql             # Full schema + RLS policies
│       ├── migrations/            # Incremental migrations
│       └── functions/             # 8 Edge Functions
│           ├── admin-auth/
│           ├── daily-almanac/
│           ├── divination-draw/
│           ├── divination-history/
│           ├── examples/
│           ├── payment-checkout/
│           ├── payment-webhook/
│           └── referral/
├── project.config.ts              # Centralized business config
├── deploy-nextjs.sh               # One-click deploy script
└── CLAUDE.md                      # AI coding assistant guidance
```

### Database Schema

| Table | Purpose |
|-------|---------|
| `profiles` | User profile, credits balance, language preference, role |
| `divinations` | Stored readings (question, cards, AI interpretation) |
| `referrals` | Invite codes and referral relationships |
| `daily_fortunes` | Per-user daily fortune claim records |
| `almanac_cache` | Cached bilingual daily almanac + AI fortune |
| `knowledge_base` | RAG corpus with pgvector embeddings (1536-dim) |
| `prompts` | Versioned prompt templates for AI |
| `ai_configs` | Runtime AI parameters (temperature, max_tokens, etc.) |
| `examples` | Showcase cases for homepage |
| `payment_logs` | Provider-neutral payment records with Paddle history retained |
| `blessings` | Homepage daily blessings |

All tables enforce Row Level Security (RLS). Admin access is gated by the `is_admin()` function.

### Local Development

**Prerequisites:** Node.js ≥ 18, Supabase CLI, DeepSeek API Key

```bash
# Frontend dev server
cd nextjs
cp .env.example .env.local   # Set NEXT_PUBLIC_SUPABASE_URL and ANON_KEY
npm install
npm run dev                   # http://localhost:3000

# TypeScript check
npx tsc --noEmit

# Local Edge Functions
cd server/supabase
supabase start
supabase functions serve
```

**Frontend** (`nextjs/.env.local`):
```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

**Edge Functions** (set via `supabase secrets set`):
```
DEEPSEEK_API_KEY=your-deepseek-key
ADMIN_PASSWORD=your-admin-password
DODO_PAYMENTS_ENVIRONMENT=test_mode
DODO_PAYMENTS_API_KEY=your-test-api-key
DODO_PAYMENTS_WEBHOOK_KEY=your-test-webhook-key
DODO_PRODUCT_ID_BASIC=your-test-product-id
DODO_PRODUCT_ID_BASIC_PROD=your-live-product-id
DODO_PRODUCT_ID_STANDARD=your-test-product-id
DODO_PRODUCT_ID_PREMIUM=your-test-product-id
DODO_PRODUCT_ID_ULTIMATE=your-test-product-id
DODO_PAYMENTS_RETURN_URL=https://whatsfate.net/recharge
```

### Deployment

```bash
./deploy-nextjs.sh           # Frontend only (Vercel)
./deploy-nextjs.sh --all     # Frontend + all 8 Edge Functions
```

### Use as a Template

All business configuration is centralized in [`project.config.ts`](project.config.ts):

| Section | What it controls |
|---------|-----------------|
| `app` | Name, domain, default language, support email |
| `auth` | OAuth providers, email verification |
| `payment` | Dodo Payments plans (credits, pricing, product ID placeholders) |
| `credits` | Per-divination cost, referral reward |
| `ai` | Provider, model, API endpoint, generation parameters |
| `theme` | Primary/accent color palette names (→ Tailwind) |
| `supabase` | Project ref, storage bucket |
| `referral` | Cookie name, cookie duration |

### Security

- All sensitive config via environment variables / Supabase Secrets
- Row Level Security on every table
- Supabase Auth handles password hashing and session management
- Dodo Payments Standard Webhooks signature verification and idempotent fulfillment
- Admin routes protected by `is_admin()` role check

## License

MIT
