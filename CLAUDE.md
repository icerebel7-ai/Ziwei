# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

WhatsFate (whatsfate.net) — a bilingual (Chinese/English) AI-powered Zi Wei Dou Shu (Purple Star Astrology) divination platform targeting overseas users.

## Architecture

- **Frontend**: Next.js 16 App Router (React 19) in `nextjs/`, deployed to Vercel
- **Backend**: Supabase Edge Functions (Deno runtime) in `server/supabase/functions/`, deployed to Supabase Cloud
- **Database**: PostgreSQL with pgvector (Supabase Cloud), schema in `server/supabase/schema.sql`, incremental migrations in `server/supabase/migrations/`
- **AI**: DeepSeek API (OpenAI-compatible endpoint) for generating divination interpretations and daily fortunes
- **Auth**: Supabase Auth (Email + Google OAuth) via `@supabase/ssr`
- **Payments**: Dodo Payments hosted checkout for credit top-up

## Common Commands

```bash
# Frontend dev server
cd nextjs && npm run dev

# TypeScript check + production build
cd nextjs && npm run build

# TypeScript check only (no output files)
cd nextjs && npx tsc --noEmit

# Deploy frontend only
./deploy-nextjs.sh

# Deploy frontend + all Edge Functions (all 8 functions)
./deploy-nextjs.sh --all

# Local Supabase (requires supabase CLI)
cd server/supabase && supabase start && supabase functions serve
```

## Routes

| Path | Component | Notes |
|------|-----------|-------|
| `/` | `app/page.tsx` → `HomePageClient` | Hero, daily blessing, example cases; ISR revalidate 86400s |
| `/auth` | `app/auth/page.tsx` → `AuthPage` | Email login/register + Google OAuth; OTP verification step |
| `/auth/callback` | `app/auth/callback/page.tsx` | OAuth redirect handler |
| `/divination` | `app/divination/page.tsx` → `DivinationPage` | Card draw + AI reading (costs 10 credits) |
| `/history` | `app/history/page.tsx` → `DivinationHistory` | Past readings list |
| `/daily-fortune` | `app/daily-fortune/page.tsx` → `DailyFortuneClient` | Gan-Zhi almanac + AI daily advice |
| `/profile` | `app/profile/page.tsx` → `ProfilePage` | Credits, settings, referral stats |
| `/recharge` | `app/recharge/page.tsx` → `RechargePage` | Dodo Payments hosted checkout |
| `/admin` | `app/admin/page.tsx` | Admin-only; dual-gated |
| `/knowledge/[category]` | `app/knowledge/[category]/page.tsx` → `KnowledgeCategoryClient` | Public article listing by category |
| `/knowledge/[category]/[slug]` | `app/knowledge/[category]/[slug]/page.tsx` → `KnowledgeArticleClient` | Individual article page |

## Supabase Client Split

Because Next.js App Router has both Server and Client Components, there are two Supabase clients:
- `nextjs/lib/supabase/client.ts` — browser client (`createBrowserClient` from `@supabase/ssr`); use in Client Components and context providers
- `nextjs/lib/supabase/server.ts` — server client (`createServerClient` from `@supabase/ssr`); use in Server Components and Route Handlers; reads/writes cookies via `next/headers`

Server pages (e.g. `app/page.tsx`) import `createClient` from the server lib for SSR data fetching, then pass data to `'use client'` components.

## Frontend API Layer

All Edge Function calls and direct DB queries go through `nextjs/api/`. Domain modules (`divination.ts`, `fortune.ts`, `admin.ts`, `payment.ts`, `referral.ts`) re-exported from `index.ts`. Two base helpers in `client.ts`:
- `invokeFunction(name, body)` — wraps `supabase.functions.invoke`, emits a global auth-error event on 401
- `queryTable(queryFn)` — wraps raw Supabase table queries

Both return `ApiResponse<T>` (`{ data, error }`) from `types.ts`. Components should call these API modules, not `supabase.functions.invoke` directly.

## `useAuth()` API

`AuthContext` (`nextjs/contexts/AuthContext.tsx`) exposes: `user`, `session`, `profile`, `loading`, `isAdmin`, `signUp`, `signIn`, `signInWithOAuth`, `signOut`, `resetPassword`, `verifyOtp`, `resendOtp`, `updateProfile`, `updateProfileLocal`, `refreshProfile`. On new profile creation it automatically binds any pending referral cookie via `authConfig.onNewUser` (`nextjs/lib/auth-config.ts`).

Credits operations (`deductCredits`, `addCredits`, `credits`) are in the separate `useCredits()` hook (`nextjs/hooks/useCredits.ts`), which updates both the DB and local profile state optimistically.

Profile type is `AppProfile` from `nextjs/types/profile.ts`.

## Centralized Config

`project.config.ts` at repo root holds all business configuration: app name/domain, auth providers, Dodo payment plans (credits/pricing/product ID placeholders), credit costs, AI provider settings, theme colors, Supabase project ref, and referral settings. Runtime Dodo product IDs are server secrets.

## Key Conventions

