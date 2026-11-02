# 分销注册验证状态（2026-10-30）

已实际执行：
`NODE_EXTRA_CA_CERTS=/etc/ssl/cert.pem node scripts/test-affiliate-auth-staging.cjs`

11项通过。脚本只接受固定测试项目 nxugldclbeeuhkwoyewg，使用本机私有配置及虚构身份；generateLink 不发送邮件，验证码只在内存。覆盖未确认邮箱拒绝密码登录、错误码不确认及不发积分、正确码建立可核验会话、重复码拒绝、注册10积分幂等、积分邀请与现金归因叠加、注册关系不变、既有账号不可补绑。每次生成独立测试数据，不覆盖演示登录账号。

发现并修复 AuthPage 仅允许6位输入的问题；实际测试项目返回8位，现兼容6/8位数字。服务端仍负责最终核验。

## 未验收

真实注册邮件投递与模板、完整浏览器注册、Google/X 授权、真实 Dodo Checkout/退款与费用。不能把本测试当作这些联调通过，也不能启用真实出款。

后续先补资金安全缺口：退款累计与提供商事实一致性、争议乱序、支付成功发生时间及持久化事实，再完成批次明细/CSV。已移除两个空迁移占位文件，避免被误作可用实现。

参考：[generateLink](https://supabase.com/docs/reference/javascript/auth-admin-generatelink)、[verifyOtp](https://supabase.com/docs/reference/javascript/auth-verifyotp)。
