#!/bin/bash
set -e

# ============================================================
# whatsfate.net 一键部署脚本
# 用法: ./deploy.sh          — 仅部署前端
#       ./deploy.sh --all    — 部署前端 + Supabase Edge Functions
# ============================================================

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
WEB_DIR="$ROOT_DIR/web"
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

if $DEPLOY_ALL; then
  command -v supabase >/dev/null 2>&1 || fail "未安装 supabase CLI，请执行: brew install supabase/tap/supabase"
fi

# ------ 前端构建 ------
step "安装前端依赖..."
cd "$WEB_DIR"
npm install --silent

step "TypeScript 检查 & 构建..."
npm run build

echo -e "${GREEN}✔ 构建成功${NC}"

# ------ 部署前端到 Vercel ------
step "部署前端到 Vercel (whatsfate.net)..."
vercel --prod --yes

echo -e "${GREEN}✔ 前端部署完成${NC}"

# ------ 可选: 部署 Edge Functions ------
if $DEPLOY_ALL; then
  step "部署 Supabase Edge Functions..."
  cd "$FUNCTIONS_DIR"

  FUNCTIONS=(admin-auth divination-draw divination-history examples payment-checkout payment-webhook)

  for fn in "${FUNCTIONS[@]}"; do
    echo -e "  部署 ${YELLOW}$fn${NC}..."
    supabase functions deploy "$fn" --no-verify-jwt
  done

  echo -e "${GREEN}✔ Edge Functions 部署完成${NC}"
fi

# ------ 完成 ------
echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  部署完成!${NC}"
echo -e "${GREEN}  站点: https://whatsfate.net${NC}"
echo -e "${GREEN}============================================${NC}"
