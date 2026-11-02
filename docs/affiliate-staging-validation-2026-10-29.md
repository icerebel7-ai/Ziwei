# 站内分销测试版：实施与验收记录

日期：2026-10-29。执行依据为 `affiliate-implementation-prompt.md`。用户已确认先完成系统及签名模拟事件测试，尚未准备实际 Dodo 测试 API Key 和产品。本记录区分测试版交付与生产上线，不以模拟结果替代真实支付联调。

## 已实现

- 保留原 `user/admin` 账号语义，独立达人资格；同账号支持普通网站、管理后台与达人工作区，管理功能融入 `/admin?tab=affiliates`，达人进入 `/partner`。入口默认受 `NEXT_PUBLIC_AFFILIATE_ENABLED` 开关控制，生产默认关闭。
- 服务端验证有效推广码，记录 30 天候选；有效手输码优先，注册后固定单层归属，老用户不得补绑。邮箱注册携带一次性 intent，OAuth 路径支持登录后的新账号凭证消费；积分邀请独立，允许叠加。
- 全局/达人覆盖、首单/复购比例和三种模式；历史佣金保留快照，新订单使用当时规则。限期起点、首单退款资格及快照锁定时点仍属于明确标记的测试政策。
- 独立佣金账本，支付履约幂等捕获待核净额；仅 USD、`test_mode`、显式 simulation 可核实费用并计算测试佣金。其他币种保持待核，未知费用不能代填零。
- 验签退款/争议事件持久化去重、冻结、人工核对累计退款、追加冲回、已付后负余额留待未来抵扣。未决争议阻止进入批次。
- 30 天成熟门禁、并发批次唯一占用、审核/提交/未知/明确失败/模拟已付状态与回执；未知状态不能无证释放重付，失败后保留原批次组成。
- 按历史资格恢复终止前漏单，终止后的新付款不计佣；暂停期间订单保留待审，恢复合作、核清争议并附证据后才能释放继续核验。
- 订单税费/支付费/换汇费分列；费用承担先保存待确认配置。公司最终到手金额在汇总费用未核实前显示待核，不把净额 40% 分成误报成公司净得 60%。

## 实际执行的验证

| 范围 | 执行与结果 |
| --- | --- |
| 标准启动基线 | `./init.sh` 通过，依赖与 TypeScript 检查正常 |
| 邀请回归 | `node scripts/test-sharing-referral.cjs`：19 项通过 |
| 浏览器归因协议 | `node scripts/test-affiliate-referral.cjs`：19 项通过，含截止时间、并发返回、无效码不覆盖、同页不续期、网络重试与积分码并存 |
| 管理员渲染守卫 | `node scripts/test-admin-affiliate-access.cjs`：5 个实际组件渲染场景通过；这项不替代后端授权检查 |
| 登录未就绪防护 | `node scripts/test-auth-form-fallback.cjs`：登录/注册构建壳检查通过；开发 SSR 表单实际检查为 POST，加载前不允许提交 |
| 云端身份 API | `NODE_EXTRA_CA_CERTS=/etc/ssl/cert.pem node scripts/test-affiliate-staging.cjs`：9 项通过，实际创建虚构用户并登录，验证本人 RLS、伪造 actor、老客拒绝、撤权与积分叠加 |
| 云端并发账务 | 同方式运行 `scripts/test-affiliate-finance-staging.cjs`：6 项通过，含首单并发、批次并发、未知结果、失败证据及历史组成 |
| 签名事件 | 同方式运行 `scripts/test-affiliate-webhooks.cjs`：6 项通过，含错误签名、过期时间、重复并发履约、净额/成熟门禁、已付后部分退款去重及抵扣；未调用 Dodo API |
| 数据库事务断言 | 下列 7 份 SQL 已通过 Staging Management API 实际执行，测试数据在事务末尾回滚 |
| 构建 | 标准生产构建及 `node scripts/run-affiliate-staging.cjs --build` 都通过，25 个页面；后者专门编译 Staging 的公开环境变量 |

SQL 验收文件位于 `server/supabase/tests/`：`affiliate_identity.test.sql`、`affiliate_attribution_deadline.test.sql`、`affiliate_public_rate_limit.test.sql`、`affiliate_finance.test.sql`、`affiliate_limited_repeat.test.sql`、`affiliate_historical_partner_status.test.sql`、原有 `result_sharing_referrals.test.sql`。执行命令固定目标：

```sh
supabase db query --linked --project-ref nxugldclbeeuhkwoyewg --file server/supabase/tests/<文件名>
```

浏览器实际走通：管理员邮箱密码登录 → 保存规则 → 开通独立达人资格 → 同账号出现两种入口；测试批次从草稿到审核、提交、未知再登记模拟回执。纯达人使用另一虚构账号登录，仅看到本人订单和模拟回执，直接访问 `/admin` 显示无权访问。中文/英文页面、390px 和 320px 下无整页横向溢出，订单表在面板内滚动。未完成实际 Google/X 服务商授权、真实邮箱投递/OTP、真实 Dodo Checkout 或提现。

独立 agent 审查发现并修复了：注册凭证延长原 30 天窗口、同页注册重复验证续期、网络失败无法重试、账号切换残留管理员数据、匿名 token 无限累积、并发首单、未知批次无证释放、终止后的历史恢复遗漏。浏览器还发现登录未水合时的原生 GET 提交风险，已改 POST 并禁用未就绪提交；本次虚构测试密码已重置，生产账号未涉及。

数据库安全 Advisor 未报告分销新增对象问题；仍有原项目基线的 13 项 WARN（既有函数授权/search_path、vector 所在 schema、密码泄露保护配置等），没有将其描述为全库无警告或擅自扩大修复范围。

## 体验与重启

当前本机正式构建预览：管理端 `http://localhost:3110/admin?tab=affiliates`，纯达人端 `http://127.0.0.1:3110/partner`。使用两个不同主机名保持浏览器登录会话独立，均连接同一个 Staging；不作为正式对外推广链接。

虚构演示账号仅保存到本机 `~/.config/ziwei/staging-preview.json`（0600），不将密码写进本文或 Git。数据库/API 测试配置为 `~/.config/ziwei/staging.json`（0600），不要用它替换生产环境变量。

```sh
./init.sh
node scripts/run-affiliate-staging.cjs --build
node scripts/run-affiliate-staging.cjs --production
# 或需继续开发时，仅运行 node scripts/run-affiliate-staging.cjs
```

先停止旧预览再重新构建，避免开发服务与构建同时使用 `.next`；不要把 Staging 构建产物发布到生产。代码入仓库后，生产部署仍须用生产环境重新构建。

## 保留的上线前条件

实际 Dodo 测试模式 Checkout/Webhook/退款联调与逐单费用证据、OAuth 与邮件回跳配置及真实认证验收、费用承担及分摊和合作条款定稿、出款主体/渠道及尾款规则仍未完成。当前 `payoutsEnabled=false`，没有任何真实转账功能；不能把本记录作为生产出款验收。总体 `affiliate-001` 继续记录上线前工作，测试版阶段单独验收。
