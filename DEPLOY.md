# whatsfate.net 部署文档

## 架构总览

```
用户浏览器
  ├── whatsfate.net          → Vercel CDN → Next.js (SSR/SSG, nextjs/)
  │     └── /api/*           → Vercel rewrite → Supabase Edge Functions
  └── *.supabase.co          → Supabase Cloud → Edge Functions + PostgreSQL + Auth
```

| 层 | 技术 | 托管 |
|----|------|------|
| 前端 | Next.js 16 + TypeScript | Vercel |
| 后端 API | Supabase Edge Functions (Deno) | Supabase Cloud |
| 数据库 | PostgreSQL + pgvector | Supabase Cloud |
| 认证 | Supabase Auth | Supabase Cloud |
| 域名 | whatsfate.net (Namecheap) | DNS → Vercel |

## 环境要求

- Node.js >= 18
- npm >= 9
- [Vercel CLI](https://vercel.com/docs/cli): `npm i -g vercel`
- [Supabase CLI](https://supabase.com/docs/guides/cli): `brew install supabase/tap/supabase`（仅部署 Edge Functions 时需要）

## 前置配置（已完成，仅供参考）

### Vercel 项目

- 项目名: `whatsfate`
- 团队: `icerebel7-ais-projects`
- Root Directory: `nextjs/`
- Framework Preset: Next.js
- Build Command: `next build`（默认）
- 环境变量: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`（已在 Vercel Dashboard 配置）

### Supabase 项目

- Project Ref: `mpcrbdljwxnpqlddhdbn`
- Region: 见 Supabase Dashboard
- Edge Functions（8 个）: `admin-auth`, `daily-almanac`, `divination-draw`, `divination-history`, `examples`, `payment-checkout`, `payment-webhook`, `referral`
- Secrets: `DEEPSEEK_API_KEY`, `ADMIN_PASSWORD`，以及下文列出的 `DODO_*` 支付配置

### DNS 配置 (Namecheap)

| Type | Host | Value |
|------|------|-------|
| A Record | @ | 76.76.21.21 |
| CNAME | www | cname.vercel-dns.com |

## 一键部署

```bash
# 仅部署 Next.js 前端
./deploy-nextjs.sh

# 部署前端 + Supabase Edge Functions（共 8 个）
./deploy-nextjs.sh --all
```

## 手动部署步骤

### 前端部署

```bash
cd nextjs
npm install
npm run build        # TypeScript 检查 + Next.js 构建
vercel --prod --yes  # 部署到 Vercel 生产环境
```

### Edge Functions 部署

```bash
cd server/supabase
supabase link --project-ref mpcrbdljwxnpqlddhdbn  # 首次需要

supabase functions deploy admin-auth --no-verify-jwt
supabase functions deploy daily-almanac --no-verify-jwt
supabase functions deploy divination-draw --no-verify-jwt
supabase functions deploy divination-history --no-verify-jwt
supabase functions deploy examples --no-verify-jwt
supabase functions deploy payment-checkout
supabase functions deploy payment-webhook --no-verify-jwt
supabase functions deploy referral --no-verify-jwt
```

### 设置 Supabase Secrets（首次或更新时）

```bash
supabase secrets set DEEPSEEK_API_KEY=your-key
supabase secrets set ADMIN_PASSWORD=your-password
supabase secrets set DODO_PAYMENTS_ENVIRONMENT=test_mode
supabase secrets set DODO_PAYMENTS_API_KEY=your-test-api-key
supabase secrets set DODO_PAYMENTS_WEBHOOK_KEY=your-test-webhook-key
supabase secrets set DODO_PRODUCT_ID_BASIC=your-test-product-id
supabase secrets set DODO_PRODUCT_ID_STANDARD=your-test-product-id
supabase secrets set DODO_PRODUCT_ID_PREMIUM=your-test-product-id
supabase secrets set DODO_PRODUCT_ID_ULTIMATE=your-test-product-id
supabase secrets set DODO_PAYMENTS_RETURN_URL=https://whatsfate.net/recharge
```

生产环境将 `DODO_PAYMENTS_ENVIRONMENT` 设为 `live_mode`，并额外设置对应的
`DODO_PAYMENTS_API_KEY_PROD`、`DODO_PAYMENTS_WEBHOOK_KEY_PROD` 和四个
`DODO_PRODUCT_ID_*_PROD`。Dodo 的测试与生产产品、密钥和 webhook 相互独立。

在 Dodo Payments Dashboard 的 Developer → Webhooks 添加
`https://mpcrbdljwxnpqlddhdbn.supabase.co/functions/v1/payment-webhook`，订阅
`payment.succeeded`、`payment.failed`、`payment.processing`、
`payment.cancelled` 和 `refund.succeeded`。

## 关键文件

| 文件 | 说明 |
|------|------|
| `nextjs/vercel.json` | API 代理 rewrite（/api/* → Supabase Edge Functions） |
| `nextjs/.env.local` | 本地开发环境变量（不提交到 Git） |
| `nextjs/.vercel/project.json` | Vercel 项目关联配置 |
| `server/supabase/config.toml` | Supabase 本地开发配置 |
| `server/supabase/schema.sql` | 数据库 Schema（含 RLS 策略） |
| `server/supabase/functions/` | Edge Functions 源码 |
| `deploy-nextjs.sh` | 一键部署脚本 |

## 常见问题

### 构建失败：TypeScript 错误
运行 `cd nextjs && npx tsc --noEmit` 查看具体错误，修复后重试。

### Vercel 部署后页面空白
检查 Vercel Dashboard → Deployments → 查看构建日志，确认环境变量 `NEXT_PUBLIC_SUPABASE_URL` 和 `NEXT_PUBLIC_SUPABASE_ANON_KEY` 已配置。

### Edge Functions 调用失败
1. 检查 `nextjs/vercel.json` 的 rewrite 目标 URL 是否包含正确的 Supabase Project Ref
2. 检查 Supabase Dashboard → Edge Functions 是否部署成功
3. 检查 Secrets 是否已设置（`supabase secrets list`）
4. 查看 Function Logs 排查错误

### DNS 未生效
```bash
dig whatsfate.net @8.8.8.8 +short   # 应返回 76.76.21.21
```
如本地缓存未刷新：`sudo dscacheutil -flushcache && sudo killall -HUP mDNSResponder`
