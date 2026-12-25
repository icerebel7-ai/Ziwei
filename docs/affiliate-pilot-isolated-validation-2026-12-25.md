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

## 独立 Supabase 复跑

- 专用 Colima profile 与 Supabase CLI 项目均为 `ziwei-pilot-acceptance`，API 只从本机 `127.0.0.1:55321` 调用。临时项目目录独立初始化，使用 PostgreSQL 15、Auth、PostgREST 与 API 网关。只在此项目做本地 reset、导入仓库 schema 和迁移、创建虚构用户并设定模拟灰度数据。
- 驱动使用本机 Auth 创建用户并取得 JWT，原 handler 通过真实 PostgREST 执行数据库 RPC。两个原 handler 由 Node 承载，经回环 HTTP 互相调用。测试注入 Staging 项目标识作为应用分支选择，HTTP 传输仅允许回环地址。专用随机签名密钥仅在本次测试进程内生成。托管 Edge Runtime 的网关及部署合同未纳入此次正向验证。
- 复跑需要一个空的同名临时 Supabase CLI 项目。将 API 端口配置到 55321，在专用 Colima socket 下启动本地 PostgreSQL、Auth、PostgREST 和 API 网关。在仓库根目录将 `pilot_supabase_dir` 指向该临时项目目录，再运行以下命令。已加载过 schema 的实例须先在临时目录执行 `supabase db reset --local`。

```sh
export DOCKER_HOST="unix://$HOME/.colima/ziwei-pilot-acceptance/docker.sock"
export ZIWEI_PILOT_LOCAL_API=http://127.0.0.1:55321
# 在一次性 Supabase 目录运行 status，只提取本机生成的两项密钥。
pilot_status=$(cd "$pilot_supabase_dir" && supabase status -o env)
export ZIWEI_PILOT_LOCAL_ANON_KEY=$(printf '%s\n' "$pilot_status" | sed -n 's/^ANON_KEY="\([^"]*\)"$/\1/p')
export ZIWEI_PILOT_LOCAL_SERVICE_KEY=$(printf '%s\n' "$pilot_status" | sed -n 's/^SERVICE_ROLE_KEY="\([^"]*\)"$/\1/p')
unset pilot_status
# 从仓库根目录运行。
node scripts/test-affiliate-pilot-local.mjs --all-sql
```

## 其他回归和功能状态

- 复跑隔离 Staging 的 22 项命令 HTTP 通过。18 个分销 SQL 文件有 17 个通过，原 pilot 场景仍因共享数据在原断言处返回 42501。共享名单、restricted 配置和断言均未调整。
- 复跑 Staging Auth OTP 11 项、旧接口 9 项、财务 6 项、报告 6 项、三格式私有回执及重试、签名争议 10 项、签名付款事实 10 组和签名 Webhook 8 项。旧接口驱动使用临时配置副本保存合成凭据，结束后删除副本。
- 标准初始化、29 项 operations、管理访问、归因、批次 CSV、支付事实与时间解析、分享归因、连接隔离 Staging 的 25 页构建、首页 HTTP 200 及登录/注册 SSR smoke 通过。
- 01–07 写入路径票据保持完成。affiliate-001 仍为 in_progress。整体验收尚需确认业务规则与付款前提，并逐单核对真实支付、退款和拒付，验证真实付款、批次对账和未知结果下的付款防重。合成验证不覆盖这些条件。

## 提交后复核

- Standards：正向签名成功后立即核对付款记录与客户余额，退款及争议后再次核对，避免测试终点掩盖中途积分变化。复跑说明补充从专用项目读取本机密钥的命令。
- Spec：保留原 pilot SQL 和 SQLSTATE 约束，HTTP 通过专用签名入口并覆盖异参冲突及重放；临时配置和数据只写入一次性项目。全站构建使用项目既有隔离 Staging 配置。一次性分销库缺少 sitemap 所需的匿名文章授权。
