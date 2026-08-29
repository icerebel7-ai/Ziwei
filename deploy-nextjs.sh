#!/bin/bash
set -e

# ============================================================
# whatsfate.net Next.js 一键部署脚本
# 用法: ./deploy-nextjs.sh          — 仅部署 Next.js 前端
#       ./deploy-nextjs.sh --all    — 部署 Next.js 前端 + Supabase Edge Functions
# ============================================================

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
NEXTJS_DIR="$ROOT_DIR/nextjs"
FUNCTIONS_DIR="$ROOT_DIR/server/supabase"

DEPLOY_ALL=false
if [[ "$1" == "--all" ]]; then
  DEPLOY_ALL=true
fi

step() { echo -e "\n${GREEN}▶ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠ $1${NC}"; }
fail() { echo -e "${RED}✖ $1${NC}"; exit 1; }

# ------ 前置检查 ------
step "检查依赖工具..."

command -v vercel >/dev/null 2>&1 || fail "未安装 vercel CLI，请执行: npm i -g vercel"

# Node.js does not always inherit the macOS/system trust store. Reuse the
# standard CA bundle when available, while preserving an explicit user value.
if [ -z "${NODE_EXTRA_CA_CERTS:-}" ] && [ -r "/etc/ssl/cert.pem" ]; then
  export NODE_EXTRA_CA_CERTS="/etc/ssl/cert.pem"
  warn "Node.js 使用系统 CA 证书: $NODE_EXTRA_CA_CERTS"
fi

if $DEPLOY_ALL; then
  command -v supabase >/dev/null 2>&1 || fail "未安装 supabase CLI，请执行: brew install supabase/tap/supabase"
fi

# ------ Next.js 构建 ------
step "安装 Next.js 依赖..."
cd "$NEXTJS_DIR"
npm install --silent

step "TypeScript 检查 & 构建..."
npm run build

echo -e "${GREEN}✔ 构建成功${NC}"

# ------ 部署 Next.js 到 Vercel ------
step "部署 Next.js 到 Vercel (whatsfate.net)..."
vercel --prod --yes

echo -e "${GREEN}✔ Next.js 部署完成${NC}"

# ------ 可选: 部署 Edge Functions ------
if $DEPLOY_ALL; then
  step "部署 Supabase Edge Functions..."
  cd "$FUNCTIONS_DIR"

  # 注意: daily-almanac 和 referral 不在此列表中，需单独部署
  # supabase functions deploy daily-almanac --no-verify-jwt
  # supabase functions deploy referral --no-verify-jwt
  FUNCTIONS=(admin-auth divination-draw divination-history examples payment-checkout payment-webhook daily-almanac referral)

  for fn in "${FUNCTIONS[@]}"; do
    echo -e "  部署 ${YELLOW}$fn${NC}..."
    if [ "$fn" = "payment-checkout" ]; then
      supabase functions deploy "$fn"
    else
      supabase functions deploy "$fn" --no-verify-jwt
    fi
  done

  echo -e "${GREEN}✔ Edge Functions 部署完成${NC}"
fi

# ------ 完成 ------
echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  部署完成!${NC}"
echo -e "${GREEN}  站点: https://whatsfate.net${NC}"
echo -e "${GREEN}============================================${NC}"
