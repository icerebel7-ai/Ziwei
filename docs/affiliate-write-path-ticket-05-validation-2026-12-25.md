# 达人分销票据 05 验证

- 创建模拟批次与更新批次状态均走 operations module。批次状态写入同时提交管理员看到的状态和金额，服务端在批次行锁内核对。成功后重新读取服务端数据。
- 独立 CLI 目录确认项目为 nxugldclbeeuhkwoyewg，增量应用 20261225120005 并更新 affiliate Edge。19 项 Staging HTTP 通过，涵盖并发建批、过期金额和状态拒绝、失败释放及重放。
- affiliate_finance.test.sql 验证幂等命令、审批状态、批次分录和审计，原失败释放与历史组成回归继续保留。
- 本地标准初始化、类型检查、operations 25 项、管理入口 6 项、归因 19 项和批次 CSV 通过。
- pilot 场景仍使用原灰度断言，Staging 混合数据场景未覆盖。
- 25 页构建通过。全量分销 SQL 17/18，唯一未覆盖项继续是 affiliate_pilot_scenarios.test.sql 的既有 42501。HTTP 额外核对终态错误转换的当前状态摘要，以及失败释放后保留批次历史组成。
