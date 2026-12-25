# 达人分销票据 02 验证

## 票据验收

- 独立 CLI 目录 /tmp/ziwei-staging-supabase 的项目引用已核对为 nxugldclbeeuhkwoyewg。通过 supabase db query --linked --file 应用 20261225120001 和 20261225120002，随后以相同项目引用重新部署 affiliate Edge。
- node scripts/test-affiliate-verify-net-staging.cjs 通过 13 项，涵盖版本过期及重放、稳定 401、403 撤权、金额错误、同键异参、并发幂等及跨操作者隔离。受控适配器读回已提交的待回执及保留额度，再模拟丢失渠道响应。重放、换键和其他操作者均得不到第二次派发，原请求仍返回保留额度。
- affiliate_command_verify_net.test.sql 和 affiliate_simulated_receipt.test.sql 通过。覆盖状态往返后旧版本仍失效、财务与命令记录整体回滚、模拟额度保留回滚及浏览器角色调用 RPC 被拒。模拟命令不调用付款渠道。
- ./init.sh、25 页 Next.js 生产构建、operations 假传输 19 项、管理访问 6 项、归因 19 项、批次 CSV 与 git diff --check 通过。

## 全量回归范围

- Staging 上 17 个 affiliate SQL 脚本中有 16 个通过。supabase db query --linked --file 执行 affiliate_pilot_scenarios.test.sql 时，既有 private.assert_affiliate_pilot_dataset() 返回 42501。Staging 混有非灰度数据，该场景未覆盖。灰度断言与灰度数据未调整。
- 旧 Staging HTTP/API 回归 9 项通过。通过临时私有配置副本执行，脚本末尾的虚构账号只写入副本。Security Advisor 保留原 13 项 WARN，新对象无告警。

## Standards

核对了请求锁、行锁、事务回滚、权限授予及权限数据清理。复核中把版本冲突刷新移到 operations 的身份边界内，统一管理页的权限数据清理。

## Spec

核对版本、请求身份、权限、重试与待回执合同。冲突只返回授权测试订单的状态摘要，模拟额度由 service role 专用命令和受控适配器验证。旧平铺 verify_net 的移除仍由票据 07 负责。
