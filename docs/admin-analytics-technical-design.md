# 管理后台数据分析技术设计

## 1. 文档信息

- 对应需求：`docs/admin-analytics-prd.md`
- 目标版本：管理后台数据分析 V1
- 技术栈：Next.js 15、React 19、Supabase Auth/Postgres/Edge Functions、Tailwind CSS
- 统计时区：`Asia/Shanghai`
- 数据口径版本：`1`
- 状态：可进入开发

## 2. 现状与约束

### 2.1 当前实现

- 管理后台是 `nextjs/components/admin/AdminPage.tsx` 中的客户端 Tab 页面，前端通过 `AuthContext` 的 `isAdmin` 控制展示。
- `nextjs/api/client.ts` 已统一封装 `supabase.functions.invoke`，会自动携带当前用户会话；401 会触发全局退出流程。
- `profiles` 提供 `id`、`role`、`created_at`；`divinations` 提供 `user_id`、`created_at`；`payment_logs` 已通过后续 migration 增加 `environment`、`fulfillment_status`、`credited_at`、`provider_amount` 和 `provider_currency`。
- 当前 `getOverviewStats()` 由浏览器分别查询业务表。该方式不适合分析页，因为它无法保证同一快照，并且会扩大用户、占卜和支付数据的浏览器访问面。
- 项目使用 `server/supabase/migrations/` 下的命令式 migration，不使用 declarative schema。
- 当前工作区的 `server/supabase/functions/divination-draw/index.ts` 含用户修改，本功能不得修改、格式化或部署该函数。
- 本机没有本地 Supabase/Postgres 容器，因此数据库验证需要使用 linked 测试/远端事务断言；不能因环境限制跳过数据库权限与口径验证。

### 2.2 兼容性结论

2026-09-07 检查 Supabase changelog 后，与本方案直接相关的变化是：新建 `public` 表逐步不再自动暴露给 Data API。方案显式管理 `GRANT`，不依赖默认权限。Edge Function 保持平台 JWT 校验，并在函数内通过 Auth API 校验用户；数据库敏感聚合函数仅授予 `service_role` 执行。

## 3. 总体架构

```text
用户侧页面
  └─ AuthContext 确认会话且当前路径不在 /admin
       └─ RPC record_daily_activity()
            └─ daily_user_activity（每日每用户一行）

/admin?tab=analytics
  └─ AnalyticsTab
       └─ invoke admin-analytics { days }
            ├─ 平台 verify_jwt
            ├─ auth.getUser(jwt) 校验会话
            ├─ 查询调用者 profile.role
            └─ service_role RPC get_admin_analytics(user_id, days)
                 ├─ 再次校验 profiles.role = admin
                 ├─ 单条 SQL 聚合并补齐日期
                 └─ 返回 JSONB 聚合结果
```

选择 Edge Function 与数据库聚合 RPC 的组合：Edge Function 负责 HTTP、JWT、参数校验、401/403 和安全日志；Postgres 负责时区边界、去重、金额精度、连续日期和同一语句快照。浏览器既不读取原始表，也不能直接调用聚合 RPC。

首期采用请求时聚合，不增加汇总表和 Cron。90 天查询持续超过 P95 2 秒时，再以相同接口契约替换为每日汇总表，前端无需调整。

## 4. 数据库设计

### 4.1 `daily_user_activity`

新增 migration（用 `supabase migration new admin_analytics_v1` 生成文件名）：

```sql
create table public.daily_user_activity (
  activity_date date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  primary key (activity_date, user_id)
);

comment on table public.daily_user_activity is
  'One authenticated product activity per user per Asia/Shanghai calendar day.';

alter table public.daily_user_activity enable row level security;
revoke all on table public.daily_user_activity from public, anon, authenticated;
grant select, insert, update, delete on table public.daily_user_activity to service_role;
```

主键同时满足唯一约束和按日期统计索引，不另建重复的 `(activity_date, user_id)` 索引。首期不记录 IP、User-Agent、设备、页面路径、会话 ID或事件计数。

不开放活动表的普通用户 SELECT。用户不需要读取埋点结果；管理员也只能读取聚合结果。RLS 在 `public` 暴露 schema 中作为纵深防御，即使未来误加表权限，没有 policy 仍不能读取或直接写入。

### 4.2 活动写入 RPC

函数签名：

