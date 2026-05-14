# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

WhatsFate (whatsfate.net) — a bilingual (Chinese/English) AI-powered Zi Wei Dou Shu (Purple Star Astrology) divination platform targeting overseas users.

## Architecture

- **Frontend**: React 18 SPA in `web/`, deployed to Vercel
- **Backend**: Supabase Edge Functions (Deno runtime) in `server/supabase/functions/`, deployed to Supabase Cloud
- **Database**: PostgreSQL with pgvector (Supabase Cloud), schema in `server/supabase/schema.sql`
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

# Deploy frontend only
./deploy.sh

# Deploy frontend + all Edge Functions
./deploy.sh --all

# Local Supabase (requires supabase CLI)
cd server/supabase && supabase start && supabase functions serve
```

## Key Conventions

- Path alias `@/` maps to `web/src/` (configured in vite.config.ts)
- All UI components use Tailwind CSS with a custom purple (`primary-*`) and amber (`accent-*`) color palette defined in `tailwind.config.js`
- Reusable UI primitives live in `web/src/components/ui/` (Radix-based)
- Bilingual support: all user-facing strings go through `web/src/lib/i18n.ts`; language state is in `LanguageContext`
- Edge Functions all follow the same pattern: CORS preflight handler, Supabase client init with service role key, auth token verification, then business logic
- Edge Functions are deployed with `--no-verify-jwt` (auth is handled manually inside each function)
- Tests use Vitest + Testing Library + jsdom; setup file at `web/src/test/setup.ts`

## Core Data Flow

1. **Divination**: User asks question → draws 3 star cards (from 20 stars defined in `web/src/lib/cards-data.ts`) → `divination-draw` function fetches prompt template from `prompts` table, builds context, calls DeepSeek API → saves result to `divinations` table, deducts credits
2. **Daily Fortune**: `daily-almanac` function computes Gan-Zhi calendar data via Julian Day Number algorithm → calls DeepSeek to generate bilingual daily advice → caches in `almanac_cache` table
3. **Admin**: Protected by `is_admin()` DB function; manages knowledge base (RAG corpus), prompt templates, AI configs, example cases, daily fortune content, users

## Supabase Project

- Project ref: `mpcrbdljwxnpqlddhdbn`
- Edge Functions (7): `admin-auth`, `daily-almanac`, `divination-draw`, `divination-history`, `examples`, `payment-checkout`, `payment-webhook`
- All tables use Row Level Security (RLS)
