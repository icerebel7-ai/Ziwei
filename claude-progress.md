# 项目进度

## 当前功能

- `payment-001`：将 Paddle 一次性积分充值迁移到 Dodo Payments。
- 状态：进行中。

## 已验证状态

- 2026-08-28：用户确认 Dodo Test Mode 线下支付流程测试完成；BASIC 成功支付并通过签名 webhook 自动到账。
- 2026-08-28：新增管理员“支付设置”入口，可在 `test_mode` 与 `live_mode` 之间切换；线上数据库当前保持 `test_mode`。
- 2026-08-28：部署更新后的 `payment-checkout` 与 `payment-webhook`；未认证 Checkout 与无签名 webhook 均返回 401。
- 2026-08-28：`npx tsc --noEmit`、Deno check、webhook 测试 4/4、`npm run build` 与 `git diff --check` 全部通过。
- 2026-08-27：在仓库根目录执行 `./init.sh`，依赖同步及 `npx tsc --noEmit` 通过。
- 2026-08-27：`npm run build` 通过，24 个页面完成生成；仅保留仓库既有的多 lockfile 警告。
- 2026-08-27：`npx --yes deno check` 通过 `payment-checkout`、`payment-webhook` 和 Dodo webhook helper。
- 2026-08-27：`npx --yes deno test server/supabase/functions/_shared/dodo-webhook_test.ts` 通过，4/4。
- 2026-08-27：`git diff --check` 通过。

## 当前约束

- 保留现有 Supabase 积分账本、四档套餐和历史 Paddle 交易。
- 新支付使用 Dodo Payments Hosted Checkout，由签名验证后的 webhook 发放积分。
- 不修改工作区中与支付迁移无关的用户改动。

## 已实现

- 管理员可在支付设置中查看并切换沙盒/线上环境，实际状态持久化在 `ai_configs.payment_environment`。
- Checkout API、产品 ID 和 webhook 密钥统一由服务端当前环境选择；Live 配置缺失时安全失败，不回退到 Test Mode。
- Checkout 仅使用认证 JWT 中的用户身份，服务端选择环境、套餐价格和产品 ID。
- 前端跳转 Dodo Hosted Checkout，回跳只轮询内部状态，不直接发积分。
- Webhook 严格校验 Standard Webhooks 签名、时间戳、金额、币种和 metadata。
- `complete_dodo_payment` RPC 原子完成交易与积分增加，重复成功事件不会重复到账。
- 数据库保留历史 Paddle 字段，同时增加 provider-neutral 字段和唯一索引。
- 已移除 Paddle.js 依赖、前端适配器、运行时配置和公开品牌文案。

## 尚待外部验收

- TODO（2026-08-29）：申请/启用 Dodo Live Mode。
- 创建并核对四个 Live 一次性产品，配置 `DODO_PAYMENTS_API_KEY_PROD`、`DODO_PAYMENTS_WEBHOOK_KEY_PROD` 与四个 `DODO_PRODUCT_ID_*_PROD`。
- 将 Live webhook 注册到现有 endpoint，先做小额真实支付、到账、重复 webhook 与退款验证，再由管理员切换到 `live_mode`。
- 发布包含管理员支付设置入口的前端版本，并进行管理员权限与视觉验收。
- 通过人工法律审核确认支付、隐私和退款文案。