```sql
public.record_daily_activity() returns date
```

设计要求：

- `SECURITY DEFINER SET search_path = ''`，所有对象使用全限定名。
- 不接受 `user_id`、日期或路径参数。
- 从 `(select auth.uid())` 获取用户；为空时抛出 `insufficient_privilege`。
- 可选检查 `auth.jwt()->>'is_anonymous'`，若产品不把匿名 Auth 用户视为注册用户则拒绝；当前项目无匿名登录，测试仍应覆盖。
- 用 `(now() at time zone 'Asia/Shanghai')::date` 生成业务日期。
- 执行 `insert ... on conflict (activity_date, user_id) do nothing`，重复调用不产生 UPDATE 写放大。
- 返回当天 `activity_date`。首次插入与重复调用对客户端均为成功，唯一冲突不记录为错误。
- 函数内确认对应 `profiles` 行存在。外键也会兜底，但显式检查可返回稳定错误码。

权限必须在同一 migration 中明确设置：

```sql
revoke all on function public.record_daily_activity() from public, anon;
grant execute on function public.record_daily_activity() to authenticated;
```

该函数必须位于 Data API 暴露的 schema 才能由 PostgREST RPC 调用。虽然使用 `SECURITY DEFINER`，其能力只限固定的一次幂等 INSERT，且身份和日期都来自数据库；禁止增加任意参数或动态 SQL。

### 4.3 管理员聚合 RPC

函数签名：

```sql
public.get_admin_analytics(
  p_requester_id uuid,
  p_days integer
) returns jsonb
```

安全约束：

- `SECURITY DEFINER SET search_path = ''`，所有对象全限定。
- 仅允许 `p_days in (7, 30, 90)`；函数内也校验，不能只依赖 Edge。
- 函数第一步查询 `profiles.id = p_requester_id and role = 'admin'`，否则抛出 `insufficient_privilege`。
- 仅 `service_role` 有执行权。即使普通用户伪造 `p_requester_id` 也无法调用。
- Edge Function 传入的 `p_requester_id` 必须来自 `auth.getUser(jwt)`，不能来自请求体。
- 返回聚合 JSON，不返回任何用户 ID、正文、支付 ID 或支付链接。

```sql
revoke all on function public.get_admin_analytics(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.get_admin_analytics(uuid, integer)
  to service_role;
```

函数使用一条包含多个 CTE 的 SELECT 生成完整 JSONB。Postgres `READ COMMITTED` 下单条语句读取同一个 statement snapshot，保证卡片、图表和表格口径一致。函数不得创建临时表或修改业务数据。

### 4.4 时间边界与可索引查询

数据库先计算北京时间日期，再转换为 UTC `timestamptz` 边界：

```sql
v_end_date := (now() at time zone 'Asia/Shanghai')::date;
v_start_date := v_end_date - (p_days - 1);
v_start_at := v_start_date::timestamp at time zone 'Asia/Shanghai';
v_end_exclusive := (v_end_date + 1)::timestamp at time zone 'Asia/Shanghai';
```

原始表必须以半开区间过滤：

```sql
where created_at >= v_start_at
  and created_at < v_end_exclusive
```

分组表达式为 `(created_at at time zone 'Asia/Shanghai')::date`。不能在 WHERE 中只写转换后的日期条件，否则普通时间索引无法有效使用。`generate_series(v_start_date, v_end_date, interval '1 day')` 生成连续日期，聚合结果 LEFT JOIN 后补零。

`isPartial` 仅对 `date = v_end_date` 为 true。`generatedAt` 返回事务中的 `clock_timestamp()` UTC ISO 字符串。

### 4.5 指标 SQL 口径

- 产品 DAU：按 `daily_user_activity.activity_date` 统计行数。主键已保证用户日去重。
- 核心 DAU：`count(distinct divinations.user_id)`。
- 占卜次数：`count(divinations.id)`。
- 新增用户：按 `profiles.created_at` 统计行数。
- 有效订单必须同时满足：`status = 'completed'`、`fulfillment_status = 'fulfilled'`、`credited_at is not null`、`environment = 'live_mode'`、`amount > 0`、`currency is not null and btrim(currency) <> ''`。
- 付费用户：有效订单的 `count(distinct user_id)`；成功订单：有效订单行数。
- 收入：有效订单按 `upper(btrim(currency))` 分组，`sum(amount::numeric)`。不得读取 `provider_amount/provider_currency`，不得跨币种求和。
- `divinationsPerCoreUser` 在核心 DAU 为 0 时为 `0`。
- `coreConversionRate` 在产品 DAU 为 0 或产品 DAU 小于核心 DAU 时为 `null`；否则计算百分数并在 JSON 输出时四舍五入到 1 位。

