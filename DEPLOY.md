# whatsfate.net 部署文档

## 架构总览

```
用户浏览器
  ├── whatsfate.net          → Vercel CDN → 静态 SPA (web/dist)
  └── *.supabase.co          → Supabase Cloud → Edge Functions + PostgreSQL + Auth
```

| 层 | 技术 | 托管 |
|----|------|------|
| 前端 | React + Vite + TypeScript | Vercel |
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

- 项目名: `web`
- 团队: `icerebel7-ais-projects`
- Root Directory: `web/`
- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- 环境变量: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`（已在 Vercel Dashboard 配置）

### Supabase 项目

- Project Ref: `mpcrbdljwxnpqlddhdbn`
- Region: 见 Supabase Dashboard
- Edge Functions（6 个）: admin-auth, divination-draw, divination-history, examples, payment-checkout, payment-webhook
- Secrets: `DEEPSEEK_API_KEY`, `ADMIN_PASSWORD`, `PADDLE_CLIENT_TOKEN`, `PADDLE_WEBHOOK_SECRET`

### DNS 配置 (Namecheap)

| Type | Host | Value |
|------|------|-------|
| A Record | @ | 76.76.21.21 |
| CNAME | www | cname.vercel-dns.com |

## 一键部署

```bash
# 仅部署前端
./deploy.sh

# 部署前端 + Supabase Edge Functions
./deploy.sh --all
```

## 手动部署步骤

### 前端部署

```bash
cd web
npm install
npm run build        # TypeScript 检查 + Vite 构建
vercel --prod --yes  # 部署到 Vercel 生产环境
```

### Edge Functions 部署

```bash
cd server/supabase
supabase link --project-ref mpcrbdljwxnpqlddhdbn  # 首次需要
supabase functions deploy admin-auth --no-verify-jwt
supabase functions deploy divination-draw --no-verify-jwt
supabase functions deploy divination-history --no-verify-jwt
supabase functions deploy examples --no-verify-jwt
supabase functions deploy payment-checkout --no-verify-jwt
supabase functions deploy payment-webhook --no-verify-jwt
```

### 设置 Supabase Secrets（首次或更新时）

```bash
supabase secrets set DEEPSEEK_API_KEY=your-key
supabase secrets set ADMIN_PASSWORD=your-password
supabase secrets set PADDLE_CLIENT_TOKEN=your-token
supabase secrets set PADDLE_WEBHOOK_SECRET=your-secret
```

## 关键文件

| 文件 | 说明 |
|------|------|
| `web/vercel.json` | Vercel SPA 路由回退配置 |
| `web/.env` | 本地开发环境变量（不提交到 Git） |
| `web/.vercel/project.json` | Vercel 项目关联配置 |
| `server/supabase/config.toml` | Supabase 本地开发配置 |
| `server/supabase/schema.sql` | 数据库 Schema（含 RLS 策略） |
| `server/supabase/functions/` | Edge Functions 源码 |
| `deploy.sh` | 一键部署脚本 |

## 常见问题

### 构建失败：TypeScript 错误
运行 `cd web && npx tsc --noEmit` 查看具体错误，修复后重试。

### Vercel 部署后页面空白
检查 Vercel Dashboard → Deployments → 查看构建日志，确认环境变量 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY` 已配置。

### 刷新子路由 404
确认 `web/vercel.json` 的 rewrites 配置存在，重新部署。

### Edge Functions 调用失败
1. 检查 Supabase Dashboard → Edge Functions 是否部署成功
2. 检查 Secrets 是否已设置（`supabase secrets list`）
3. 查看 Function Logs 排查错误

### DNS 未生效
```bash
dig whatsfate.net @8.8.8.8 +short   # 应返回 76.76.21.21
```
如本地缓存未刷新：`sudo dscacheutil -flushcache && sudo killall -HUP mDNSResponder`
