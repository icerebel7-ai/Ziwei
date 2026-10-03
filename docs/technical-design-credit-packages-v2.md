# 积分套餐与退款治理技术方案

# 2026-10-03 规则修订

注册体验积分已取消。`claim_signup_trial` 不再供应用或认证角色调用；历史批次和流水保留。下文关于新用户积分发放的技术设计为历史方案。

依据：[PRD](./prd-credit-packages-v2.md)

状态：已评审，分阶段实施

日期：2026-09-01

## 1. 现状与设计原则

当前 `profiles.credits` 是唯一余额，支付成功直接加余额；占卜 Edge Function 与前端均存在扣减路径，且用户的 profile UPDATE 权限可覆盖敏感字段。退款事件只确认，不冲正。设计采用“聚合余额 + 来源批次 + 不可变流水”：`profiles.credits` 保留为快速读取缓存，所有写入在数据库事务内同时更新批次与流水。

关键原则：服务端权威、金额不信客户端、行级锁防并发、业务键幂等、历史数据不臆测、应用可回滚而财务记录只前进。

## 2. 数据模型

### `credit_lots`

- `id uuid PK`，`user_id uuid FK profiles`
- `source_kind`: `purchase/signup_trial/referral_reward/legacy/admin_adjustment/service_compensation`
- `payment_id uuid NULL FK payment_logs`，购买批次唯一
- `original_credits int > 0`
- `available_credits int >= 0`
- `refundable_credits int >= 0` 且不大于 available/original
- `status`: `active/refund_pending/refunded/reconciliation_required`
- `idempotency_key text UNIQUE`，时间戳

索引：`(user_id,status,created_at,id)` 供 FIFO 消费；`payment_id` 唯一非空索引。RLS 下用户只读自己的行，写权限仅 service role。

### `credit_ledger`

- `id uuid PK`，`user_id`、`lot_id`
- `kind`: `grant/consume/freeze/unfreeze/refund/admin_adjustment`
- `delta int`（发放为正，消费/退款为负；冻结为 0）
- `balance_after int >= 0`
- `reference_type/reference_id`、`idempotency_key text UNIQUE`、`metadata jsonb`
- `created_at`

只追加不更新/删除。用户只读自己，服务端写。

### `payment_refunds`

- 关联内部 payment、Dodo payment/refund/webhook ID
- `amount numeric(10,2)`、`currency char(3)`、`credits_reversed`
- 状态 `processing/succeeded/failed/manual_review/reconciliation_required`
- provider refund ID 唯一、webhook ID 唯一、时间戳和错误原因

## 3. 数据库函数与权限

### 支付完成

扩展 `complete_dodo_payment`：锁定 pending payment；核验 user/package/amount/currency/provider payment；改 completed；创建唯一 purchase lot；增加 profile 汇总；追加 grant ledger。任一步失败全部回滚。重复事件返回已处理且不增加余额。

### 消费与保存

新增 service-role-only `save_divination_and_consume(...)`：锁 profile，检查总余额，锁定 active lots；按 purchase FIFO 后 non-purchase FIFO 分摊 10；写 divination、更新 lots/profile、追加每批次 consume ledger。调用方传 UUID request ID 作为幂等键。AI 生成成功后调用该事务；事务失败不展示结果。

移除 `DivinationPage` 的 `deductCredits`，删除客户端 `useCredits` 增减方法。前端只刷新余额。收紧 profile RLS/列权限，客户端只允许经窄 RPC 更新可编辑资料；`credits`、`role` 不可直写。

### 注册体验

由于 Auth trigger 发生在邮箱确认之前，`handle_new_user` 只安全创建 profile；新增认证后的服务端 `grant_signup_trial` 路径检查 `email_confirmed_at`，以 `signup-trial:<user_id>` 唯一键创建 lot/ledger并加 10。历史用户不 backfill。

### 退款

客服发起前调用 `prepare_payment_refund(payment_id)`：锁 payment/lot/profile，仅当购买小于等于 14 天、lot 完全未消费且 active 时，把 lot 置 `refund_pending` 并从可消费范围冻结。