金额始终在 Postgres 中使用 `numeric` 累加。JSON 契约为兼容图表输出 number，但 Edge 必须拒绝非有限值；该值只用于运营展示，不能用于财务入账或对账写回。

### 4.6 活动采集启用时间

仅有布尔值无法区分“采集前的 0”和“采集后的真实 0”。接口增加：

```json
{
  "activityTrackingAvailable": true,
  "activityTrackingStartedDate": "2026-09-07"
}
```

`activityTrackingStartedDate` 为活动表最早日期；表尚无记录时为 `null` 且 `activityTrackingAvailable = false`。早于开始日期的 `daily[].productDau` 与 `coreConversionRate` 返回 `null`，避免把未采集误报为零；开始日期及之后的无活动日返回 `0`。这是对 PRD 示例契约的必要精化。

### 4.7 数据质量诊断

响应增加非敏感诊断字段：

```ts
interface AnalyticsDataQuality {
  productDauBelowCoreDauDates: string[]
  payingUsersAboveOrdersDates: string[]
  excludedMalformedCurrencyOrders: number
  currencies: string[]
}
```

币种为空的订单不满足收入确认条件；非三位字母币种不进入收入系列，并计入 `excludedMalformedCurrencyOrders`。正常币种统一大写返回。只返回数量和日期，不返回订单标识。任何日期产品 DAU 小于核心 DAU 时保留两个原始值并将转化率置为 `null`。

### 4.8 索引

根据当前访问模式增加：

```sql
create index if not exists divinations_created_at_user_id_idx
  on public.divinations (created_at, user_id);

create index if not exists profiles_created_at_idx
  on public.profiles (created_at);

create index if not exists payment_logs_analytics_live_fulfilled_idx
  on public.payment_logs (credited_at, user_id)
  include (amount, currency)
  where status = 'completed'
    and fulfillment_status = 'fulfilled'
    and environment = 'live_mode'
    and credited_at is not null
    and amount > 0;
```

活动表主键覆盖产品 DAU 查询。上线前对 90 天查询执行 `EXPLAIN (ANALYZE, BUFFERS)`；若 planner 因当前小数据量选择顺序扫描是正常现象，需同时确认大样本统计与索引谓词匹配。不要为每个图表重复增加相似索引。

## 5. Edge Function 设计

### 5.1 `admin-analytics`

新增 `server/supabase/functions/admin-analytics/index.ts`，在 `config.toml` 保持 `verify_jwt = true`。为适配仓库现有 Deno Edge 模式，使用已固定版本的 `@supabase/supabase-js`；不在本功能中迁移全部函数到新的 `@supabase/server` wrapper。

请求：

```http
POST /functions/v1/admin-analytics
Authorization: Bearer <user JWT>
Content-Type: application/json

{ "days": 30 }
```

PRD 的 GET 示例调整为 POST，因为现有 `invokeFunction` 统一使用 `supabase.functions.invoke(..., { body })`。语义仍是只读；响应设置 `Cache-Control: private, no-store`。

处理顺序：

1. CORS OPTIONS 返回仓库统一响应。
2. 只接受 POST，其他方法返回 405。
3. 解析 `{days}`，仅接受数字 `7 | 30 | 90`，返回 400 `INVALID_RANGE`。
4. 读取 Bearer token；缺失返回 401。
5. 用 anon/publishable client 的 `auth.getUser(token)` 远程验证用户；失败返回 401 `UNAUTHENTICATED`。不能把 `getSession()` 或未经验证的 JWT payload 当鉴权依据。
6. 用该用户 JWT 创建 RLS-scoped client，读取自己的 `profiles.role`；非 admin 返回 403 `FORBIDDEN`。
7. 用服务端 `SUPABASE_SERVICE_ROLE_KEY` client 调用 `get_admin_analytics(user.id, days)`；数据库再次验证角色。
8. 校验 RPC 返回结构；成功返回 200。异常记录 request ID、用户 ID 的不可逆短哈希、days、阶段和耗时，不记录邮箱或业务正文。

