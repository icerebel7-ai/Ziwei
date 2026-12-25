# 达人分销灰度隔离验收

## 原断言和签名路径

- 一次性 PostgreSQL WASM 数据库执行原版分销 SQL 18 项，全部通过，包括之前被共享 Staging 数据门槛挡住的 affiliate_pilot_scenarios.test.sql。隔离库先加载仓库 schema，再按版本时间应用迁移。仅处理重复的早期基线策略，跳过与分销无关且已在基线中有约束的示例内容迁移。
- 本机 loopback 实际发出 HTTP 请求，加载仓库原版 affiliate 与 affiliate-pilot-events handler，并执行原签名校验。无效签名被拒绝，签名成功、重放、异参冲突、净额核实、模拟到期、建批、退款、争议和零积分发放通过。
- PGlite 模式使用合成 Auth token 和本地 RPC 适配器，仍执行原数据库函数。Edge handler 所需的项目标识由测试注入，适配器只允许将专用模拟路径重定向至回环地址。此模式验证应用和数据库合同，未覆盖托管 Edge 运行时。

## 可复跑命令

在已经安装 Next.js 依赖的仓库中运行：

```sh
pilot_scratch=$(mktemp -d)
npm install --prefix "$pilot_scratch" @electric-sql/pglite@0.6.4 @electric-sql/pglite-pgvector@0.2.0
ZIWEI_PILOT_TEST_DIR="$pilot_scratch" node scripts/test-affiliate-pilot-local.mjs --all-sql
```

## 其他回归和功能状态

- 既有隔离 Staging 的 22 项命令 HTTP 通过。18 个分销 SQL 文件有 17 个通过，原 pilot 场景仍因共享数据在原断言处返回 42501。共享名单、restricted 配置和断言均未调整。
- 标准初始化、29 项 operations、管理访问、归因、批次 CSV、支付事实与时间解析、分享归因、连接隔离 Staging 的 25 页构建通过。
- 01–07 写入路径票据保持完成。affiliate-001 仍为 in_progress。整体验收尚需确认业务规则与付款前提，并逐单核对真实支付、退款和拒付，验证真实付款、批次对账和未知结果下的付款防重。合成验证不覆盖这些条件。
