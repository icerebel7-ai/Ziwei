# 争议身份、发生时间与乱序验收

本记录仅覆盖 Ziwei Staging nxugldclbeeuhkwoyewg 的签名模拟和数据库断言。无真实 Dodo API 调用、支付或转账，未修改生产。

## 行为

- 新 RPC record_affiliate_provider_event_v2 显式接收提供商事件发生时间；旧7参数接口仍保留，缺时间传 NULL，不制造历史时间。
- Edge 只使用已验签消息体 timestamp，头部 webhook-timestamp 仅供投递验签。严格检查时区、日历有效性及未来时间，未知值持久化为 NULL。refund_id 和 dispute_id 按事件种类读取，不交叉代替。
- 同一环境、dispute_id 在所有 dispute 状态间共用付款/金额/币种身份；跨订单、身份矛盾或终态类型冲突保留证据并冻结。
- 已审阅终态之后，晚到的同身份、已知发生时间不晚于终态的旧非终态可继承已审阅结果；较新事件继续待核。终态审阅只处理本付款/环境/资源、付款之后且不晚于本终态的已知事件。
- 纯损失争议要求累计冲回基数严格等于提供商金额，按原佣金比例追加负账；少填、超订单额、付款前时间均拒绝。多个损失资源及退款/损失重叠仍待单独核对，不擅自合计。
- 历史缺时间及异常事件重新冻结，不补造发生时间，不覆盖已赚取或已冲回金额。真实出款保持关闭。

## 验收证据

新迁移 20261030024407_affiliate_dispute_event_order.sql 仅通过 db query 整文件应用 Staging；payment-webhook 仅部署同项目，使用 --use-api，不需要 Docker。实际未建立 CLI migration history，后续勿误用全量 db push。

- 修复前，新签名测试复现：终态先审阅，较早 opened 晚投递仍未 resolved。
- affiliate_dispute_event_order.test.sql 通过，14笔虚构订单；service_role 真实调用、浏览器无执行权限；全部数据回滚。
- test-affiliate-disputes-staging.cjs 最终10项通过：乱序、重放、新事件保留、跨订单、loss精确金额、矛盾终态、缺时间、缺时区/非法日期、错误资源类型、真实出款关闭。
- test-provider-event-time.cjs 通过：UTC/偏移、闰日、小数秒、非法日历、无时区及未来边界。
- 原签名退款8组、新退款SQL及既有finance SQL回归通过；init.sh 类型检查和 diff 检查通过。
- Security Advisor 仍13项既有 WARN，无分销对象发现。多Agent独立只读审查通过；实际运行结果由主Agent复核。

没有前端改动，保留现有3110预览。Supabase服务端已实际打包/部署 Edge；没有将 Next.js 类型检查冒充 Deno 独立类型检查。

## 仍未完成

支付成功事件的可靠事实收件箱、可信实际付款时间与规则/成熟期衔接、完整商品/会话验证、可恢复佣金任务；批次明细/CSV、私有回执及费用账单对账。缺失/冲突争议事实的人工补证工作流仍需设计，当前保持冻结而非允许绕过。真实 Dodo 账户测试、邮件投递、OAuth及资金条款仍未验收。

参考：[Dodo dispute webhooks](https://docs.dodopayments.com/developer-resources/webhooks/intents/dispute)、[Webhook format and verification](https://docs.dodopayments.com/developer-resources/webhooks)。
