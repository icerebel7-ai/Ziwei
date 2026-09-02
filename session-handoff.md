# 会话交接

## 2026-09-01 Dodo Live 小额验收

- Dodo 审核已通过，Live API Key、webhook key、四个正式产品 ID 和 Live webhook 均已配置。
- 正式产品 ID：BASIC `pdt_0NmarR2BGFdROKx0XqYjR`、STANDARD `pdt_0NmarVSTesKE78qis6eGM`、PREMIUM `pdt_0Nmara0qCn8cdW51ssPPX`、ULTIMATE `pdt_0NmareGPnoekNNfzyk2An`。
- 临时 Live 商品：`pdt_0Nmb33Tux3u9tBMs4r6SC`。首次 USD 0.01 Checkout 被最低金额限制拒绝且未扣款；本地订单 `fc8edfe1-cb57-48f6-a7fa-391d91adfdbe` 已标记 failed。根据 Live Checkout 实测限制，商品与代码最终改为 CNY 4.00。临时白名单存在期间所有 Live Checkout 只允许用户 UUID `84b8b0b9-e6a3-4fbe-9dcb-1c4193b9f009`。
- Live 真实支付已成功：订单 `d72f264f-e7d6-4188-81a6-f624e555b133`，CNY 4.00，provider payment `pay_0NmdBv0JSd2jad3ZNOnMg`，webhook `msg_3Ii5A1zgAoQFf9GbpXn7JEtpp7J`，积分 2110 → 2111。
- 两次 USD 0.50 与更早 USD 0.01 的未完成本地记录均已标记 failed，当前 live_test 记录为 1 completed、0 pending、4 failed。
- 临时前后端入口、`dodo-live-test.ts` 及测试、`DODO_PRODUCT_ID_LIVE_TEST_PROD` 和 `DODO_LIVE_TEST_USER_ID` 已删除；正式 Checkout/Webhook/前端重新部署。
- 当前线上为 `live_mode`；充值页 200，未认证 checkout 401。下一步在 Dodo Dashboard 归档临时商品；如做退款验收，注意 `refund.succeeded` 当前不会自动冲正积分。

## 当前已验证

- 现在明确可用的部分：Dodo Hosted Checkout 创建逻辑、认证用户绑定、回跳状态轮询、Standard Webhooks 验签、原子且幂等的积分到账数据库 RPC。
- 这轮实际跑过的验证：`./init.sh`；`npm run build`；Deno check；Deno webhook 单元测试 4/4；`git diff --check`。

## 本轮改动

- 新增了哪些代码或行为：Paddle 已从新交易流程移除；新交易使用 Dodo Checkout Session；支付成功仅由验证后的 `payment.succeeded` webhook 入账；回跳页不再乐观增加积分。
- 基础设施或 harness 发生了哪些变化：新增 `20260827_dodo_payments.sql`、`complete_dodo_payment` RPC、Dodo webhook 验签 helper 及 4 个 Deno 测试；`payment-checkout` 开启 JWT 验证。

## 仍损坏或未验证

- 已知缺陷：尚未配置真实 Dodo 产品 ID、API Key 或 Webhook Key，不能在当前环境发起真实 Checkout。
- 未验证路径：Dodo Test Mode 成功/失败付款、Dashboard webhook 投递和重放、生产模式配置。
- 下一轮会话需要注意的风险：必须先应用数据库 migration，再部署函数；Dodo 金额以 USD 最小货币单位与本地价格核对；法律文案需要人工审核。

## 下一步最佳动作

- 最高优先级未完成功能：`payment-001` 的 Dodo Test Mode 端到端验收。
- 为什么它是下一步：本地实现已验证，剩余工作依赖 Dodo Dashboard 和已连接的 Supabase 环境。
- 什么结果才算 passing：成功付款只增加一次积分；重放 webhook 不重复到账；失败/取消付款不加积分；数据库和前端状态一致。
- 这一步中哪些东西不要动：不要删除历史 `paddle_transaction_id` 数据；不要把客户端回跳当作支付成功；不要将密钥放入前端或仓库。

