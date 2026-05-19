# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

WhatsFate (whatsfate.net) — a bilingual (Chinese/English) AI-powered Zi Wei Dou Shu (Purple Star Astrology) divination platform targeting overseas users.

## Architecture

- **Frontend**: React 18 SPA in `web/`, deployed to Vercel
- **Backend**: Supabase Edge Functions (Deno runtime) in `server/supabase/functions/`, deployed to Supabase Cloud
- **Database**: PostgreSQL with pgvector (Supabase Cloud), schema in `server/supabase/schema.sql`, incremental migrations in `server/supabase/migrations/`
- **AI**: DeepSeek API (OpenAI-compatible endpoint) for generating divination interpretations and daily fortunes
- **Auth**: Supabase Auth (Email + Google OAuth)
- **Payments**: Paddle.js for credit topup

## Common Commands

```bash
# Frontend dev server (port 3000, proxies /api to Supabase local)
cd web && npm run dev

# TypeScript check + production build
cd web && npm run build

# Run tests (watch mode)
cd web && npm test

# Run tests once
cd web && npm run test:run

# Run a single test file
cd web && npx vitest run src/test/auth.test.tsx

# Run a single test by name
cd web && npx vitest run -t "renders login form"

# Deploy frontend only
./deploy.sh

# Deploy frontend + all Edge Functions
./deploy.sh --all

# Local Supabase (requires supabase CLI)
cd server/supabase && supabase start && supabase functions serve
```

## Routes

| Path | Component | Notes |
|------|-----------|-------|
| `/` | `HomePage` | Hero, daily blessing, example cases |
| `/auth` | `AuthPage` | Email login/register + Google OAuth; OTP verification step |
| `/auth/callback` | `AuthCallbackPage` | OAuth redirect handler; routes to `/` or `/auth` |
| `/divination` | `DivinationPage` | Card draw + AI reading (costs 10 credits) |
| `/history` | `DivinationHistory` | Past readings list |
| `/daily-fortune` | `DailyFortune` | Gan-Zhi almanac + AI daily advice |
| `/profile` | `ProfilePage` | Credits, settings, referral stats |
| `/recharge` | `RechargePage` | Paddle.js payment flow |
| `/recharge/success` | `RechargePage` | Post-payment return |
| `/admin` | `AdminPage` | Admin-only; dual-gated |

## Frontend API Layer

All Edge Function calls and direct DB queries go through `web/src/api/`. Domain modules (`divination.ts`, `fortune.ts`, `admin.ts`, `payment.ts`, `referral.ts`) are re-exported from `index.ts`. Two base helpers in `client.ts`:
- `invokeFunction(name, body)` — wraps `supabase.functions.invoke`, emits a global auth-error event on 401
- `queryTable(queryFn)` — wraps raw Supabase table queries

Both return `ApiResponse<T>` (`{ data, error }`) from `types.ts`. Components should call these API modules, not `supabase.functions.invoke` directly.

## `useAuth()` API

`AuthContext` (`web/src/contexts/AuthContext.tsx`) exposes: `user`, `session`, `profile`, `loading`, `isAdmin`, `signUp`, `signIn`, `signInWithOAuth`, `signOut`, `resetPassword`, `verifyOtp`, `resendOtp`, `updateProfile`, `updateProfileLocal`, `refreshProfile`. On new profile creation it automatically binds any pending referral cookie via `authConfig.onNewUser` (`web/src/lib/auth-config.ts`).

Credits operations (`deductCredits`, `addCredits`, `credits`) are in the separate `useCredits()` hook (`web/src/hooks/useCredits.ts`), which updates both the DB and local profile state optimistically.

## Centralized Config

`project.config.ts` at repo root holds all business configuration: app name/domain, auth providers, Paddle payment plans (credits/pricing/product IDs), credit costs, AI provider settings, theme colors, Supabase project ref, and referral settings. Frontend code imports this directly.

## Key Conventions

