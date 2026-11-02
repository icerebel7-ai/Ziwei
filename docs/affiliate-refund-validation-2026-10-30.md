# 退款事实累计与冲突守卫验收

范围仅为独立 Staging nxugldclbeeuhkwoyewg。生产未修改，没有真实支付或转账。

## 修复

原实现仅验证人工累计退款处于0至订单总额，少填金额也可结清。新增签名接口断言在修复前实际失败：Missing expected rejection。

新增两次迁移：20261030023430、20261030023906。每个 webhook 保留规范化事实；相同退款资源的重复投递不重复累计；同 webhook 或同退款 ID 的付款、金额、币种矛盾保留原事实和私有冲突证据，并冻结所有涉及付款。服务端严格要求累计金额等于 distinct refund_id 的提供商事实之和；缺失身份、正金额、匹配币种或事实冲突均拒绝结清。已付退款仍追加负账，不改历史金额。

capture、verify_net、release_hold、review_event 共用私有待核判断。退款与损失争议混合，无论出现先后都保持待核；历史混合或少填累计重新冻结，不静默补账。录入与审阅在入口使用统一事务 advisory 锁。第一迁移的 helper 为 STABLE；真实服务测试发现 schema USAGE 不足后，第二迁移显式授权 service_role 并改 VOLATILE。浏览器角色无私有函数或证据权限。

## 实际验收

- 新事务回滚 SQL：affiliate_refund_fact_guard.test.sql，通过。含少填、部分累计、重复/冲突、跨付款未来 capture、净额及暂停释放不可绕过、历史 resolved 混合仍待核、服务角色真实调用和浏览器权限。
- 既有 finance、limited_repeat、historical_partner_status 三组事务 SQL，通过。
- test-affiliate-webhooks.cjs：8组签名模拟 HTTP，通过，含少填拒绝、两次5000合计10000、总冲回3600、矛盾重放保留原金额并冻结。
- test-affiliate-finance-staging.cjs：6项并发/批次/权限回归，通过。
- 前端归因19项、管理员访问呈现5项，标准 init.sh 类型检查，通过；没有前端改动。
- Security Advisor 13项既有 WARN，无分销对象发现。没有改弱检查或修改原 WARN。
- 全部云端命令明确固定 project-ref；迁移使用 db query 整文件事务执行，未建立或伪造 CLI migration history。

## 仍未完成

纯争议损失金额依据、争议乱序与终态冲突、同争议资源跨付款身份；支付成功发生时间及可靠事实收件箱；批次明细/CSV与私有回执。Dodo真实测试配置、邮件投递、OAuth及合作资金条款仍待后续验证。真实付款持续关闭，本记录不代表生产验收。

后续同日已完成争议身份/时间/乱序子项，验收见 [争议验收记录](affiliate-dispute-validation-2026-10-30.md)；上述真实联调及支付成功事实缺口仍存在。
