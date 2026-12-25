# 达人分销票据 04 验证

- 退款与争议复核、暂停订单释放经 operations module 提交。金额以原币整数最小单位规范化，证据去除首尾空白，既有财务函数继续负责事实核对、锁、状态机与记账。
- 独立 CLI 目录的项目引用核对为 nxugldclbeeuhkwoyewg。增量应用 20261225120004 后仅部署 affiliate Edge。Staging HTTP 18 项通过，新增并发退款复核单次冲回、暂停期间拒绝释放、恢复后并发重放、异参冲突与越权拒绝。
- affiliate_finance.test.sql 验证累计退款、既有负项和审计不重复。affiliate_historical_partner_status.test.sql 验证争议未结束时拒绝释放及恢复后的同键重放。相关事务在 Staging 回滚。
- 本地标准初始化、类型检查、operations 24 项、管理访问 6 项、归因 19 项、批次 CSV、25 页构建及 git diff --check 通过。
- 全量 SQL 的既有缺口是 affiliate_pilot_scenarios.test.sql。混合 Staging 数据使 private.assert_affiliate_pilot_dataset() 返回 42501。未调整灰度数据或断言。
- 全量分销 SQL 18 个脚本中的 17 个通过。Security Advisor 仍为原 13 项 WARN，新 RPC 无发现。

## 提交后复核

- Standards：核对请求锁、事务回滚、明确授权及原财务锁顺序。新 RPC 只允许 service role，重放前重新检查操作者和目标。
- Spec：核对复核和释放的金额、证据、请求身份、权限、刷新及审计。复核发现旧表单仍按事件类型禁用选项，追加修复让现有服务端状态机决定能否复核。
