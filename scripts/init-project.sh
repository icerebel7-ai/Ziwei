#!/bin/bash
set -e

# ============================================================
# Project Template Initialization Script
# Usage: ./scripts/init-project.sh <project-name> [domain]
#
# Examples:
#   ./scripts/init-project.sh my-tarot my-tarot.com
#   ./scripts/init-project.sh fortune-app fortune-app.io
# ============================================================

PROJECT_NAME="${1:?Usage: $0 <project-name> [domain]}"
DOMAIN="${2:-${PROJECT_NAME}.com}"

# Derive name variants
KEBAB_CASE="$PROJECT_NAME"
PASCAL_CASE=$(echo "$PROJECT_NAME" | perl -pe 's/(^|[-_])(\w)/\U$2/g')
LOWER_CASE=$(echo "$PROJECT_NAME" | tr -d '-_')
SUPPORT_EMAIL="support@${DOMAIN}"

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "================================================"
echo "  Initializing project: $PROJECT_NAME"
echo "  Domain: $DOMAIN"
echo "  PascalCase: $PASCAL_CASE"
echo "  Support email: $SUPPORT_EMAIL"
echo "================================================"
echo ""

# --- Step 1: Update project.config.ts ---
echo "▶ [1/7] Updating project.config.ts..."
sed -i '' \
  -e "s|name: 'WhatsFate'|name: '${PASCAL_CASE}'|" \
  -e "s|internalName: 'ziwei-divination'|internalName: '${KEBAB_CASE}'|" \
  -e "s|domain: 'whatsfate.net'|domain: '${DOMAIN}'|" \
  -e "s|supportEmail: 'support@ziwei-divination.com'|supportEmail: '${SUPPORT_EMAIL}'|" \
  -e "s|projectRef: 'mpcrbdljwxnpqlddhdbn'|projectRef: 'YOUR_SUPABASE_PROJECT_REF'|" \
  -e "s|cookieName: 'whatsfate_ref'|cookieName: '${LOWER_CASE}_ref'|" \
  "$ROOT_DIR/project.config.ts"

# --- Step 2: Replace package names ---
echo "▶ [2/7] Updating package.json files..."
# nextjs/package.json uses "nextjs" as name — replace with kebab project name
sed -i '' "s/\"name\": \"nextjs\"/\"name\": \"${KEBAB_CASE}-frontend\"/" "$ROOT_DIR/nextjs/package.json"
if [ -f "$ROOT_DIR/server/package.json" ]; then
  sed -i '' "s/ziwei-divination-backend/${KEBAB_CASE}-backend/" "$ROOT_DIR/server/package.json"
fi

# --- Step 3: Replace brand references across source files ---
echo "▶ [3/7] Replacing brand/domain references..."
find "$ROOT_DIR" \
  -type f \( -name "*.ts" -o -name "*.tsx" -o -name "*.js" -o -name "*.json" -o -name "*.md" -o -name "*.sh" -o -name "*.html" -o -name "*.css" -o -name "*.toml" \) \
  -not -path "*/node_modules/*" \
  -not -path "*/.git/*" \
  -not -path "*/dist/*" \
  -not -path "*/.next/*" \
  -not -path "*/.vite/*" \
  -not -path "*/scripts/init-project.sh" \
  -not -name "package-lock.json" \
  -not -name "skills-lock.json" | while read -r file; do

  if grep -q "whatsfate\|WhatsFate\|ziwei-divination\|support@ziwei-divination.com\|mpcrbdljwxnpqlddhdbn" "$file" 2>/dev/null; then
    sed -i '' \
      -e "s|https://whatsfate.net|https://${DOMAIN}|g" \
      -e "s|whatsfate\.net|${DOMAIN}|g" \
      -e "s|whatsfate_ref|${LOWER_CASE}_ref|g" \
      -e "s|WhatsFate|${PASCAL_CASE}|g" \
      -e "s|ziwei-divination|${KEBAB_CASE}|g" \
      -e "s|support@${KEBAB_CASE}\.com|${SUPPORT_EMAIL}|g" \
      -e "s|mpcrbdljwxnpqlddhdbn|YOUR_SUPABASE_PROJECT_REF|g" \
      "$file"
  fi
done

