# 管理统计 V3：登录 UID 与未登录访客

## 用户可见行为

- 今日登录用户 UV：当天 `page_view` 中非空 `user_id` 去重。同一 UID 跨设备只计一次；共享浏览器的不同 UID 分别计数。
- 今日未登录访客：当天 `page_view` 中 `user_id IS NULL` 的 `visitor_hash` 去重，包含未注册及已注册但未登录的人，无法可靠进一步拆分。
- 今日 PV：所有 `page_view` 行数，包含两种状态；充值专项事件不增加 PV。
- 今日三项流量指标、所选周期登录用户付费率共四张卡；趋势增加未登录访客点线，每日明细增加对应列。中文、英文同步，沿用既有视觉风格。
- 7/30/90 天仍包含北京时间今天；顶部流量卡保持今日值，漏斗及付费率按整个所选周期统计。

两类访客是独立的访问状态统计，不能相加当作总人数。例如 A 未登录访问两页，然后在同一浏览器登录访问一页，再到另一设备登录访问一页：登录 UV=1、未登录访客=1、PV=4。归并匿名到账号会误判共享浏览器，故不做身份推断，也不回写原始事件。

## 数据与接口

复用 `analytics_events.user_id`，由原 `record_analytics_event` 使用认证上下文 `auth.uid()` 确定，不接受客户端 UID。不改变原始采集、浏览器哈希或支付事实。现有带 UID 的历史事件可直接按新口径重新聚合。

新增 `get_admin_analytics_v3(uuid, integer)`，原 V2 RPC 保留用于发布过渡及回滚。返回 `definitionVersion: "3"`，`summary` 与 `daily[]` 增加 `anonymousUv`。没有采集记录的较早日期继续返回 null；已经采集的日期无访问则返回 0。聚合仅 service_role 可执行，内部再次验证请求者管理员身份；固定空 search_path。

漏斗访问与查看充值改为非空 UID 的周期去重数；结账、支付仍用正式环境订单的 UID 去重。登录用户付费率=周期正式支付成功 UID 数/周期登录访问 UID 数。各阶段独立计数，不是同一用户逐步转化的关联查询；零分母、分子大于分母时返回 null。

前端拒绝将 V2 响应显示为 UID 口径，避免前后端版本不一致时误报。Edge Function 校验 V3 字段和今日明细一致性。

## 边界

- 未登录状态不能证明未注册；登录 UV 也不是全部注册用户数。
- 同一人先未登录再登录，可以同时出现在两项中；不提供两项相加的“总 UV”。
- 原始采集的失败不重试、1 秒过滤、白名单路径和浏览器存储限制继续适用。
- 既有外键在账号删除时将历史 `user_id` 置空，这些历史记录只能按无 UID 事件统计，不能可靠还原删除前登录状态。
- 本轮未获得可用图形浏览器，未进行截图级验证。

## 验证与发布

- `server/supabase/tests/analytics_uid_v3.test.sql`：23 项事务断言，覆盖跨设备、共享浏览器、匿名转登录、事件重放、跨日周期去重、充值去重、权限和 V2 兼容。
- 本机无本地 Postgres/Docker：通过 linked Management API 将新函数与测试置于同一个 `BEGIN ... ROLLBACK` 中验证，未持久化远端变更。CLI 可能只显示最后一条查询，验证运行时需收集全部 pgTAP 结果并在任一失败时抛错。
- Deno 接口契约测试、Edge 类型检查、Next.js TypeScript 和带系统 CA 的生产构建。
- 发布顺序：应用迁移 `20260910024352_analytics_uid_v3.sql`，部署 `admin-analytics`，部署 Next.js；随后用真实管理员验证 7/30/90 天页面。发布前需避免新前端连接旧 V2 后端。
- 回滚：先恢复 V2 Edge Function 和 V2 前端；保留 V3 RPC 不影响原版本，无数据回滚需求。

## 2026-09-10 加载失败排查与修复

新前端已要求 V3，但上一轮并未部署迁移、Edge 或前端。真实管理员请求旧 Edge 的 7/30/90 天均为 HTTP 200、definitionVersion=2。前端 getAnalytics 返回 ANALYTICS_VERSION_MISMATCH，AnalyticsTab 忽略该错误码而统一显示“数据加载失败”。数据库回读 V3 RPC 不存在，线上源码仍调用 V2，证据一致。

已按 migration → Edge → Next.js 顺序发布，Edge revision=4、definitionVersion=3；Vercel Production 为 dpl_2Ki6nLRcFQv4PxaX9mTRFUTMtjYB。增加版本不同步专用提示。真实管理员请求、新版前端实际 getAnalytics()、7/30/90 天响应校验全部成功；匿名 401、普通用户 403；数据库 23 项断言通过，权限与迁移历史回读正常。线上资源已包含新标签和 anonymousUv。本地/线上管理页 HTTP 200；无可连接浏览器，截图仍待人工复核。

注意：仓库通用 deploy-nextjs.sh 默认仅发布前端，其 --all 列表也未包含 admin-analytics 或数据库迁移。此功能需使用上文明确的三步发布顺序；本轮未扩大修改整个发布脚本。
