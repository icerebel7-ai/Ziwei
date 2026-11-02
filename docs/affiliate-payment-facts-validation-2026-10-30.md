# 支付事实、实际付款时间与补偿验收（2026-10-30）

仅在隔离 Staging nxugldclbeeuhkwoyewg 实施。生产未修改，没有调用真实 Dodo 支付 API、扣款或转账。

## 本轮完成

- 私有规范化付款收件箱、原文 SHA256 接收凭据及矛盾变体；双层字段白名单排除客户邮箱、地址、卡片及任意 metadata。相同语义不同 JSON 排列不会制造资金冲突。
- 校验事件状态、站内订单/用户/套餐/环境、权威商品购物车（单商品一件）、Checkout 会话、正安全整数及币种。仅 test_mode USD 自动履约；不把含税/折扣/Adaptive FX 的实际付款金额硬比套餐基础标价。
- provider_paid_at 与 credited_at 分开，可信实际付款时间用于佣金规则、合作状态、首单/复购顺序及30天成熟期。发生时间缺失或不合理时，有效积分仍履约，佣金任务待补证，不用本地处理时间冒充。
- 持久佣金任务与积分履约故障隔离；失败保存有界 SQLSTATE，不存原始错误消息。后台既有 sync 操作可恢复可重试收件箱和佣金任务，不会再次扣款或重复发积分。
- Checkout 回调早于本地 session 写回时先待核，补齐后同事件或后台重试可恢复。重复、并发、同付款跨客户复用和跨 webhook 矛盾均有幂等/冻结检查；人工冻结与未履约任务不会饿死正常重试队列。
- 早期付款晚到、未知先后及历史快照不一致保持待核，不静默重编号或改比例。缺失/冲突事实仍需后续人工补证流程。
- 原后台新增付款任务与待核记录（各最近100条）；仅管理员收到诊断，达人返回空列表。中文/英文状态与原因、加载/失败、键盘滚动、手机换行沿用现有界面。

## 实际执行

迁移 20261030025854、20261030031611 仅通过 db query 整文件应用 Staging；payment-webhook 仅部署该项目。第二迁移补充履约失败 SQLSTATE 审计，首迁移保留实际已执行版本，不改写历史。未建立 CLI migration history，勿直接全量 db push。

- affiliate_payment_fact_inbox.test.sql 通过：捕获与积分各一次故障注入、恢复、私有证据、旧快照、未知时间、竞态、跨客户及101个阻塞任务；所有虚构行、临时函数和触发器回滚。包含 service_role 实际调用。
- test-affiliate-payment-facts.cjs：10组签名模拟 HTTP 通过。含并发一次履约、实际时间适用旧规则/成熟期、同语义重放、后台恢复 session 竞态、9种错误字段、矛盾/未知时间、跨客户、管理员隔离。
- test-affiliate-webhooks.cjs：8组退款/付款签名回归；test-affiliate-disputes-staging.cjs：10项争议回归，均通过。
- 原 finance、limited_repeat、historical_partner_status 三组 SQL 回归通过。历史状态测试原先使用无发生时间的旧争议接口，按上一子项的严格时间守卫改为有效 v2 时间夹具，未削弱断言；缺时间拒绝仍由争议专测覆盖。
- 规范化/隐私与发生时间单元检查、归因19项、管理访问5项通过。init.sh、类型检查、Staging生产构建25页、diff检查通过。
- 本机时钟比云端有小幅偏差，初版脚本的模拟时间被正确判早于建单。HTTP夹具现以云端 created_at+1秒生成合成付款时间；没有放宽服务端校验。
- 浏览器虚构管理员实际登录、后台重试提示完成、待核记录仍冻结；中英、390/320px无页面横向溢出，任务列表支持键盘滚动。临时视口已恢复。初始旧会话出现过一次 refresh fetch 错误，重新登录后最终页面加载无新增控制台错误。
- Advisor仍13项既有WARN，无分销对象发现。多Agent实现和独立只读审查；主Agent运行实际验收，不把静态结论当运行证据。

## 重启与剩余工作

标准入口 ./init.sh。测试预览：node scripts/run-affiliate-staging.cjs --production，端口3110，先用 --build 生成 Staging 产物；默认生产 .env.local 未修改。当前浏览器 localhost 为虚构管理员，凭据保存在本机私有 staging-preview.json，没有写入仓库。

下一项：批次明细与CSV/用户查找，之后私有回执及实际费用对账。人工事实补证、自动后台调度、非USD实际精度/换汇、真实 Dodo Checkout/退款/费用、邮件投递和OAuth尚未验收。合作费用及结算条款仍待定，真实出款关闭。

参考：[Dodo Payment payload](https://docs.dodopayments.com/developer-resources/webhooks/intents/payment)、[Supabase database functions](https://supabase.com/docs/guides/database/functions)。