前端不可访问 service role key。Edge Function 环境缺少 URL 或 service key 时返回 500，并只在服务端日志记录配置键名。

错误契约：

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to view analytics.",
    "requestId": "..."
  }
}
```

仓库现有 `invokeFunction` 只解析顶层字符串 `error`。开发时应将其向后兼容扩展为同时解析 `error.message`，或让该 Edge Function V1 暂时同时返回顶层 `error` 字符串与 `code/requestId`。推荐前者并回归所有现有 API 错误展示。

### 5.2 活动采集调用

`AuthContext` 在有效会话建立后触发非阻塞采集：

- 必须在浏览器确认当前 pathname 不以 `/admin` 开头后调用。
- `TOKEN_REFRESHED` 事件本身不触发；`INITIAL_SESSION`、`SIGNED_IN` 以及用户侧路由恢复可触发。
- 使用模块级 Promise 做 single-flight，并用 `sessionStorage` 键 `analytics:activity:<userId>:<Asia/Shanghai date>` 节流同标签页调用。
- 客户端日期只用于减少请求，绝不能成为正确性边界；数据库生成最终日期并以主键去重。
- 只有 RPC 成功后写 sessionStorage。失败仅记录无敏感信息的 warning，不阻塞会话、导航、占卜或支付；下一次用户侧页面恢复允许重试。
- 多标签页或清空缓存会重复请求，但数据库 `ON CONFLICT DO NOTHING` 将其作为成功处理。首期不做基于 IP 的限流，因为不会增加计数且会引入不必要的个人数据。

建议将逻辑封装为 `nextjs/lib/analytics/activity.ts`，避免把时区、节流和错误策略散落在 `AuthContext`。

## 6. API 契约

### 6.1 TypeScript 类型

```ts
type AnalyticsDays = 7 | 30 | 90
type CurrencyTotals = Record<string, number>

interface AdminAnalyticsResponse {
  timezone: 'Asia/Shanghai'
  definitionVersion: '1'
  generatedAt: string
  range: {
    days: AnalyticsDays
    startDate: string
    endDate: string
  }
  activityTrackingAvailable: boolean
  activityTrackingStartedDate: string | null
  summary: AnalyticsMetrics
  previousDay: AnalyticsMetrics
  daily: AnalyticsDailyRow[]
  dataQuality: AnalyticsDataQuality
}

interface AnalyticsMetrics {
  productDau: number | null
  coreDau: number
  divinationCount: number
  divinationsPerCoreUser: number
  coreConversionRate: number | null
  newUsers: number
  payingUsers: number
  successfulOrders: number
  baseRevenueByCurrency: CurrencyTotals
}

