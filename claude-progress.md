# 项目进度

## 当前功能

- `auth-001`：完善忘记密码流程。
- 状态：进行中。

## 已验证状态

- 2026-08-29：修复线上密码重置回跳白名单；Supabase Auth `uri_allow_list` 已加入 `https://www.whatsfate.net/**`，Management API PATCH 返回 200 并回读确认。
- 2026-08-29：定位本地 Knowledge 空数据为 Node 开发进程未加载系统 CA，Supabase 查询报 `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` 后被旧代码吞成空数组；开发启动改用 Node system CA，Knowledge 查询错误不再伪装为空数据。
- 2026-08-28：忘记密码代码闭环完成；登录页可申请重置邮件，新增 `/auth/reset-password` 处理有效/无效恢复会话、新密码校验和更新。
- 2026-08-28：首次邮件验收发现 Supabase 将未放行的新回跳路径退回默认登录后首页；重置邮件已改为复用既有 `/auth/callback`，确认恢复会话后再转入 `/auth/reset-password`。
- 2026-08-29：修复改密后恢复会话仍保持登录的问题；密码更新成功后全局退出，失败时至少清除本地恢复会话，确保必须用新密码重新认证。
- 2026-08-29：密码恢复回调页与重置页改为隔离界面，不渲染全局导航栏和页脚，恢复会话期间不再暴露个人中心、积分或其他站内入口。
- 2026-08-28：`./init.sh`、`npx tsc --noEmit`、`npm run build`、`git diff --check` 通过；本地 3100 端口 `/auth?mode=login` 与 `/auth/reset-password` 均返回 200。
- 2026-08-28：`deploy-nextjs.sh` 自动加载可用的系统 CA bundle，解决 Node/Vercel CLI 的 `unable to get local issuer certificate`；Shell 语法检查通过，Node 访问 npm/Vercel API 均返回 200。
- 2026-08-28：Next.js 已部署到 Vercel Production，并绑定 `https://www.whatsfate.net`；首页、管理员页和充值页线上均返回 200。
- 2026-08-28：Dodo Test Mode 回跳地址已从本地端口恢复为 `https://www.whatsfate.net/recharge`。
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

- `auth-001` 尚需真实邮箱完成邮件接收、恢复链接、改密及新密码登录的人工验收；当前会话无可连接图形浏览器。
- `payment-001` 的 Test Mode 已完成，Live Mode 申请、密钥和真实支付/退款均依赖外部条件，状态记录为 blocked。
- 保留现有 Supabase 积分账本、四档套餐和历史 Paddle 交易。
- 新支付使用 Dodo Payments Hosted Checkout，由签名验证后的 webhook 发放积分。
- 不修改工作区中与支付迁移无关的用户改动。

## 已实现

- 登录页“忘记密码”入口复用现有 Supabase `resetPasswordForEmail`，预填已输入邮箱并展示发送状态。
- 新增双语密码重置页；恢复会话无效时拒绝提交，有效时校验密码长度与一致性后调用 `updateUser`。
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
- 使用管理员账号对线上支付设置入口进行权限与视觉验收。
- 通过人工法律审核确认支付、隐私和退款文案。