## 命令

- 启动命令：`./init.sh`，然后按提示在 `nextjs/` 运行 `npm run dev`。
- 验证命令：`cd nextjs && npx tsc --noEmit && npm run build`。
- 定向调试命令：`npx --yes deno check server/supabase/functions/payment-checkout/index.ts server/supabase/functions/payment-webhook/index.ts`；`npx --yes deno test server/supabase/functions/_shared/dodo-webhook_test.ts`。
# 2026-08-28 Dodo Payments 沙盒收尾

- `deploy-nextjs.sh` 已加入安全的系统 CA 自动配置；保留用户显式设置，不使用 `NODE_TLS_REJECT_UNAUTHORIZED=0`。
- Next.js 已部署到 Vercel Production：`https://www.whatsfate.net`。
- 线上 smoke：`/`、`/admin`、`/recharge` 均返回 200；裸域名正确 307 到 `www`。
- Dodo Test Mode return URL 已恢复为 `https://www.whatsfate.net/recharge`。
- Dodo Test Mode 线下支付测试已由用户确认完成。
- 管理员后台新增“支付设置”标签，可切换 `test_mode` / `live_mode`。
- 环境状态存储在 `public.ai_configs` 的 `payment_environment`，当前线上值为 `test_mode`。

# 2026-08-28 忘记密码流程

- 2026-08-29 线上邮件回跳根因确认：从 `www.whatsfate.net` 发起时生成 www callback，但 Supabase 白名单原先只有裸域名，因此回退到 Site URL；现已追加 `https://www.whatsfate.net/**` 并回读验证。
- 当前唯一进行中功能为 `auth-001`；`payment-001` 因 Live Mode 外部条件改记为 blocked。
- 登录页忘记密码入口已接通 `resetPasswordForEmail`；邮件先回跳既有 `/auth/callback?redirect=/auth/reset-password`，再进入改密页，避免新增路径未在 Supabase 白名单时退回默认首页。
- 新页面验证恢复会话，支持双语新密码/确认密码校验、`updateUser` 更新及无效链接提示。
- 改密成功后调用 Supabase global sign-out 撤销刷新令牌并清除恢复会话；若全局退出失败，仍执行 local sign-out，避免登录页沿用恢复会话。
- `/auth/callback` 与 `/auth/reset-password` 隐藏 Header/Footer，恢复会话只呈现改密流程，不暴露普通登录态导航入口。
- 已通过初始化、TypeScript、生产构建、diff check 和 3100 端口两条路由 HTTP 200 smoke。
- 下一步：用真实邮箱完成邮件接收、点击恢复链接、改密、新密码登录；通过后将 `auth-001` 标记为 passing。

# 2026-08-29 本地 Knowledge 空数据

- 根因：本地 Node 23 开发进程访问 Supabase 时未加载 macOS 系统 CA，报 `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`；文章查询此前忽略 error，页面误显示为空。
- `npm run dev` 在用户未显式配置时加载 `/etc/ssl/cert.pem`，与已验证的部署脚本方案一致；用户指定的 `npm run dev -- --webpack -p 3100` 参数保持兼容。
- Knowledge 列表、正文、元数据和相关文章查询现在会记录并抛出真实 Supabase 错误，不再缓存为空列表或错误 404。
- `payment-checkout` 和 `payment-webhook` 已改为读取该状态并部署。
- 线上安全 smoke：未认证 checkout 401，无签名 webhook 401。
- 本地验证：TypeScript、Deno check、webhook tests 4/4、Next build、diff check 均通过。
- TODO 2026-08-29：申请 Live Mode；配置 PROD API key、webhook key、四个 PROD product IDs；注册 Live webhook；部署前端；小额真实支付、重复 webhook、退款验收后由管理员切换 Live。
- 不要在生产配置和验收完成前切换 `live_mode`。
