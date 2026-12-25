# 达人分销票据 03 验证

- 管理后台的达人资格、佣金规则和费用草案通过 operations module 提交。百分比在接缝转换为整数基点，成功后刷新概览与达人列表。
- 独立 CLI 目录的项目引用核对为 nxugldclbeeuhkwoyewg。增量应用 20261225120003 并重新部署 affiliate Edge。事务测试覆盖三类操作、专属及全局规则、同键重放、参数冲突、版本与审计数量、费用草案落库和撤权。
- 本地通过 ./init.sh、TypeScript、22 项 operations 测试、6 项管理入口检查、19 项归因、批次 CSV、25 页构建和 git diff --check。
- 已知全量回归缺口仍是 affiliate_pilot_scenarios.test.sql。混合 Staging 数据触发既有灰度断言 42501，灰度数据和断言均未调整。
- Staging HTTP 16 项通过，新增并发规则、防越权、达人更新重放及无效费用选项检查。成功写入费用草案由回滚 SQL 验证，HTTP 无效参数检查未更改共享费用草案。
- 分销 SQL 18 个脚本中通过 17 个，上述 pilot 场景是唯一未覆盖项。Security Advisor 13 项既有 WARN，新 RPC 无告警。
