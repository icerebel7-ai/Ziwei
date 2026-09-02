# 支付流程 V2 设计

## 目标

任意 Webhook 延迟、重复、乱序、刷新、取消回跳、离线、多标签或并发购买下：每笔订单只展示自身服务端状态；每笔成功最多发放一次积分；余额和到账提示来自同一次权威快照。

## 事实来源与不变量

- `payment_logs` 是订单事实来源；URL、Toast、本地缓存和余额不能推断支付结果。
- `credit_lots` / `credit_ledger` 是积分事实来源。
- 支付状态与履约状态分离。`completed + pending` 表示已付款、积分入账中；只有 `completed + fulfilled` 才显示到账成功。
- 每个 `checkout_attempt_id` 只对应一笔本地订单；每个 provider payment/session 只对应一笔订单。
- 已验签的 success 可以覆盖先到的 failed/cancelled；failed/cancelled 不能覆盖 completed。
- success 重放或并发处理不能二次增加积分。
- cancel URL、轮询超时、网络失败均不改变服务端终态。
- Test/Live 订单固化 environment，Webhook 同时验证两套长期有效的 secret，不能跟随后台当前环境切换。

## 状态模型

支付：`pending → processing → completed`，或进入 `failed/cancelled`；合法迟到 success 可从非 completed 状态提升为 completed。

履约：`pending → fulfilled | failed | reconciliation_required`。

客户端：`idle | checking | delayed | paid_syncing | failed`。客户端状态只控制展示，不复制或创造支付结论。

## 核心流程

1. 客户端为一次购买意图生成 UUID attempt ID。
2. 服务端按 `(user_id, checkout_attempt_id)` 幂等建单，并以本地 payment ID 作为 Dodo Idempotency-Key。
3. 回跳 URL 只用于恢复 payment ID；ID 同时按用户保存在 sessionStorage，刷新后继续确认。
4. 状态接口只查询指定 payment ID，并一次返回支付状态、履约状态和当前权威积分。
5. Webhook 验签后校验用户、套餐、金额、币种、环境和 provider payment ID，在单事务中完成状态提升、积分批次、流水与余额更新。
6. 前端短时 3 秒、随后 5/15 秒退避；15 秒后去掉持续焦虑的确认态，改为可手动重查的静态提示；离线、focus、重新可见时立即恢复。
7. 只有 `completed + fulfilled` 才用 snapshot 的 `profileCredits` 更新共享 profile store，并按 payment ID 最多展示一次成功 Toast。

## 失败与边界行为

- 取消回跳：显示“已退出付款，若已扣款仍会自动确认”，不把订单写成 cancelled。
- Webhook 延迟：页面可继续操作，后台仍跟踪同一订单，不用另一笔订单替代。
- 两笔并发订单：分别追踪、分别到账；旧 pending 不会被新 completed 冒充。
- 付款成功但履约未完成：显示“付款成功，积分正在入账”，禁止提示完全成功。
- 网络/接口错误：保留待确认订单；恢复网络后继续，不标记 failed。
- 刷新或组件重挂：恢复 payment ID；请求世代号阻止迟到响应更新已卸载/已完成状态。

## 验收门禁

P0 必须覆盖：双击幂等；Webhook 前/后回跳；30/60/120 秒延迟；重复 success；failed→success 与 success→failed；旧 pending + 新 completed；刷新恢复；取消回跳；离线恢复；请求迟到；余额刷新竞态；成功 Toast 恰好一次；Test/Live 交叉签名拒绝；金额/币种/环境不匹配不得发积分。

部署顺序：additive migration → Edge Functions → 前端。任一步失败即停止，不进行部分上线。生产 smoke test 后核对 `payment_logs`、`credit_lots`、`credit_ledger`、`profiles.credits` 四方一致。

## 暂不自动化的退款

当前退款成功不能静默冲正积分。由于积分可能已消费，完整实现必须增加退款状态、可退积分冻结、部分退款规则和人工对账队列。本轮仅记录并告警该事件，不在缺少这些约束时自动扣减用户余额。
