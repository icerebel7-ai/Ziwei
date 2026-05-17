# WhatsFate - Ziwei Doushu Divination Platform

A bilingual (Chinese/English) AI-powered divination platform built on Purple Star Astrology (Zi Wei Dou Shu), serving overseas users at [whatsfate.net](https://whatsfate.net).

![TypeScript](https://img.shields.io/badge/typescript-5.3-blue.svg)
![React](https://img.shields.io/badge/react-18-61dafb.svg)
![Supabase](https://img.shields.io/badge/supabase-edge_functions-3ecf8e.svg)
![License](https://img.shields.io/badge/license-MIT-blue.svg)

## Use as Template

This project can be used as a template for building similar AI-powered SaaS platforms.

### Quick Start

```bash
git clone <this-repo> my-project
cd my-project
./scripts/init-project.sh my-project my-project.com
```

The init script will:
1. Replace all brand/domain references (`WhatsFate`, `whatsfate.net`, `ziwei-divination`) with your project name
2. Update `project.config.ts` with your values
3. Replace Paddle product IDs and Supabase project ref with placeholders
4. Generate `.env.example` files for frontend and edge functions
5. Reset git history to a clean initial commit
6. Print a setup checklist for external services (Supabase, Auth, Payments, AI, Deployment)

### Configuration

All business configuration is centralized in [`project.config.ts`](project.config.ts):

| Section | What it controls |
|---------|-----------------|
| `app` | Name, domain, description, default language, support email |
| `auth` | OAuth providers, email verification |
| `payment` | Paddle plans (credits, pricing, product IDs) |
| `credits` | Per-divination cost, referral reward |
| `ai` | Provider, model, API endpoint, generation parameters |
| `theme` | Primary/accent color palette names (→ Tailwind) |
| `supabase` | Project ref, storage bucket |
| `referral` | Cookie name, cookie duration |

After running the init script, update `project.config.ts` with your actual Paddle product IDs and Supabase project ref.

---

## Architecture

```
Browser (whatsfate.net)
  ├── Vercel CDN ─────→ React SPA (web/dist)
  └── Supabase Cloud ─→ Edge Functions (Deno) + PostgreSQL + Auth
```

| Layer | Tech | Hosting |
|-------|------|---------|
| Frontend | React 18 + Vite + TypeScript | Vercel |
| Backend API | Supabase Edge Functions (Deno) | Supabase Cloud |
| Database | PostgreSQL + pgvector | Supabase Cloud |
| Auth | Supabase Auth (Email + OAuth) | Supabase Cloud |
| AI | DeepSeek API (OpenAI-compatible) | - |
| Payment | Paddle.js | - |
| Domain | whatsfate.net (Namecheap) | DNS → Vercel |

## Tech Stack

**Frontend:** React 18, Vite 5, TypeScript, Tailwind CSS, Radix UI, Framer Motion, React Router v6, React Hook Form + Zod, Supabase JS SDK

**Backend:** Supabase Edge Functions (Deno runtime), PostgreSQL with pgvector extension, DeepSeek V4 API for AI interpretations, RAG-based knowledge retrieval

**Testing:** Vitest, Testing Library

## Project Structure

```
├── web/                          # Frontend SPA
│   ├── src/
│   │   ├── App.tsx               # Router setup
│   │   ├── components/
│   │   │   ├── HomePage.tsx      # Landing page with hero + daily fortune + cases
│   │   │   ├── DailyFortune.tsx  # Daily almanac + AI fortune reading
│   │   │   ├── DivinationPage.tsx # Core divination flow
│   │   │   ├── CardDeck.tsx      # Star card drawing animation
│   │   │   ├── DivinationCard.tsx # Individual card display
│   │   │   ├── DivinationHistory.tsx
│   │   │   ├── AuthPage.tsx      # Login / Register
│   │   │   ├── ProfilePage.tsx
│   │   │   ├── RechargePage.tsx  # Paddle payment integration
│   │   │   ├── Header.tsx
│   │   │   ├── Footer.tsx
│   │   │   ├── admin/            # Admin dashboard
│   │   │   │   ├── AdminPage.tsx
│   │   │   │   ├── OverviewTab.tsx
│   │   │   │   ├── FortuneTab.tsx    # Daily fortune management
│   │   │   │   ├── KnowledgeTab.tsx  # RAG knowledge base CRUD
│   │   │   │   ├── PromptsTab.tsx    # Prompt template management
│   │   │   │   ├── CasesTab.tsx      # Example cases management
│   │   │   │   └── UsersTab.tsx      # User management
│   │   │   └── ui/              # Radix-based design system
│   │   ├── contexts/
│   │   │   ├── AuthContext.tsx   # Auth state + Supabase session
│   │   │   └── LanguageContext.tsx # i18n (zh/en)
│   │   └── lib/
│   │       ├── supabase.ts      # Supabase client init
│   │       ├── cards-data.ts    # 14 major + 6 auxiliary stars
│   │       ├── i18n.ts          # Translation strings
│   │       └── utils.ts         # cn() helper etc.
│   ├── package.json
│   ├── vite.config.ts
│   └── tailwind.config.js
├── server/
│   └── supabase/
│       ├── config.toml           # Local dev config
│       ├── schema.sql            # Full DB schema + RLS policies
│       ├── migrations/           # Incremental migrations
│       └── functions/
│           ├── daily-almanac/    # Gan-Zhi calendar + AI fortune (bilingual)
│           ├── divination-draw/  # Core: draw stars → RAG → AI interpretation
│           ├── divination-history/ # Query user's past readings
│           ├── admin-auth/       # Admin login verification
│           ├── payment-checkout/ # Paddle checkout session
│           ├── payment-webhook/  # Paddle webhook → credit topup
│           └── examples/         # Public example cases API
├── deploy.sh                     # One-click deploy script
└── DEPLOY.md                     # Deployment documentation
```

## Database Schema

| Table | Purpose |
|-------|---------|
| `profiles` | User profile, credits balance, language preference, role |
| `divinations` | Stored readings (question, cards, AI interpretation) |
| `daily_fortunes` | Per-user daily fortune claim records |
| `almanac_cache` | Cached bilingual daily almanac + AI fortune |
| `knowledge_base` | RAG corpus with pgvector embeddings (1536-dim) |
| `prompts` | Versioned prompt templates for AI |
| `ai_configs` | Runtime AI parameters (temperature, max_tokens, etc.) |
| `examples` | Showcase cases for homepage |
| `payment_logs` | Paddle transaction records |

All tables enforce Row Level Security (RLS). Admin access is gated by `is_admin()` function.

## Getting Started

### Prerequisites

- Node.js >= 18
- Supabase account
- DeepSeek API Key
- Paddle merchant account (optional, for payments)

### Local Development

```bash
# Frontend
cd web
cp .env.example .env   # Configure VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
npm install
npm run dev            # http://localhost:5173

# Database
# Run server/supabase/schema.sql in your Supabase SQL Editor

# Edge Functions (local)
cd server/supabase
supabase start
supabase functions serve
```

### Environment Variables

**Frontend (.env):**
```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

**Supabase Secrets (Edge Functions):**
```
DEEPSEEK_API_KEY=your-deepseek-key
ADMIN_PASSWORD=your-admin-password
PADDLE_CLIENT_TOKEN=your-paddle-token
PADDLE_WEBHOOK_SECRET=your-webhook-secret
```

## Deployment

One-click deploy to production:

```bash
./deploy.sh          # Frontend only (Vercel)
./deploy.sh --all    # Frontend + Edge Functions
```

See [DEPLOY.md](DEPLOY.md) for detailed deployment documentation.

## Features

- User registration / login (Email + Google OAuth)
- Core divination flow: ask question → animated card draw → AI interpretation
- Daily fortune: almanac (Gan-Zhi calendar) + AI-generated bilingual advice
- Credit system with Paddle payment integration
- Divination history
- Chinese / English bilingual UI
- Admin dashboard: knowledge base, prompt management, AI config, user management, example cases, daily fortune config
- RAG-enhanced AI readings via pgvector similarity search

## Security

- All sensitive config via environment variables / Supabase Secrets
- Row Level Security on every table
- Supabase Auth handles password hashing and session management
- Paddle webhook signature verification
- Admin routes protected by role check (`is_admin()`)

## License

MIT