- Path alias `@/` maps to `nextjs/` root (configured in `nextjs/tsconfig.json`)
- Tailwind CSS v4 (PostCSS plugin); custom styles in `nextjs/app/globals.css`
- UI primitives in `nextjs/components/ui/` follow shadcn/ui pattern: `cva` for variants, `cn()` for class merging, `forwardRef`
- Bilingual support: all user-facing strings live in `nextjs/i18n/` (split into `zh.ts` and `en.ts`; `types.ts` exports `TranslationKey`; `index.ts` re-exports all); accessed via `t('dot.path.key')` from `useLanguage()` hook. New strings must be added to BOTH language files
- Card names use separate `nameZh`/`nameEn` fields in `nextjs/lib/cards-data.ts` (not the i18n system)
- Edge Functions all follow the same pattern: CORS preflight handler → Supabase client init with service role key → auth token verification → business logic. Shared utilities live in `server/supabase/functions/_shared/`
- Edge Functions are deployed with `--no-verify-jwt` (auth is handled manually inside each function)
- Database types are manually defined in `nextjs/lib/supabase/types.ts` (not auto-generated via `supabase gen types`)
- Toast notifications use `sonner`
- Animations use `framer-motion`
- API routes are proxied: `vercel.json` rewrites `/api/:path*` → `https://mpcrbdljwxnpqlddhdbn.supabase.co/functions/v1/:path*`

## Context Provider Hierarchy

`LanguageProvider` > `AuthProvider` > page content (in `nextjs/app/layout.tsx`). No BrowserRouter — Next.js App Router handles navigation.

## Core Data Flow

1. **Divination** (三维一体 / Three-Layer Narrative): User asks question → draws 3 cards from a three-layer system defined in `nextjs/lib/cards-data.ts`:
   - Main star (主星, core personality/who) — 39 cards
   - Support star (辅星/化曜, trends/how) — 19 cards
   - Life stage (十二宫, timing/when) — 12 cards
   → `divination-draw` function fetches prompt template from `prompts` table, builds context with RAG knowledge retrieval, calls DeepSeek API → saves result to `divinations` table, deducts 10 credits
2. **Daily Fortune**: `daily-almanac` function computes Gan-Zhi calendar data via Julian Day Number algorithm → calls DeepSeek to generate bilingual daily advice → caches in `almanac_cache` table
3. **Daily Blessing**: Random bilingual blessing displayed on homepage, fetched from `blessings` table (admin-configurable), managed by `useDailyBlessing` hook
4. **Referral**: Invite code system — users get unique 8-char codes, invitees earn both parties 10 credits. Cookie-based tracking, handled by `referral` edge function and `useReferral` hook
5. **Admin**: Dual-gated access — DB-level `is_admin()` function + client-side `profile.role === 'admin'` check; manages knowledge base (RAG corpus), prompt templates, AI configs, example cases, daily fortune content, users, and public articles (knowledge base articles in `articles` table, served at `/knowledge/*`)

## Supabase Project

- Project ref: `mpcrbdljwxnpqlddhdbn`
- Edge Functions (8): `admin-auth`, `daily-almanac`, `divination-draw`, `divination-history`, `examples`, `payment-checkout`, `payment-webhook`, `referral`
- All tables use Row Level Security (RLS)
- 12 tables: `profiles`, `divinations`, `referrals`, `daily_fortunes`, `examples`, `payment_logs`, `knowledge_base`, `prompts`, `ai_configs`, `blessings`, `almanac_cache`, `articles`
- Key DB functions: `is_admin()`, `handle_new_user()` (trigger), `generate_invite_code()`, `complete_referral()`

## Environment Variables

**Frontend** (`nextjs/.env.local`, `NEXT_PUBLIC_` prefix):
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anonymous/public key

**Edge Functions** (set via `supabase secrets set`):
- `DEEPSEEK_API_KEY`, `ADMIN_PASSWORD`, `DODO_PAYMENTS_ENVIRONMENT`, `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PRODUCT_ID_*`
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are auto-provided by Supabase runtime

## Known Gotchas

- **`utils.ts` vs `project.config.ts` duplication**: `nextjs/lib/utils.ts` contains `CREDITS_PER_DIVINATION` and `RECHARGE_PACKAGES` constants that overlap with `project.config.ts`. `project.config.ts` is the intended single source of truth for business config; prefer it for any new references.
- **`config.toml` missing `referral` entry**: `server/supabase/config.toml` doesn't declare `[functions.referral]` with `verify_jwt = false`, so `supabase functions serve` will JWT-verify that function in local dev. Add the entry manually if testing referral locally.
- **Database types are manual**: `nextjs/lib/supabase/types.ts` defines `Database` types by hand. After schema changes, update this file manually — do not run `supabase gen types` and overwrite it.
- **Next.js 16 breaking changes**: APIs and conventions may differ from Next.js 13-15. Read `node_modules/next/dist/docs/` before writing any App Router code and heed deprecation notices.
- **Server vs Client components**: Pages that need auth state or browser APIs must use `'use client'`. Server components should import from `@/lib/supabase/server`, client components from `@/lib/supabase/client`.