- Path alias `@/` maps to `web/src/` (configured in vite.config.ts and tsconfig.json)
- Tailwind CSS with custom purple (`primary-*`) and amber (`accent-*`) color palette; custom component classes (`btn-primary`, `btn-accent`, `card-glass`, `card-dark`, etc.) defined in `web/src/index.css`
- UI primitives in `web/src/components/ui/` follow shadcn/ui pattern: `cva` for variants, `cn()` for class merging, `forwardRef`
- Bilingual support: all user-facing strings live in `web/src/i18n/` (split into `zh.ts` and `en.ts`; `types.ts` exports `TranslationKey`; `index.ts` re-exports all); accessed via `t('dot.path.key')` from `useLanguage()` hook. New strings must be added to BOTH language files
- Card names use separate `nameZh`/`nameEn` fields in `web/src/lib/cards-data.ts` (not the i18n system)
- Edge Functions all follow the same pattern: CORS preflight handler → Supabase client init with service role key → auth token verification → business logic. Shared utilities (CORS, auth, client init, response helpers) live in `server/supabase/functions/_shared/`
- Edge Functions are deployed with `--no-verify-jwt` (auth is handled manually inside each function)
- Database types are manually defined in `web/src/lib/supabase.ts` (not auto-generated via `supabase gen types`)
- Tests use Vitest (globals: true) + Testing Library + jsdom; setup file at `web/src/test/setup.ts`
- Toast notifications use `sonner` (not Radix toast)
- Animations use `framer-motion`; custom Tailwind animations (`float`, `glow`, `shimmer`) in tailwind.config.js

## Context Provider Hierarchy

`BrowserRouter` > `LanguageProvider` > `AuthProvider` > `App` + `Toaster` (in `web/src/main.tsx`)

## Core Data Flow

1. **Divination** (三维一体 / Three-Layer Narrative): User asks question → draws 3 cards from a three-layer system defined in `web/src/lib/cards-data.ts`:
   - Main star (主星, core personality/who) — 39 cards
   - Support star (辅星/化曜, trends/how) — 19 cards
   - Life stage (十二宫, timing/when) — 12 cards
   → `divination-draw` function fetches prompt template from `prompts` table, builds context with RAG knowledge retrieval, calls DeepSeek API → saves result to `divinations` table, deducts 10 credits
2. **Daily Fortune**: `daily-almanac` function computes Gan-Zhi calendar data via Julian Day Number algorithm → calls DeepSeek to generate bilingual daily advice → caches in `almanac_cache` table
3. **Daily Blessing**: Random bilingual blessing displayed on homepage, fetched from `blessings` table (admin-configurable), managed by `useDailyBlessing` hook
4. **Referral**: Invite code system — users get unique 8-char codes, invitees earn both parties 10 credits. Cookie-based tracking, handled by `referral` edge function and `useReferral` hook
5. **Admin**: Dual-gated access — DB-level `is_admin()` function + client-side `profile.role === 'admin'` check; manages knowledge base (RAG corpus), prompt templates, AI configs, example cases, daily fortune content, users

## Supabase Project

- Project ref: `mpcrbdljwxnpqlddhdbn`
- Edge Functions (8): `admin-auth`, `daily-almanac`, `divination-draw`, `divination-history`, `examples`, `payment-checkout`, `payment-webhook`, `referral`
- All tables use Row Level Security (RLS)
- 11 tables: `profiles`, `divinations`, `referrals`, `daily_fortunes`, `examples`, `payment_logs`, `knowledge_base`, `prompts`, `ai_configs`, `blessings`, `almanac_cache`
- Key DB functions: `is_admin()`, `handle_new_user()` (trigger), `generate_invite_code()`, `complete_referral()`

## Environment Variables

**Frontend** (`web/.env`, `VITE_` prefix):
- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Supabase anonymous/public key

**Edge Functions** (set via `supabase secrets set`):
- `DEEPSEEK_API_KEY`, `ADMIN_PASSWORD`, `PADDLE_CLIENT_TOKEN`, `PADDLE_WEBHOOK_SECRET`
- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are auto-provided by Supabase runtime

## Known Gotchas

- **`deploy.sh --all` is incomplete**: The function list in `deploy.sh` hardcodes 6 functions and is missing `daily-almanac` and `referral`. Deploy those two manually: `supabase functions deploy daily-almanac --no-verify-jwt` and `supabase functions deploy referral --no-verify-jwt`.
- **`config.toml` missing `referral` entry**: `server/supabase/config.toml` doesn't declare `[functions.referral]` with `verify_jwt = false`, so `supabase functions serve` will JWT-verify that function in local dev. Add the entry manually if testing referral locally.
- **Database types are manual**: `web/src/lib/supabase.ts` defines `Database` types by hand. After schema changes, update this file manually — do not run `supabase gen types` and overwrite it.
