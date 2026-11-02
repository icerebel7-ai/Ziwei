# 分销开发测试环境

创建日期：2026-10-28。用户已授权新建独立测试项目。

| 项目 | 值 |
| --- | --- |
| 名称 | Ziwei Staging |
| 项目 ID | nxugldclbeeuhkwoyewg |
| 控制台 | https://supabase.com/dashboard/project/nxugldclbeeuhkwoyewg |
| 服务地址 | https://nxugldclbeeuhkwoyewg.supabase.co |
| 区域 | us-west-2，West US (Oregon) |
| 套餐 / 实例 | Free / Nano，创建后控制台已核实 |
| 当前状态 | ACTIVE_HEALTHY；已准备基线及分销结构，未连接 GitHub |

数据库密码使用随机值生成，仅保存在本机 `~/.config/ziwei/staging-db-password`，权限 0600。不复制到仓库、聊天、日志或公开环境变量中。

## 使用边界与下一步

- 本项目仅用于独立测试；当前网站使用的项目 `mpcrbdljwxnpqlddhdbn` 不得作为测试目标。新建没有改变网站 `.env.local` 或现有项目链接。
- 2026-10-29：已准备仓库基线和分销表结构，部署 affiliate、payment-webhook、referral，并创建虚构测试身份。验收细节见 `affiliate-staging-validation-2026-10-29.md`；实际OAuth/邮件配置和Dodo测试账户支付仍未联调。
- 后续按 `docs/affiliate-implementation-prompt.md` 在此项目准备可重复执行的结构和虚构测试数据，验证普通用户、两名达人和管理员的隔离、注册归因、付款与退款及并发；每次写入先验证目标项目 ID。
- 测试环境密钥与 Dodo 测试密钥单独保存；生产用户数据和真实付款凭据不导入，真实转账保持关闭。
- 当前 Staging 的 DODO_PAYMENTS_WEBHOOK_KEY 是本轮生成的签名模拟专用值，并非真实 Dodo 账户的 Webhook Key；没有设置实际 Dodo API Key 或产品。后续真实联调需要明确替换测试密钥，不能将模拟签名测试冒充服务商测试支付。
- Free 项目目前无固定订阅费，存在配额和闲置暂停限制；不自动升级套餐或添加付费资源。官方费用依据：https://supabase.com/pricing 。