interface AnalyticsDailyRow extends AnalyticsMetrics {
  date: string
  isPartial: boolean
}
```

`summary` 是今日行，`previousDay` 是昨日完整自然日，不受所选周期起点影响。这样 7/30/90 天的卡片日环比一致。若前日为 0，前端显示“—”；金额逐币种比较，缺失币种按 0 处理但前值 0 时仍显示“—”。

### 6.2 响应不变量

- `daily.length === range.days`，按日期升序且连续。
- `daily.at(-1)` 与 `summary`（除日期字段外）完全一致。
- 所有计数为非负整数；百分比为 `null` 或 `0..100`；金额为有限非负数。
- `baseRevenueByCurrency` 只包含大写三字母币种，不提供合计字段。
- 页面所有卡片、图表和表格只能从这一次响应派生。

## 7. 前端设计

### 7.1 文件与路由

- `nextjs/components/admin/AdminPage.tsx`：新增 `analytics` Tab 和图标；通过 URL `?tab=analytics&days=30` 初始化并同步状态。
- `nextjs/components/admin/analytics/AnalyticsTab.tsx`：请求编排、状态机、周期和刷新。
- `MetricCard.tsx`、`ActivityChart.tsx`、`DivinationChart.tsx`、`GrowthChart.tsx`、`RevenueChart.tsx`、`DailyTable.tsx`、`AnalyticsSkeleton.tsx`：按职责拆分，无通用图表抽象。
- `nextjs/api/admin.ts`：增加 `getAnalytics(days)`，调用 `invokeFunction`。
- `nextjs/api/types.ts` 或 `nextjs/api/admin.ts`：集中定义接口类型。
- 双语文案添加到现有语言资源；中文标题遵循 PRD，英文提供等价说明。

页面状态使用明确的判别联合：`initial-loading | ready | refreshing | initial-error | stale-error | forbidden`。请求使用递增 request ID 或 `AbortController`；只有最新请求可更新状态。刷新期间保留旧数据并禁用刷新按钮。

401 继续由全局机制退出并跳转登录，需保留 `redirect=/admin?tab=analytics&days=...`；403 在 Tab 内显示无权限，不渲染旧数据。首次失败显示重试；刷新失败保留旧数据并显示其 `generatedAt`。

### 7.2 图表库

安装固定版本 `recharts` 并提交 `package-lock.json`。Recharts 覆盖折线、柱状图、响应式容器、图例和 Tooltip，且与当前 React/Tailwind 结构匹配。开发前用当前 npm registry 验证选定版本的 React 19 peer dependency。

图表实现要求：

- Y 轴 domain 从 0 开始，人数/次数 tick 为整数。
- 产品 DAU 蓝色实线；核心 DAU 紫色虚线并使用不同点型。
- 产品 DAU 为 null 的采集前日期不补成 0，趋势线留空并显示“未采集”。
- 收入每种币种独立系列与轴标签，禁止生成跨币种总计。
- 自定义 Tooltip 必须提供可聚焦触发元素；Recharts SVG 默认交互不足时，在图表下增加可键盘操作的数据点列表或依赖每日明细表作为完整文本等价物。
- `prefers-reduced-motion` 时关闭图表动画。
- 图表容器有固定最小高度，移动端保持可读；每日表格用横向滚动和 sticky header。

## 8. 测试计划

### 8.1 数据库测试

新增 pgTAP/事务 SQL 测试，固定 UTC 时间夹具或直接插入跨边界时间：

1. `2026-09-06T15:59:59Z` 属于北京时间 9 月 6 日，`16:00:00Z` 属于 9 月 7 日。
2. 同一用户同日重复调用活动 RPC 只有一行；跨北京时间午夜产生两行。
3. 活动 RPC 不接受用户或日期参数；anon 调用失败；authenticated 只能记录自己；表直接 SELECT/INSERT/UPDATE/DELETE 均失败。
4. 同用户同日多次占卜：核心 DAU 1，占卜次数按实际行数。
5. `profiles.created_at` 跨日归属正确。
6. 同用户两笔有效订单：付费用户 1、订单 2、金额相加。
7. test、pending、未 fulfilled、无 credited_at、环境 NULL、非正金额均排除。
8. 基准 USD 与 CNY 分开；provider JPY 不进入基准收入。
9. 非法币种被排除并增加诊断数。
10. 日期序列连续，无数据日补零；采集前产品 DAU 为 null。
11. anon/authenticated 无法执行聚合 RPC；service_role 传普通用户 ID 仍失败；管理员成功。
12. `daily[-1]`、summary 和 previousDay 一致；产品 DAU 小于核心 DAU 时转化率为 null 并有告警。

测试必须 `begin ... rollback`，不得污染生产数据。若 linked 环境没有 pgTAP，使用 SQL `DO` 断言或测试 schema，并在事务中回滚。

### 8.2 Edge Function 测试

- OPTIONS、非 POST、非法 JSON、缺失/非法 days。
- 缺失 token 401、过期 token 401、普通用户 403、管理员 200。
- RPC 失败返回无 SQL/表名/堆栈的 500；日志不含 token、邮箱或业务正文。
- 响应 schema、不变量、`Cache-Control: private, no-store`。
- Deno `check` 与针对参数/响应映射的单元测试。

### 8.3 前端测试

- 默认 30 天；7/30/90 切换和 URL 恢复。
- 慢请求乱序时旧请求不能覆盖新请求。
- 初次 loading、保留旧数据 refreshing、空状态、采集不可用、401、403、初次错误、刷新错误。
- 今日/昨日变化规则，前日为 0 显示“—”。
- 多币种不相加；非 USD 币种有清晰提示。
- 产品 DAU 小于核心 DAU 时显示数据质量告警且转化率为“—”。
- 360、768、1280 像素宽度视觉检查；键盘顺序、焦点样式、对比度、reduced motion。
- 现有后台所有 Tab 与 `getOverviewStats()` 回归。

### 8.4 必跑验证

```text
./init.sh
cd nextjs && npx tsc --noEmit
cd nextjs && npm run build
npx --yes deno check server/supabase/functions/admin-analytics/index.ts
数据库迁移 dry-run / migration list
数据库事务断言和 RLS 探测
EXPLAIN (ANALYZE, BUFFERS) 7/30/90 天聚合
git diff --check
```

只对新增 `admin-analytics` 部署和验证，禁止把工作区 `divination-draw` 一并部署。

## 9. 发布顺序

### 9.1 发布前门禁

- 先确认 `20260901153148_payment_flow_v2.sql` 和 `20260902042017_support_adaptive_payment_currency.sql` 是否已存在于 linked 生产 migration history，并回读 `payment_logs` 列。分析 migration 依赖 `environment`、`fulfillment_status`、`credited_at`；缺列时不得部署。
- 对 linked 数据库执行 `supabase db push --dry-run --include-all`，确认只包含预期 migration。
- 运行数据库 advisors，修复本功能新增的 security/performance 问题；既有问题单独记录。
- 保留 `divination-draw` 的用户改动，不纳入提交或部署命令。

### 9.2 部署

1. 应用数据库 migration：活动表、两个 RPC、权限、索引。
2. 回读对象定义、grants、RLS 和函数权限；执行事务夹具与生产只读聚合核对。
3. 仅部署 `admin-analytics` Edge Function，验证匿名 401、普通用户 403、管理员 200。
4. 部署包含活动采集与分析 Tab 的 Vercel Preview，完成响应式、错误状态和现有后台回归。
5. 部署 Vercel Production。
6. 使用管理员访问线上页面；用普通账号进入用户侧页面两次，确认当天活动只增加一行；完成一次现有正常占卜后确认核心指标变化。
7. 用只读 SQL 核对最近 7 天逐日明细。收入只回读已有 live 订单，不制造真实扣款。

数据库先于代码发布，因为 migration 向前兼容且未接入时不会影响现有流程；Edge 先于前端可避免页面指向不存在的接口。

## 10. 线上观测

上线 24 小时重点观察：

- Edge Function 2xx/400/401/403/5xx、P50/P95 延迟和 request ID。
- 活动 RPC 成功/失败；冲突被视为幂等成功。
- `productDau < coreDau` 日期与活动采集开始日期。
- 90 天聚合 P95、数据库 CPU/IO、慢查询与索引使用。
- 支付币种集合、畸形币种排除数、live fulfilled 订单抽样核对。
- 前端异常、图表渲染失败、空响应和陈旧数据提示。

阈值沿用 PRD：15 分钟内接口 5xx 超过 5 次或成功率低于 99%，90 天 P95 持续超过 2 秒，活动写入成功率低于 99%，或收入/DAU 质量告警出现时立即调查。

## 11. 回滚

- 前端问题：回滚 Vercel 部署或隐藏 analytics Tab。活动采集可独立关闭，不影响登录和业务流程。
- Edge 问题：回滚/删除前端入口，再回滚该 Edge Function。数据库对象保留。
- 聚合口径问题：隐藏对应卡片/图表，修复函数并完成对账后恢复。不得修改支付、积分或占卜记录来“修正”报表。
- 活动采集问题：移除客户端调用；保留已写活动行用于审计，后续通过明确 migration 修复，不直接删表。
- migration 采用向前兼容回滚：应用代码回滚时不 DROP 表、函数或索引。若确认需要清理，另建经备份和审计的后续 migration。

## 12. 风险与后续扩展

- `count(distinct user_id)` 随数据增长会变重；达到 P95 阈值后引入每日汇总表和 Cron，而不是继续堆索引。
- 活动采集由客户端 best-effort 触发，浏览器被立即关闭、离线或拦截请求时会漏记。它适合产品运营 DAU，不是计费或审计依据。核心 DAU仍以服务端成功持久化为准。
- Profile 创建时间是当前注册完成口径；若未来 Profile 补建或迁移，需要单独的数据修复标记，不能把补建日解释为真实注册日。
- 基准收入未扣退款、争议、手续费和税；页面必须保留“未扣退款”命名。净收入需等待可靠退款账本后另行设计。
- 若未来需要匿名访客、渠道、页面路径、Cohort 或事件漏斗，应评估专业产品分析平台；不要把 `daily_user_activity` 扩展为无约束事件仓库。