`complete_dodo_refund` 通过 provider payment ID 找内部订单，不信 webhook metadata。校验整单金额/币种；成功时锁行、扣 profile 与 lot、写 refund ledger 和记录；重复事件无操作。失败时解冻。Dashboard 外部退款导致批次已消费或余额不足时写 `reconciliation_required`，不产生负数并返回 200 防止无效重试风暴，同时输出结构化告警。

所有 `SECURITY DEFINER` 固定 `SET search_path = public`，撤销 PUBLIC/anon/authenticated，授 service_role；面向用户的只读 RPC 使用 `auth.uid()` 校验。新表启 RLS。

## 4. 历史兼容

迁移时对每个正余额 profile 建一条不可退款 legacy lot，数量等于当前余额；不从历史支付记录反推来源。迁移后校验每个用户 `sum(active/refund_pending lot available)=profiles.credits`。旧 payment/package ID 保留查询能力，但 Checkout 白名单不再接受 basic。

邀请奖励与管理员调整必须在切换窗口后迁入对应原子服务端函数；在它们完成前不能撤掉所有旧余额写路径。迁移为前向兼容，不在回滚时 drop 表。

## 5. 应用改动

- `payment-checkout`: 仅 `basic/standard/premium/ultimate`，数值 10/$3.99、30/$9.99、60/$18.99、120/$31.99；Test/Live 商品分别使用现有环境后缀，缺配置安全失败。
- `payment-webhook`: payment success 调新版 RPC；refund success 做严格对账。未确认的 Dodo 事件名或 payload 字段不凭猜测实现，先保存 fixture 并按官方当前文档/真实 Test webhook 固化。
- `divination-draw`: 删除 read-modify-write，改用事务 RPC；只保存一次 divination。
- `RechargePage`: 四档响应式卡片、推荐/最划算、单次价格、可恢复支付状态。
- i18n/legal/Profile：统一中英文；退款政策改为 14 天内整包完全未使用；购买状态可查询。

## 6. 安全与一致性

- Checkout 使用认证 user，服务端决定商品/金额/币种/积分。
- webhook 原始 body 验签；payment/refund IDs 和 webhook IDs 建唯一约束。
- 所有余额事务先锁 profile，再按固定 `(created_at,id)` 顺序锁 lots，避免死锁。
- 使用数据库约束保证 `0 <= refundable <= available <= original`。
- `profiles.credits` 必须等于可用批次总和；每日/上线后运行只读对账查询。
- 日志不包含 API key、webhook secret 或支付敏感数据。

## 7. 测试方案

数据库：新用户仅发一次、历史余额不变、并发消费不超扣、跨批次 paid FIFO、同 request ID 不双扣、支付 webhook 重放只发一次、匿名/登录用户不可写敏感表、整包退款冻结/成功/失败/重复/乱序、异常余额进入人工审核。

应用：四档中英文数值、未知套餐 400、客户端伪造字段无效、支付回跳先于/晚于 webhook、延迟可重试、URL 终态清理、375/768/1280 布局和键盘焦点。

命令：`./init.sh`、`npx tsc --noEmit`、`npm run build`、Deno check/test、迁移验证、`git diff --check`。外部验收：Test 四档各一笔支付与一笔整单退款；Live 先管理员白名单最低档一笔。

## 8. 部署与回滚

1. 创建 Dodo Test/Live 四个商品并准备八个 ID。
2. 进入短维护窗，暂停 Checkout/占卜。
3. 应用向后兼容数据库迁移并完成 legacy 对账。
4. 部署支付 webhook、checkout、占卜和奖励服务端。
5. 部署前端，执行 Test Mode 验收。
6. 配置 Live IDs，管理员灰度后全量；最后归档旧商品。

回滚：关闭 Checkout/新用户 grant feature flag，回滚 Edge/前端；保留账本和已完成交易。出现对账差异、重复入账、负余额、无效签名被接受或退款冲正异常时立即停止灰度。

## 9. 分期边界

第一提交完成价格/套餐白名单、客户端余额写入收口、原子消费、免费体验基础账本与历史迁移。第二提交在取得 Dodo Test refund payload fixture 后实现冻结与退款自动冲正，避免依据未验证字段编写财务代码。第三阶段补 Profile 购买记录和管理员退款操作面板。

正式开放门槛仍是三阶段全部完成；分提交不代表产品部分上线。
