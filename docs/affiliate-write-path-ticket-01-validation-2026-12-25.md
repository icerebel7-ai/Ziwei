# 达人分销写入路径：票据 01 验证（2026-12-25）

范围：`.scratch/affiliate-write-path/issues/01-safe-net-verification-seam.md`。只实施第一条垂直切片：核实净额的 operations 接缝、requestId 幂等命令和界面迁移。没有生产迁移、部署、真实扣款或真实付款。

## 交付

- 浏览器侧的 affiliate operations module 负责领域值规范化、同一意图的 requestId 复用、并发的同意图请求合并、结果到稳定类别的映射、成功后权威读模型刷新和双语文案键。票据 01 只开放核实净额命令。
- 核实净额使用 `{ action, requestId, payload }` 信封。服务端以“认证操作者 + `verify_net` + requestId”保存命令记录，包含参数指纹、稳定代码和原结果；服务端先取得事务级 advisory lock，再查重或执行原财务函数，回放不进入财务函数。
- 新命令沿用现有 `affiliate_finance` 的净额校验、行锁、账本、账本/审计写入和权限/灰度判断。回放前仍重新校验管理员角色和当前灰度范围，避免撤权后通过回放读取旧结果。
- 管理后台的核验净额表单迁到 `AffiliateVerifyNetPanel`；视图只把所选订单和表单文本交给 operations module，不直接拼动作或载荷。成功后重新读取概览；401/403 继续清空该账号可见数据。
- 稳定结果和字段错误文案键已加入 `zh.ts` / `en.ts` 两套 i18n，面板通过 `t()` 读取；结果文本不依赖服务端自由文本。
- 实际传输仍遵守 `NEXT_PUBLIC_AFFILIATE_ENABLED` 开关；开关关闭时不发请求。

## 实际运行的验证

- `./init.sh`：通过（依赖、TypeScript）。
- `node scripts/test-affiliate-operations.cjs`：11 项通过。覆盖领域值规范化、同意图复用请求号、响应丢失后同号重试、在途双击合并、字段级无效及服务端 fieldErrors 映射、409 冲突、401/403、刷新失败仍保留提交结果、响应请求号不符、文案键。
- `node scripts/test-affiliate-verify-net-staging.cjs`（固定 Staging）：10 项通过。覆盖无效 requestId、无效命令载荷、服务端金额不匹配返回字段级原因、首次生效及单条账本/审计、相同键同参重放、相同键异参 409、并发 HTTP 只执行一次、跨操作者 requestId 隔离、非管理员拒绝、撤权后不能回放旧结果。
- `server/supabase/tests/affiliate_command_verify_net.test.sql`（Staging，事务内全部回滚）：通过。另覆盖命令记录不随回放新增、冲突零变更、失败命令不留终态记录、跨操作者独立、权限、撤权后拒绝，以及“财务函数已修改后在写入命令记录时强制失败”时佣金、账本、审计整体回滚。
- 全部 `affiliate_*.test.sql` 中，本切片相关及其他既有财务/退款/争议/回执/报告/归因测试均通过；`affiliate_pilot_scenarios.test.sql` 在 Staging 失败于既有的 `private.assert_affiliate_pilot_dataset()`：该测试临时把灰度设为 restricted，但 Staging 同时保存非灰度虚构数据；失败发生在进入新命令代码前，属于该测试的 pilot-only 数据集前置条件，不是本切片改动。
- `cd nextjs && NODE_EXTRA_CA_CERTS=/etc/ssl/cert.pem npm run build`：通过，25 页生成。
- 既有 `node scripts/test-admin-affiliate-access.cjs`（6 项）、`node scripts/test-affiliate-referral.cjs`（19 项）和 `node scripts/test-affiliate-batch-csv.cjs`：通过。
- `node scripts/test-affiliate-staging.cjs` 的 9 项旧归因/权限断言通过；脚本最后回写本机 `staging.json` 时被当前沙箱拒绝（未修改配置），因此不把该次运行当成完整脚本通过。
- Staging 安全 Advisor 仍为原 13 项既有 WARN，无本次 `affiliate_command_executions` / `affiliate_verify_net_command` 新发现。

## 数据库与部署范围

- 新的 `20261225120000_affiliate_verify_net_command.sql` 只通过 Supabase CLI 的固定 Staging 链接执行；没有写入 CLI migration history，没有运行 `db push`。
- 只部署了 Staging 的 `affiliate` Edge Function（`--use-api --no-verify-jwt`，项目 `nxugldclbeeuhkwoyewg`）。生产项目 `mpcrbdljwxnpqlddhdbn` 未迁移、未部署。
- Staging 上由 HTTP 验证创建的虚构账号、订单和命令记录保留为测试夹具；SQL 测试均在 `BEGIN … ROLLBACK` 中，不落库。

## 本切片未交付 / 后续票据

- 版本或审批摘要过期、账号切换时晚到响应丢弃、未知外部付款结果，以及跨账号写入上下文统一清理，是票据 02 的范围。
- 硬刷新后继续复用未结清 requestId、终态后显式开启新意图仍待票据 02 收敛；当前模块实例在 SPA 内重新挂载时保留请求号。
- 旧的不带 requestId 的平铺 `verify_net` 请求暂时保留一个迁移窗口；新视图只发新信封，票据 07 负责删除旧直连路径。
- 支付不存在、非测试订单、币种不支持/不一致、毛额不匹配、费用超过毛额已在命令层返回 `fieldErrors`；证据等规范化字段在更早的 SQL 异常路径仍只返回通用 `INVALID_COMMAND`，后续要持续补齐，不重复财务函数内部规则。