# --- Step 4: Replace Paddle product IDs with placeholders ---
echo "▶ [4/7] Replacing Paddle product IDs..."
find "$ROOT_DIR" -type f \( -name "*.ts" -o -name "*.tsx" \) \
  -not -path "*/node_modules/*" | while read -r file; do
  if grep -q "pri_01krtr" "$file" 2>/dev/null; then
    sed -i '' \
      -e "s/pri_01krtr4st3kw4tyqdj71rvkptt/YOUR_PADDLE_PRICE_ID_BASIC/g" \
      -e "s/pri_01krtr78vyftt7d0e617qf6zpk/YOUR_PADDLE_PRICE_ID_STANDARD/g" \
      -e "s/pri_01krtr7sfz0c7gb38cmjthpvyd/YOUR_PADDLE_PRICE_ID_PREMIUM/g" \
      -e "s/pri_01krtr8v89aar054sypbpdjw2p/YOUR_PADDLE_PRICE_ID_ULTIMATE/g" \
      "$file"
  fi
done

# --- Step 5: Generate .env.example files ---
echo "▶ [5/7] Generating .env.example files..."

cat > "$ROOT_DIR/nextjs/.env.example" << 'ENVEOF'
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_SUPABASE_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
ENVEOF

cat > "$ROOT_DIR/.env.example" << 'ENVEOF'
# ==============================================
# Supabase Edge Function Secrets
# Set via: supabase secrets set KEY=value
# ==============================================

# AI Provider
DEEPSEEK_API_KEY=your-deepseek-api-key

# Admin
ADMIN_PASSWORD=your-admin-password

# Paddle Payment
PADDLE_CLIENT_TOKEN=your-paddle-client-token
PADDLE_API_KEY=your-paddle-api-key
PADDLE_WEBHOOK_SECRET=your-paddle-webhook-secret

# Note: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are
# automatically provided by Supabase runtime — no need to set manually.
ENVEOF

# --- Step 6: Reset git history ---
echo "▶ [6/7] Resetting git history..."
rm -rf "$ROOT_DIR/.git"
rm -f "$ROOT_DIR/server/supabase/.temp/linked-project.json"
cd "$ROOT_DIR"
git init
git add -A
git commit -m "Initial commit: ${PASCAL_CASE} from template"

# --- Step 7: Output setup checklist ---
echo ""
echo "▶ [7/7] Done!"
echo ""
echo "================================================"
echo "  ✔ Project initialized: $PASCAL_CASE"
echo "  ✔ Domain: $DOMAIN"
echo "  ✔ Git history reset (clean initial commit)"
echo "================================================"
echo ""
echo "SETUP CHECKLIST — configure these external services:"
echo ""
echo "  1. SUPABASE"
echo "     □ Create project at supabase.com"
echo "     □ Run server/supabase/schema.sql in SQL Editor"
echo "     □ Apply migrations in server/supabase/migrations/"
echo "     □ Link: cd server/supabase && supabase link --project-ref <ref>"
echo "     □ Upload card images to Storage bucket 'cards'"
echo "     □ Update supabase.projectRef in project.config.ts"
echo "     □ Update nextjs/vercel.json rewrite URL with new project ref"
echo ""
echo "  2. ENVIRONMENT"
echo "     □ Copy nextjs/.env.example → nextjs/.env.local and fill in values"
echo "     □ Set Edge Function secrets: supabase secrets set ..."
echo ""
echo "  3. AI PROVIDER (DeepSeek)"
echo "     □ Get API key from platform.deepseek.com"
echo "     □ Or switch provider: update ai.baseUrl in project.config.ts"
echo ""
echo "  4. PAYMENTS (Paddle)"
echo "     □ Create Paddle account at paddle.com"
echo "     □ Create products/prices matching plan structure"
echo "     □ Update paddleProductId values in project.config.ts"
echo "     □ Set PADDLE_* secrets"
echo "     □ Configure webhook: https://<supabase-url>/functions/v1/payment-webhook"
echo ""
echo "  5. AUTH"
echo "     □ Enable Email provider in Supabase Auth settings"
echo "     □ Configure Google OAuth (Supabase → Auth → Providers)"
echo "     □ Set redirect URL: https://${DOMAIN}/auth/callback"
echo ""
echo "  6. DEPLOYMENT"
echo "     □ Install Vercel CLI: npm i -g vercel"
echo "     □ Link project: cd nextjs && vercel link"
echo "     □ Add custom domain in Vercel dashboard"
echo "     □ Point DNS to Vercel"
echo "     □ Deploy: ./deploy-nextjs.sh"
echo "     □ Deploy all (incl. Edge Functions): ./deploy-nextjs.sh --all"
echo ""
echo "  7. BRANDING"
echo "     □ Update i18n strings in nextjs/i18n/{zh,en}.ts"
echo "     □ Replace card images in Supabase Storage"
echo "     □ Customize colors in nextjs/app/globals.css"
echo "     □ Update homepage hero content"
echo ""
echo "Ready! Run: cd nextjs && npm install && npm run dev"
