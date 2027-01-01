# A01–A24 本地验收与托管复验

[逐项报告](affiliate-acceptance-local.json) 记录 19c6687 的本地合成断言，按数组顺序保留每轮快照。环境、代码 SHA、UTC 开始时间适用于该轮全部行。金额以各行参数为准。A04 取自演练输出，其余由测试员对照通过的业务断言录入。[本地输出节选](affiliate-acceptance-local.txt) 按入口分组。报告器只比较提交的观测，无法验证证据真实性。未连接托管环境，未签 D01–07。

## 测试员操作

先按 #1 确定用例预期。每次在独立文件中填写一轮，从上轮复制预期时清空观测和证据。以下命令生成空白轮次，保留预期字段名。换参数须独立复核预期。

```sh
jq '.[-1] | .at="" | .environment="" | .sha="" |
    .cases[] |= (del(.status,.differences,.skipped) | .actual={} | .evidence="")' \
    docs/affiliate-acceptance-local.json > attempt.json
# 完成本轮记录后按时间顺序汇总，每轮一个对象
jq -s . attempt.json retry.json | node scripts/affiliate-acceptance.mjs > report.json
```

- 每轮填写 environment、40 位 git sha、ISO 时间 at。#27 记录保护 Preview ID、最终构建 SHA、迁移尾号、Edge 版本和隔离环境标识。版本变化后新开一轮，禁止沿用前次实际值。
- cases 按 A01–A24 编号。parameters 写角色、币种、时刻和输入。expected 与 actual 为相同字段的扁平对象，值用数字、布尔或非空字符串。evidence 写脱敏附件定位、回执编号或断言位置。不得包含密钥、真实账号或完整私有凭证。
- 在消费者、达人、运营/客服、财务双会话及管理员演练记录结果。托管 HTTP 复核签名和鉴权，隔离 PG 复核事务与迁移。注册窗口为渠道成功时刻落在 [注册时间, 注册时间 + 720h)。本地组件测试只覆盖模拟身份及回环服务。
- 缺项、缺证据、缺必填观测或 skipped=true 为 untested。逐字段严格比较，值或类型不同、额外结果为 failed。每轮重新计算 status 与 differences。只有最后一轮全部 24 行 passed 才返回 0，不跨轮补项。格式错误会中止，先检查退出码及输出。单轮用 jq -s . attempt.json。
- 运行 node scripts/test-affiliate-acceptance.mjs 验证错佣金、漏测、跳过、重跑和额外付款。重新导出示例可验证格式，不能替代重新执行业务测试。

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
node scripts/test-affiliate-acceptance.mjs
```

PG 与 UI 引用 scripts/test-payment-window.mjs 及它调用的 scripts/test-*.mjs、*.cjs。SQL 名称对应 server/supabase/tests/affiliate_名称.test.sql。HTTP 为本地签名回环。浏览器语言、宽度以日志为准。

#27 的隔离环境守卫、逐项附件、权限恢复和不放行条件见[放行与回退清单](affiliate-release-checklist.md)。
