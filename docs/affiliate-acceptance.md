# A01–A24 本地验收与托管复验

[逐项报告](affiliate-acceptance-local.json) 保留 19c6687 原始观测和 3557820 本地合成复跑。按新要求重算旧轮，7 项通过，17 项缺少必要观测，未从新轮补填。环境、代码 SHA、UTC 开始时间适用于该轮全部行。金额以各行参数为准。A04 取自演练输出，其余由测试员对照通过的业务断言录入。[本地输出节选](affiliate-acceptance-local.txt) 按入口分组。报告器只比较提交的观测，无法验证证据真实性。未连接托管环境，未签 D01–07。

## 测试员操作

先按 #1 确定用例预期。每次在独立文件中填写一轮，从上轮复制预期时清空观测和证据。以下命令生成空白轮次，保留预期字段名。换参数须独立复核预期。

```sh
jq '.[-1] | .at="" | .environment="" | .sha="" |
    .cases[] |= (del(.status,.differences,.missing,.skipped) | .actual={} | .evidence="")' \
    docs/affiliate-acceptance-local.json > attempt.json
# 完成本轮记录后按时间顺序汇总，每轮一个对象
jq -s . attempt.json retry.json | node scripts/affiliate-acceptance.mjs > report.json
```

- 每轮填写 environment、40 位 git sha、ISO 时间 at。#27 记录保护 Preview ID、最终构建 SHA、迁移尾号、Edge 版本和隔离环境标识。版本变化后新开一轮，禁止沿用前次实际值。
- cases 按 A01–A24 编号。parameters 写角色、币种、时刻和输入。expected 与 actual 为相同字段的扁平对象，值用数字、布尔或非空字符串。evidence 写脱敏附件定位、回执编号或断言位置。不得包含密钥、真实账号或完整私有凭证。
- 在消费者、达人、运营/客服、财务双会话及管理员演练记录结果。托管 HTTP 复核签名和鉴权，隔离 PG 复核事务与迁移。注册窗口为渠道成功时刻落在 [注册时间, 注册时间 + 720h)。本地组件测试只覆盖模拟身份及回环服务。
- 必填字段取自仓库逐项报告末轮各场景的 expected，输入不能删减。缺证据、占位证据 pending、跳过或环境信息不全时标为 untested。逐字段记录 missing 和 differences。有有效证据时，值或类型不同、额外结果判 failed，即便其他字段缺测。只有缺项时判 untested。只有最后一轮全部 24 行 passed 才返回 0，不跨轮补项。格式错误会中止，先检查退出码及输出。单轮用 jq -s . attempt.json。
- 运行 node scripts/test-affiliate-acceptance.mjs 验证错佣金、漏测、跳过、重跑和额外付款。重新导出示例可验证格式，不能替代重新执行业务测试。

## PR #28 复验

- A11 分开核对刷新后原号、处理中锁定、凭证不符锁定、明确未扣款关单和成功对账。A15 用同一已复核策略分别走结算与隔离演练，1999 分顺延、2000 分制单，超过 5000 分或未满周期拒绝。冻结 719:59:59 不可用，720:00:00 可用。当前停付阻止新指令，原号仍可查款。
- 演练按渠道成功时的全局版本计佣，按当前全局版本检查制单和送款，周期使用模拟到期时间。无策略沿用历史模拟默认值。演练仅有合成达人，达人专属例外由正式入口在隔离库覆盖。
- A07 将 commission 改成 37 并删去 mixed，预期退出 1，差异为 38 对 37，缺项含 mixed。把全表两侧改为单字段 ok=true，即使保留证据也应为 24 项未测。脚本只核对必填字段、证据格式与比较结果，测试员仍须独立复核预期和附件。

## 本地复现

仓库根目录执行。依赖放在独立临时 npm prefix，Node 26.13.1，@electric-sql/pglite 0.6.4、@electric-sql/pglite-pgvector 0.2.0、pg 8.23.1、esbuild 0.28.2、playwright-core 1.66.1、Chrome 和独立 PostgreSQL 18.4。NODE_PATH 指向该 prefix 的 node_modules，ZIWEI_PILOT_TEST_DIR 指向 prefix，PG_BIN 指向含 initdb 与 pg_ctl 的临时 bin，保持 ZIWEI_PILOT_LOCAL_API 未设置。production-baseline 仅读本地历史迁移。

```sh
set -eu
./init.sh
node scripts/test-payment-window.mjs
for t in checkout-consent.mjs credit-trace.mjs checkout-ui.cjs affiliate-referral.cjs affiliate-operations.cjs admin-affiliate-access.cjs affiliate-batch-csv.cjs; do
  node "scripts/test-$t"
done
REFUND_PG_BIN="${PG_BIN:?}" node scripts/test-payment-window.mjs
SUPPORT_UI=1 ORDER_UI=1 POLICY_UI=1 REHEARSAL_UI=1 node scripts/test-payment-window.mjs
node scripts/test-affiliate-pilot-local.mjs --all-sql
node scripts/test-affiliate-pilot-local.mjs --all-sql --production-baseline
node scripts/test-receipt-language.cjs
node scripts/test-affiliate-acceptance.mjs
```

PG 与 UI 引用 scripts/test-payment-window.mjs 及它调用的 scripts/test-*.mjs、*.cjs。SQL 名称对应 server/supabase/tests/affiliate_名称.test.sql。HTTP 为本地签名回环。浏览器语言、宽度以日志为准。

#27 的隔离环境守卫、逐项附件、权限恢复和不放行条件见[放行与回退清单](affiliate-release-checklist.md)。
