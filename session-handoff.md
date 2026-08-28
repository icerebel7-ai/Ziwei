# 会话交接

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

- Dodo Test Mode 线下支付测试已由用户确认完成。
- 管理员后台新增“支付设置”标签，可切换 `test_mode` / `live_mode`。
- 环境状态存储在 `public.ai_configs` 的 `payment_environment`，当前线上值为 `test_mode`。
- `payment-checkout` 和 `payment-webhook` 已改为读取该状态并部署。
- 线上安全 smoke：未认证 checkout 401，无签名 webhook 401。
- 本地验证：TypeScript、Deno check、webhook tests 4/4、Next build、diff check 均通过。
- TODO 2026-08-29：申请 Live Mode；配置 PROD API key、webhook key、四个 PROD product IDs；注册 Live webhook；部署前端；小额真实支付、重复 webhook、退款验收后由管理员切换 Live。
- 不要在生产配置和验收完成前切换 `live_mode`。
