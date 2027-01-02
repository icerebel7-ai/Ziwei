# 项目进度
## #17 临界订单跨期退损（2026-12-30）

- 当前树与本地 integration/whatsfate-v3.2 1efda2a 对齐。红测发现满 720h 无佣金的订单，已核拒付后迟到的开案仍未决，客服无复算按钮。20261230050000 在签名事件入口对无佣金订单使用渠道成功时刻检查下界，保留同票终态、金额、币种和时间验证。仅处理新投递，历史未决未回填。达人页原只显示日期，现中英刷新可见成熟秒。
- ./init.sh 和 NODE_PATH 指向隔离 pglite 0.6.4、pg、playwright-core、esbuild 的 node scripts/test-payment-window.mjs 通过。再设 REFUND_PG_BIN 为本地 PG 18.4 bin，ORDER_UI=1 SUPPORT_UI=1 同脚本通过。Chrome 390px 中英错误重试、切换权限、刷新、回单及 23:59:59 UTC，期间一次刷新超时，原设置重跑通过。临时 Unix socket 集群创建 anon/authenticated/service_role BYPASSRLS 三角色（仅 service_role 有 BYPASSRLS），node scripts/test-affiliate-batch-race.cjs <socket目录> <端口> 通过。
- A09 双事务消费和受理各先一次，退款先则旧批 failed，提交先则 unknown 保留原号。签名环回 HTTP 先退后付、拒付先终态后开案、付款重送，10 积分归零且仅冲 3800 美分。A22 注册 2025-01-01 UTC，渠道 01-30 23:59:59 成功，跨期退损未付和已付各扣 10 积分、冲 3800，已付 15200 回单不变、结转 −3800，规则快照与成熟时刻不变。01-31 整点不计佣，早于付款的票据仍需核实。限本地合成，未连远程库、生产或真实资金，D01–D07 未签。

## #16 部分退款及拒付（2026-12-30）

- 87e8418 合入集成 6bff0ab。客服查询原单后凭渠道资料填写去重累计损失、剩余净额、费用候选和凭证，仅管理员、test_mode USD。迁移 20261230040000，原批积分按累计比例四舍五入，原批不足拒绝，未归因订单净额填 0。重叠范围需人工核实，服务器校验上下界，费用候选不可中途切换。均为隔离假设，D01–D07 未签，未连接托管服务或真实资金。
- 红绿记录：缺少 RPC、390px 找不到累计损失输入、已核重叠仍冻结导致可用 −38 而非 −57，逐项修复。签名回环 HTTP 两次各退 25，冻结 10 分恢复至 7 再至 5，累计冲回 950 再至 1900 美分。原净额 95，半退按比例和保留费用分别剩佣 19 和 18，重送及同损拒付先终态后开案未重扣，原模拟回单不改，可用 −57 再至 −77。A22 原截止前一秒未付与已付回归保留，注册起 720 小时按渠道成功时刻。
- 复验用 ./init.sh、#8 隔离依赖加 SUPPORT_UI=1 NODE_PATH 指向临时 node_modules 运行 node scripts/test-payment-window.mjs，Chrome 中英 390px 权限、差异拒绝、纠正、刷新。另临时安装 pg 和 @embedded-postgres/darwin-x64 18.4，运行该包 scripts/hydrate-symlinks.js，REFUND_PG_BIN 指向其 native/bin 运行同脚本，含 A09 两种锁序。仅合成身份、私有 socket 和本地 SQL，真实渠道费用、托管权限及完整跨端验收待复核。


## #8 分范围规则提案与复核（2026-12-30）

- 实现 616007c，合入本地集成 fe2a6de 后按序加载 37 个分销迁移与 #9，保留 #4 结转、#6 分享授权和 A17 跨月注册回归。迁移 20261229080000 复用设置命令、请求回执与财务审计，旧 save_rules 禁止直写，已存在的同参回执仍可重放。#9 迁移在缺少 #8 时保留固定 720 小时默认值。历史规则回归改用既存版本夹具，旧写入拒绝另测。
- 本地合成红绿证据：公开命令从不支持提案到可提交、独立复核、同参重放、异参冲突和权限拒绝。A24 渠道时间恰在生效点的复购按 4000 基点，旧单仍保留旧版。注册起默认 720 小时，不含终点。另用合成 744 小时版本验出原固定截断，修复后第 720 小时按 3500 基点，第 744 小时不计佣，旧快照不改。
- A15 客户端传 0 曾让 USD 19.99 入批，修复后被拒。以事务合成时钟验证冻结截止前一秒 19.99、整点 20 入批。模拟开关关闭拒绝送款，打开后可模拟核销，周期内和超限均拒绝。周期按上个已模拟付款批次的创建时刻起算，限额按单批，达人版本优先于全局，均为隔离测试假设，D01–D07 待签。
- 本地复验用 Node 26 和 Chrome。先运行 `./init.sh`、`node scripts/test-affiliate-operations.cjs`（29 项），再运行 `d=$(mktemp -d) && npm install --prefix "$d" @electric-sql/pglite@0.6.4 esbuild@0.28.2 playwright-core@1.66.1 && POLICY_UI=1 NODE_PATH="$d/node_modules" node scripts/test-payment-window.mjs`。含 A06/A17/A21、支付事实、设置、财务、旧限期及成熟期 SQL。后台中文 390px、英文 1360px，过期时间报错、换管理员、刷新恢复、独立审批通过。23514 为预期非法时间。
- 浏览器运行实际后台组件、样式、命令 Edge 和 SQL，合成语言、认证、灰度及传输，签名支付走回环 HTTP。PGlite 单连接，未访问远程数据库、生产或资金。托管鉴权、并发、四端完整 A24 和正式参数签认待集成验收。

- #8 集成复验（fe2a6de + 7cdbfc9）：./init.sh、29 项操作、POLICY_UI=1 全序 A06/A17/A21/A15/A24、拒自审、独立审批、旧入口拒写、中英后台均通过。私有 PG 18.4 依次加载分销及支付窗口迁移，设置、财务、旧限期、成熟、演练、报表、模拟回单 SQL 和 A04 双连接通过。周期起点和单批限额仅作模拟，未签认或放行。

## #6 达人资格与长期链接（2026-12-30）

- 已快进到集成 204eacd。沿用管理员账号搜索、保存命令及身份审计，新增目录资格预览，达人页和后台均需服务端 can_share 明确授权。迁移 20261229060000 保留受限环境的身份及历史试点成员为演练资格，解除灰度不会自动转正。正式转正需另行授权，未改候选期限、优先级或 D01–D07。
- 红测：解除限制后演练码能换取 token，390px 合成接口下演练身份仍显示一个链接输入框。修复后本地 PGlite 0.6.4 合成 Auth/Profile、支付外壳加载分销迁移和 #9，依次运行 server/supabase/tests/affiliate_{identity,attribution_deadline,partner_access,admin_settings_command}.test.sql 均通过。A05 覆盖非管理员、灰度拒绝、手填与链接、老客回跳、暂停及终止，两个注册保留同一财务身份。
- 按下方 #9 命令运行 scripts/test-payment-window.mjs，A17 以 2024-10-01 的同码两次访问、真实绑定后模拟 2025-01-01 和 02-02 两个 Auth 注册时刻，02-03 同一渠道成功时间各发 10 分，佣金分别 0 和 1 笔；A06/A21 与原支付事实 SQL 通过。
- ./init.sh、referral 19、admin access 6 通过。本地 Chrome 390px 实际组件和样式、合成会话及 API，中英 18 项状态与错误展示、6 项刷新及重试通过。未连接托管服务，完整四端及签认后灰度范围待集成复验。

## #9 签名支付通知（2026-12-30）

- 基线 d0058bd，./init.sh 通过。Node 26 复验 `d=$(mktemp -d) && npm install --prefix "$d" @electric-sql/pglite@0.6.4 && NODE_PATH="$d/node_modules" node scripts/test-payment-window.mjs`。仅随机回环 HTTP，合成 Auth/Profile 和 Supabase 传输适配，真实 Edge 处理、支付与分销 SQL，内存库串行执行。
- A21 红→绿，注册起第 720 小时佣金 1→0，仍到账 10 分，起点和结束前 1ms 迟报均 1 条，缺时刻待核。A06 失败后成功、账本故障 500 后重传、迟到取消、异参 409，单笔仅一次发分及佣金。首报 USD 100 报成 0.01 从 200 改为 409，零发分。原 payment fact SQL 全过，调整合成注册与复购日期以保持期内。
- 范围为 AFFILIATE_ENABLED=true 的 test_mode，未改旧关闭分销路径、生产限制、演练旧规则或签认 D01–D07。托管及双连接并发待集成验收。

## #2 未送批次退款撤销（2026-12-30）

- integration/whatsfate-v3.2 d0058bd。仅修改渠道事件 RPC 中的批次更新，保留试点检查。未送批次沿用 failed，释放整批并保留原明细、审批审计。已提交转 unknown，不改历史未知批次。
- ./init.sh 通过。隔离 PostgreSQL 16（禁网络、48132 私有 socket，合成 Auth/Profile/payment_logs，测试库 restricted=false）运行分销迁移。affiliate_finance 新断言先报 unsent batch not released，迁移后通过，含 36−18、20 顺延、10 重建、拒绝旧页、重复事件与再审批。affiliate_refund_fact_guard、affiliate_dispute_event_order、affiliate_pilot_isolation 均通过。
- A02 复验用空测试库执行 affiliate_finance.test.sql 到首次批准重放后结束 DO 并提交。会话 A 在事务内用 affiliate_batch_command 提交 approved 3600；B 调 record_affiliate_provider_event 退款 5000，pg_blocking_pids 确认 B 等 A 后提交 A。结果 unknown|3600|1|VERSION_CHANGED（原批、金额、锁定分录数、旧页重送）。现有模拟路径以批次 UUID 定位，独立出款参考号仍待付款任务。未改计佣规则、演练 UI 或签认 D01–D07。

## 分销整合版双版本发布（2026-12-28）

- 将旧 Web 与新命令、回执、签名入口分开。生产只增加新路由和 v2 签名 RPC，旧入口与既有专用回执可供 Web 回退。
- 隔离生产基线通过原回执重放、旧版写入、新版命令及回退旧版写入；19 套分销 SQL、客户端回归及三个新 Edge 类型检查通过。发布顺序见 docs/affiliate-rehearsal-rollout.md。
- 生产源码 `65c7a10` 已切换到 `dpl_FVSVmJ19bgd8DCodHgPW1zW3oZQS`，生产 Edge 新旧入口均 ACTIVE v1。原 Web 回退目标 `dpl_2Rpmy37X3Kj3xmWqMGydJiLavc21`。Staging 托管命令 22 项及私有回执上传重放和下载通过。生产浏览器同达人两期均已对账，原回执 `7a55` USD 36、后续按原号查款回执 `a76b` USD 18，数据库复核 `restricted=true`。

## 后续结算整合入 v1.0.0（2026-12-27）

- 选择性移植 `ef42ba1`，保留 v1 API、Edge、工作区授权及共享/专用两种回执格式。不合并旧生产基线分支。
- 在本地 PostgreSQL 两个隔离数据库分别加载原 v1 共享回执和原生产专用回执的演练 SQL。两套均先观察到新增用例失败，再迁移并通过原有及新增 SQL、迁移前建单/付款回执重放、异参冲突、两个会话并发追加只成功一次、双人复核和先未知后查款。原与后续模拟回执分别为 USD 36.00、USD 18.00。Auth/Profile 外壳为合成，未使用生产或托管数据库。
- 初始化、25 页 Webpack 构建、演练 Edge 类型检查、管理员访问 6 项、分销命令 29 项、归因 19 项、批次 CSV 及签名付款事实 10 组回归通过。
- 本次仅提交和推送源码，不部署。部署前仍须按演练发布文档核对目标已安装的迁移和生产基线。

## 独立管理员分销结算演练（2026-12-25）

- 增加独立演练入口 `/admin?tab=rehearsal`，由 Web 构建标志、管理员角色和专用工作区成员授权控制。合成归因、到期、制单、单人/双人复核、模拟付款、冲回和未知查款保留在私有演练记录。
- 隔离 Staging 仅应用 `20261225142538_affiliate_rehearsal.sql` 并部署 `affiliate-rehearsal` ACTIVE v1。SQL 和托管 HTTP 均通过，两个真实登录会话用 390px 制单和桌面复核跑通未知查款、退款和回执。一次性数据库重跑分销 SQL 19 项及原签名 HTTP，Deno 检查、初始化、25 页构建和客户端分销回归均通过。
- 同站发布和回退步骤见 docs/affiliate-rehearsal-rollout.md。生产仍待确认项目、两位管理员 Auth UUID 和发布窗口。affiliate-001 保持 in_progress。

## 达人分销写入路径评审修复（2026-12-25）

- 批次成功响应后释放创建请求号，响应中断仍用原请求号。批次版本冲突和非法状态转换写入终态回执，原请求重放返回原冲突。
- 私有回执使用命令信封并合并同页面的并发上传；注册归因绑定使用同一 operations 模块的领域入口和服务端命令回执。Edge 暂时兼容旧客户端，发布顺序是数据库迁移、Edge、Web。
- 演练面板补齐签名争议入口及中英文目录；专用 Edge 支持 CORS 预检。UI 签名事件根据数据库规范化事实重放，独立签名投递继续验证原始请求。
- `./init.sh`、25 页构建、operations 29 项、归因 19 项、CSV、隔离 PGlite 分销 SQL 18 项和签名 HTTP 回归通过。HTTP 回归覆盖相同规范化事实重放、预检及过期批次请求在状态变化后继续冲突。归因 SQL 验证首次绑定、同参回放和异参冲突。
- 2026-11-03 的生产灰度是写入路径票据前的既有部署，出现在旧评审基准范围内。评审修复未执行生产迁移、部署或配置变更。托管正向验收、业务确认和真实付款核对仍待完成，affiliate-001 保持 in_progress。

## 托管分销签名入口复核（2026-12-25）

- Staging 专用入口 ACTIVE v2，实际 HTTP 405、无授权 401、合成 JWT 加无效签名 401。只读查得 restricted=false、7 名启用成员、74 条达人记录在名单外。托管正向验收受共享配置与数据门槛阻塞。Owner 待确认事项见 docs/affiliate-pilot-isolated-validation-2026-12-25.md。

## 分销灰度隔离验收补证（2026-12-25）

- 在一次性本地数据库原样复跑 pilot SQL，分销 SQL 18 项全部通过。原 Edge handler 的签名正向 loopback HTTP、重放及失败分支均通过。共享 Staging 仍保留原 42501 数据门槛。证据见 docs/affiliate-pilot-isolated-validation-2026-12-25.md。
- 专用 Colima 与 Supabase CLI 项目复跑通过 18 项原始分销 SQL。正向签名链使用本地 Auth JWT、真实 PostgREST 和回环承载的原 handler，并断言付款记录与客户余额均未发积分。
- 复跑标准初始化、隔离 Staging 的 25 页构建、首页与登录/注册 SSR、22 项命令 HTTP。专用 Colima 验收结束后已停止。
- affiliate-001 保持 in_progress。真实支付、付款核对和业务确认仍待整体验收。

## 达人分销写入路径票据 07 已验收（2026-12-25）

- 付款事实同步与演练写入已迁入统一接缝，旧平铺写入关闭。隔离 Staging 的增量迁移、Edge 部署及可运行回归见 docs/affiliate-write-path-ticket-07-validation-2026-12-25.md。
- 现有 01–07 写入路径票据收尾。affiliate-001 保持 in_progress，整体功能清单仍包含真实付款验证和业务确认等条件。pilot 正向 HTTP 与既有 42501 场景未覆盖。

## 达人分销写入路径票据 06 已验收（2026-12-25）

- 私有回执、批次明细与 CSV 已迁到统一接缝。隔离 Staging 回执及报告证据见 docs/affiliate-write-path-ticket-06-validation-2026-12-25.md。
- affiliate-001 保持 in_progress。下一张为 07。

## 达人分销写入路径票据 05 已验收（2026-12-25）

- 模拟批次创建、状态变更和服务端复核快照已进入统一接缝。隔离 Staging 命令、过期冲突及失败释放证据见 docs/affiliate-write-path-ticket-05-validation-2026-12-25.md。
- affiliate-001 保持 in_progress。下一张为 06，07 等待 06。

## 达人分销写入路径票据 04 已验收（2026-12-25）

- 退款与争议复核及暂停订单释放已进入统一写入接缝，隔离 Staging 的并发、重放、冲回和权限验收通过。证据见 docs/affiliate-write-path-ticket-04-validation-2026-12-25.md。
- affiliate-001 保持 in_progress。下一张为 05，07 等待 05 和 06。

## 达人分销写入路径票据 03 已验收（2026-12-25）

- 达人资格、佣金规则和费用草案已迁入统一接缝。隔离 Staging 应用增量迁移及部署 affiliate Edge，见 docs/affiliate-write-path-ticket-03-validation-2026-12-25.md。
- affiliate-001 保持 in_progress。下一张为 04，05 和 06 也已满足前置条件，07 等待 04–06。

## 达人分销写入路径票据 02 已验收（2026-12-25）

- 净额复核版本、请求身份与权限、明确重试、显式新意图及模拟待回执合同已验证。仅在隔离 Staging 应用两项增量迁移并部署 affiliate Edge。见 docs/affiliate-write-path-ticket-02-validation-2026-12-25.md。
- Staging HTTP 13 项，SQL 16/17，旧 HTTP/API 9 项，operations 19 项，管理访问 6 项、归因 19 项、CSV、Next.js 25 页构建和标准初始化通过。全量回归中的 pilot 场景仍因既有数据前置条件 42501 未覆盖。
- affiliate-001 仍为 in_progress。票据 03–06 的共同前置已完成，07 在其后处理旧平铺请求。

## 达人分销写入路径票据 01 已实现（2026-12-25）

- 实现 `01-safe-net-verification-seam`：浏览器 affiliate operations module（请求号复用、在途双击合并、字段校验、稳定结果、成功后刷新）、新 `verify_net` 命令信封、私有命令记录与事务级 advisory lock、Edge 结果映射，以及迁出的 `AffiliateVerifyNetPanel`。旧平铺 `verify_net` 请求保留迁移窗口，新视图只走 operations module。
- 新迁移 `20261225120000_affiliate_verify_net_command.sql`、SQL 测试、HTTP/Staging 驱动与 i18n 文案已提交。只为隔离 Staging `nxugldclbeeuhkwoyewg` 应用迁移并部署 `affiliate` Edge；生产未迁移、未部署，真实付款未启用。
- 验证：`./init.sh`、Next 25 页生产构建、模块 11 项、Staging HTTP 10 项、新 SQL 命令测试（含字段级业务输入原因、强制回执失败后的整体回滚）通过；其他既有 affiliate SQL 回归除 `affiliate_pilot_scenarios.test.sql` 外通过。该测试因 Staging 同时存在非灰度虚构数据，在进入新命令前的既有 `assert_affiliate_pilot_dataset()` 前置条件失败。旧 `test-affiliate-staging.cjs` 的 9 项断言通过，但脚本末尾回写本机配置被沙箱拒绝，未计完整通过。Security Advisor 仍为原 13 项既有 WARN，无新对象发现。证据见 `docs/affiliate-write-path-ticket-01-validation-2026-12-25.md`。
- 票据 02 仍待完成：版本/审批冲突、账号切换晚到响应、未知外部结果与集中清理；硬刷新后的 requestId 生命周期、业务校验字段级原因和移除旧平铺写入路径也未完成。`affiliate-001` 保持 `in_progress`。

## 达人分销写入路径 V3 规格（2026-12-25，仅规格）

- 用户选择架构评审候选 03，并要求以 PRD V3.0 为优先参考；技术方案基于历史快照，与当前代码的差异不当作目标规则。已生成 `.scratch/affiliate-write-path/spec.md`，`Status: ready-for-agent`，覆盖唯一浏览器写入接缝、requestId 幂等契约、现有写入迁移及后续 V3 命令家族约束。
- V3 后续工作流（达人档案/协议、退款案件、半月结算、独立复核、线下付款）不在本规格实现范围；明确未改 30 天冻结、净额计佣、单一 admin 或仅模拟付款，也未启用真实付款。PRD 中 14/15 天、$20 门槛和截批时刻须由服务端按确认后的策略版本决定。
- 仓库没有 issue tracker 配置（无 `docs/agents/issue-tracker.md`），`gh` 也未登录；本规格按 skill 的内置本地 Markdown 约定保存，未创建 GitHub issue。正式发布前需运行 `setup-matt-pocock-skills` 配置 tracker，再迁移为单一 issue。
- 未改应用代码或数据库。此前本轮开工 `./init.sh` 通过，归因 19 项、管理入口呈现 6 项和批次 CSV 检查通过；`affiliate-001` 保持 `in_progress`。
- 用户确认了 7 张垂直切片及依赖后，票据已按本地 Markdown 约定发布到 `.scratch/affiliate-write-path/issues/01-...` 至 `07-...`，均 `Status: ready-for-agent`。02 依赖 01；03–06 在 02 后并行；07 等待 03–06。尚未开始实现。
- 逻辑原型已在独立分支 `prototype/affiliate-request-lifecycle` 提交（`b7f7936`），未并入 `v1.0.0`，也没有把原型里的行为当成已验证决定。

## 正式站三账号受限灰度已发布并验收（2026-11-03）

- 用户明确授权三个现有管理员同时开通达人，保留原role；正式站仅这三个Auth UUID可使用分销Edge，数据库目标/自动路径隔离及私有桶已安装。19迁移经原子ROLLBACK及场景全链断言后COMMIT；仅部署affiliate、affiliate-receipts、affiliate-pilot-events，未部署真实Checkout/Webhook，未更改原live_mode。
- 新增当前时间虚构客户/订单场景，actor+request UUID幂等；客户无密码/identity、邮箱未确认且永久禁用，不进入Edge操作员名单。专用签名入口无积分履约调用；模拟到期只作用于登记样本，保留真实原到期和审计，不伪造历史规则。
- init.sh、TypeScript、管理访问6项、归因19项、Deno5项、三函数check、25页生产Webpack构建通过。Staging真实HTTP验证无效签名、成功、重复、场景重试、当前佣金及积分不变。生产回滚演练包含净额/模拟到期/月结。
- 生产真实API验收三账号资格、独立虚构$100订单、$5费用、$38佣金、模拟已付批次、私有虚构PDF、$50签名退款及$19冲回通过；三账号role及credits完全不变，订单credited_at为空。生产回读restricted=true、operator_count=3、payoutsEnabled=false、payment_environment仍live_mode。
- 首次部署dpl_z62X5PaMue2239BHUF1RaJmEvLvr及手机对比度修订dpl_4QpeUPVD8CbyoNuVBhxxYtxWTyo2均READY并绑定www。浏览器真实创建/成功a8903f82-1361-4e3d-9dc6-dc7ee2c4f25d，待用户核实净额；现有完整样本665d2ef9、批次519ee0cd可查看。
- 手机英文320/中文390新面板文字及换行已目视复核，document宽等于viewport；达人中心已读到真实受限模拟数据。最终修订dpl_ASTsN9v8WDzRn2PFe8ZLWhq12ysN已READY并绑定www（CLI轮询fetch失败后单独inspect核实成功）。已目视确认达人灰度说明、无推广复制入口、中文390批次与私有回执可读且页面无溢出。流程与证据见docs/affiliate-production-pilot-2026-11-03.md。
- 仍欠真实新注册/普通非admin达人、邮件/OAuth、Dodo真实Test外部联调、实际费用/合作条款及真实转账验收。旧Staging回执诊断清理仍欠；affiliate-001保持in_progress。生产未写CLI migration history，禁止全量db push/重装；只按已安装manifest增量更新。


## 正式站指定账号灰度准备（2026-11-03，未部署）

- 用户指定三个邮箱参与正式站灰度；只读核对生产Auth均存在且邮箱已验证，三个现有profile角色均为admin，未改角色。生产未发现affiliate表。
- 本地新增共享pilot守卫：生产按服务端Auth UUID配置白名单、无配置默认拒绝，未知项目拒绝；两支分销Edge接入守卫，生产匿名归因动作关闭。Deno check及边界测试通过。尚未部署、未写生产配置。
- 独立审查确认仅调用者守卫不足：还须限制admin操作目标和overview/search范围，隔离全局sync任务、profiles/payment触发器及webhook自动路径，强制分销测试数据为test_mode并保持原全站支付环境。前端后台标签/工作区还需根据服务端资格显示。当前改动只是安全准备，不能打开生产分销开关。
- 下一步先完成目标/自动路径数据库隔离及前端门禁，Staging实测后再审查生产增量迁移。禁止全量db push或直接部署新版支付webhook。真实付款关闭。

## 生产构建字体模块兼容修复（2026-11-02）

- 用户报告部署无法解析 @vercel/turbopack-next/internal/font/google/font。最小修复 nextjs/package.json 的 build 为 next build --webpack，保留 Inter 与页面样式，不安装内部模块。
- ./init.sh、生产配置且NEXT_PUBLIC_AFFILIATE_ENABLED=false的完整Webpack构建通过，25页生成成功；字体网络请求重试后成功。尚未确认Vercel重新部署成功，仍需线上验收。数据库及付款配置未改。

## 生产前端关闭分销发布准备（2026-11-02）

- 用户授权第一批生产前端发布：生产配置构建、分销入口关闭、原功能回归，不含生产数据库或Edge变更。核对Vercel项目prj_xrUBVRd9XEN8sx2eWPT9adwN9gqp；生产env列表仅Supabase URL/anon，无分销开启项；本地.env.local URL为生产项目，vercel.json API重写同样指生产。
- NEXT_PUBLIC_AFFILIATE_ENABLED=false生产构建25页通过；归因19项、管理访问5项及diff检查通过。vercel --prod --yes --build-env NEXT_PUBLIC_AFFILIATE_ENABLED=false发布被Not authorized拒绝，whoami也失败；没有获得成功部署ID，不能称已上线。需恢复Vercel登录/项目部署权限后重试并做线上回归。未操作生产数据库或真实付款。

## 回执最终界面复验（2026-11-02，最新）

- 标准独立Staging构建重跑通过，25页成功，无需改构建配置；./init.sh通过。重启Staging预览3110。
- 管理回执中英文320/390实际视口目视复核，页面scrollWidth等于clientWidth；视口复位。英文浏览器虚构PDF上传成功，上传中input禁用，成功后原生文件输入清空已验证。先前上传中切文件竞态修复已实测。
- 仍需旧无key/abandoned记录诊断和受控恢复清理；达人端新回执完整双语手机组合及真实外部联调未完成。真实付款关闭，生产未操作，affiliate-001仍in_progress。

## 私有回执幂等恢复（2026-11-02，最新）

- 新迁移 20261102010000 和 Edge 仅应用独立 Staging；按管理员和请求 UUID 绑定批次/文件指纹，重复与并发重试复用记录，内容冲突拒绝。上传结果不明不再 abandon；重新读取私有对象验证后才确认。前端保留重试编号，上传时禁用选文件并清空成功后的原生输入。
- SQL 事务及真实 HTTP 验证通过：写对象后响应丢失、重复完成、并发同键、内容冲突、文件篡改、撤权、批次及账本不变；原私有回执HTTP/三格式下载及CSV回归通过。5 MiB成功，超1字节拒绝。浏览器文件访问恢复，管理员虚构PDF上传成功。独立审查的文件选择竞态已修复，TypeScript通过。
- 最后一次构建停在编译阶段无输出，已中止，未计通过；此前25页Staging构建通过。仍欠最终UI改动复核、完整双语手机验收及旧无key/abandoned记录诊断与清理；不宣称回执全项完成。真实付款关闭，生产未操作。affiliate-001保持in_progress。

## 私有模拟回执实施中（2026-10-31，最新）

- 新增私有附件及授权/审计，仅 simulation 批次；管理员上传，管理员与所属达人逐次授权下载，内容/对象键不进 CSV，上传不改付款状态。迁移 20261031131000、私有桶与 Edge 仅应用独立 Staging；不全量 db push。详细证据及启动见 docs/affiliate-private-receipts-validation-2026-10-31.md。
- SQL 事务回滚、真实 HTTP 越权/撤权/私有桶直读拒绝/篡改拒绝与三格式 SDK 下载通过，批次和账本不变；达人浏览器 JPEG 下载及中文 320px 通过。init.sh、Deno、CSV 回归、25 页 Staging 构建通过。
- 未完成：Chrome 扩展文件网址访问在用户表示开启后仍报未启用，应用内浏览器会话无法接管，网页上传未验证；需补双语/手机及失败并发验收。存储与数据库非原子，中断可能留下 pending/私有孤儿，缺诊断、幂等恢复/清理；不得用于真实凭据。affiliate-001 in_progress。预览临时端口3112；标准启动 ./init.sh，Staging脚本端口3110。

## 批次手机视口补验（2026-10-31，最新）

- 补验管理员英文 320×640 和中文 390×844：正常批次的金额、明细与历史 40% 规则目视可读；浏览器 innerWidth 分别为 320/390，scrollWidth 与 clientWidth 均相等。视口复位。结合上轮两组和达人明细，批次明细手机与异常导出禁用尾项已验收。
- ./init.sh 通过，仅连接独立 Staging，未触发真实付款。下一子项为私有模拟回执；真实外部支付、实际费用及合作条款仍未验收，affiliate-001 保持 in_progress。

## 批次明细浏览器复验（2026-10-31，最新）

- 浏览器控制恢复，独立 Staging 预览 3110 启动；标准 ./init.sh 通过。管理员查看异常批次 78be3cb8，提示组成不完整，CSV 按钮禁用；正常失败批次 42fa2da4 显示 USD 36.00 和历史首单 40%。
- 虚构纯达人账号登录后，仅显示自己的模拟批次 994cf66a，展开明细及历史 40% 规则成功。中文 320 和英文 390 的批次规则可见，页面 scrollWidth 等于 clientWidth；达人中文 320 同样无整体溢出。视口已复位。中文 390、英文 320 仍需单独复核（切换标签后的视口覆盖未按预期生效），不宣称全部手机组合完成。
- 仅使用独立 Staging；未操作生产或真实付款。affiliate-001 仍 in_progress。下一步补齐剩余视口组合，然后继续私有回执。标准启动 ./init.sh；Staging 预览 node scripts/run-affiliate-staging.cjs --production。

## 批次明细、CSV与用户查找（2026-10-30，最新，浏览器尾项待验收）

- 复连检查：用户已确认重新连接；本轮刷新CUA运行时并重新发现后仍无apps/browsers，无法操作页面。init.sh、CSV检查通过，预览HTTP200；手机/达人侧尾项仍未验收，未改变功能完成状态。

- 已实现并仅部署Staging：service-only reports RPC、管理员literal用户搜索/明确选择、按持久batch_items的历史明细、精确字符串金额/BigInt、历史规则快照、每次导出重新授权、公式防护的simulation CSV。管理员批次显示达人标识，异属/缺失组成不泄漏且禁止导出。
- 新migration20261030073728及affiliate Edge已应用/部署独立Stage。SQL与真实HTTP6组、CSV纯函数、init/TypeScript/25页Stage构建通过；Advisor原13WARN无分销发现，多Agent独立审查通过。浏览器完成搜索选人、失败批次USD36.00/原40%规则展开，实际CSV下载文件已核验，下载后批次仍failed/simulation=true。证据见docs/affiliate-reports-validation-2026-10-30.md。
- 浏览器下载观察器超时后连接消失（cua inventory为空）；已异步请求用户重连。仍欠新批次组件中英手机390/320、incomplete禁导出与达人侧浏览器复核，不能称完整UI验收完成。SQL/HTTP已验所有权、角色撤销和异属过滤。接续先恢复浏览器完成这一个子项，再进入私有回执，勿直接跳新功能。
- 上一支付事实子项已提交4d957b2；当前报告子项安全保存但整体affiliate-001仍in_progress。标准 ./init.sh，最新Stage生产预览3110（node scripts/run-affiliate-staging.cjs --production）；localhost为虚构管理员。真实付款关闭，prod未变，Stage无CLI migration history不可全量db push。


## 支付事实与可靠补偿（2026-10-30，最新）

- 完成当前单一子项：私有付款事实/指纹/变体、实际provider_paid_at与credited_at分离、商品/会话/身份/金额/环境校验、持久佣金任务、积分故障隔离及后台sync恢复。未知/冲突/错序与历史不一致保留待核，真实付款恒关闭。
- 两迁移20261030025854、20261030031611及payment-webhook仅应用/部署Staging。多Agent独立审查收敛跨webhook冲突、双客户冻结、旧快照及队列公平性。真实SQL故障注入/101阻塞任务、签名支付10组/退款8组/争议10项、三组财务SQL回归通过。主修正HTTP夹具本机时钟偏差及旧历史测试无时间夹具，未改弱守卫。详情 docs/affiliate-payment-facts-validation-2026-10-30.md。
- 管理端新增任务与待核诊断（达人不可见）；浏览器实际补偿重试通过，中英桌面/390/320px、键盘列表滚动通过，最终重新加载无新增console错误。归因19/管理访问5/规范化与时间检查、init.sh及Staging25页构建通过；Advisor原13WARN无分销发现。虚构管理员预览localhost:3110，视口已复位。
- 下一项：批次明细/CSV及站内用户查找，再补私有回执与实际费用对账。人工补证、自动调度、非USD及真实Dodo/邮件/OAuth尚未验收；affiliate-001保持in_progress。标准启动 ./init.sh，勿把Staging构建直接部署生产，勿全量db push（Stage未建立CLI migration history）。


## 争议身份与乱序终态（2026-10-30，最新）

- 继退款核对完成后，串行完成第二子项：新v2事件RPC显式保存发生时间、旧7RPC保留未知；按跨状态dispute身份核对、矛盾终态冻结、已审核终态接纳较早晚到事实、较新/缺时继续冻结、纯loss金额精确核对。退款混合和多loss仍保守待核。
- 主Agent修复Edge发生时间解析，含时区/非法日历/未来边界；按事件类型读取退款或争议ID。新迁移20261030024407及payment-webhook仅应用/部署Staging，无生产变化。独立Agent实现与审查，实际SQL14笔虚构订单、最终签名争议10项、时间解析、签名退款8组、退款SQL及原finance回归通过。Advisor仍原13WARN无分销发现，init.sh及diff检查通过。详情 docs/affiliate-dispute-validation-2026-10-30.md。
- 下一项优先支付成功事实收件箱、真实付款发生时间与规则/成熟期、商品会话验证及可恢复佣金任务；其后批次明细/CSV、私有回执。当前缺失或冲突事实人工补证未实现，继续冻结。真实Dodo/邮件/OAuth、费用与合作条款仍待验收，affiliate-001保持in_progress，真实付款恒关闭。标准重启 ./init.sh，本地Staging预览3110未变。


## 退款事实核对与冲突守卫（2026-10-30，最新）

- 已完成本轮资金安全子项。原少填累计漏洞以签名HTTP红灯复现；两次新迁移仅应用Staging，严格distinct退款累计、冲突留证、跨付款冻结、统一capture/净额/释放/审阅待核检查，混合退款拒付双向阻断。详细命令、边界见 docs/affiliate-refund-validation-2026-10-30.md。
- 多Agent实现及独立审查；真实HTTP发现service_role缺私有schema USAGE，使用第二迁移修复并保留第一已执行版本。新SQL及原finance/limited/historical三组回归通过；签名模拟8组、并发账务6项、归因19及管理呈现5项通过，Advisor仍原13WARN、无分销发现。未改生产或真实出款。
- 下一项：纯争议金额/资源身份与乱序终态，再补支付成功事实发生时间、可靠收件箱和批次明细/CSV。整体affiliate-001仍in_progress；真实Dodo/邮件/OAuth和资金规则未验收。标准重启 ./init.sh；本地Staging预览3110。


## 分销注册验证码验收（2026-10-30，最新）

- 完成单一子项：托管 Auth 验证码与分销归因。新增 scripts/test-affiliate-auth-staging.cjs，固定唯一 Staging 项目；虚构账号、generateLink 生成但不投递验证码，OTP/密码/令牌不输出不保存。独立 Agent 只读审查后补充验证门禁及最终余额断言。
- 发现 Staging OTP 为8位，AuthPage 限制6位；改为接受6或8位数字、输入上限8，移除中英文固定6位提示。服务器验证及邮箱确认保持开启。
- Staging 实跑11项通过：错误码/正确码/已消费码、会话核验、10积分幂等、积分邀请与现金归因叠加、注册固定归因及老客不可补绑。开工和收尾 init.sh、归因19项及积分邀请19项通过；默认及Staging生产构建均通过（25页），Staging预览重启端口3110。真实邮件送达、完整网页注册、OAuth仍未验证；未部署生产或转账。
- 已清理上轮留下的两个0字节迁移占位文件，尚未实现：affiliate_reports、affiliate_refund_event_reconciliation。下一项优先退款累计核对及乱序争议事件，其后支付事实时间与批次明细CSV。整体 affiliate-001 保持 in_progress。


## 站内分销测试版集成与验收（2026-10-29，最新）

- 继续用户已授权的多 Agent 实施，已接入原后台分销标签、独立达人中心、Header 入口；30 天服务端候选/单次注册 intent/手输优先/老客排除/积分叠加、测试佣金规则/账本/退款/模拟月结已实现。完整范围、证据、重启及外部待办见 `docs/affiliate-staging-validation-2026-10-29.md`。
- 已在唯一允许写入的 Staging `nxugldclbeeuhkwoyewg` 准备仓库基线并应用分销迁移，部署 affiliate/payment-webhook/referral。数据库相关 SQL 实际执行通过，HTTP身份9项、并发账务6项、签名模拟事件6项通过；客户端归因19项、原邀请19项、AdminPage权限呈现5项通过。生产环境未迁移或部署。
- 已修复截止窗口续期、匿名限流和清理、并发首单/批次、未知付款证据、终止前历史漏单及暂停审阅、切账号旧管理数据泄漏。登录未水合原生提交改 POST+未就绪禁用；虚构测试密码已重置。安全Advisor无分销对象告警，原库13项WARN单独记录。
- 浏览器已走通后台规则/资格/模拟批次回执、同账号双入口、纯达人私有订单及后台拒绝；中英及390/320px布局通过。当前预览为 `node scripts/run-affiliate-staging.cjs --production`，端口3110；管理员 localhost、达人127.0.0.1，虚构账号保存在本机 `~/.config/ziwei/staging-preview.json`（0600）。重启先 `./init.sh`，再按验收记录使用Staging构建/启动，不改默认生产 `.env.local`。
- 用户确认尚未准备Dodo实际测试配置，本轮先完成系统和签名事件模拟。真实Dodo支付/费用、Google/X及真实邮件/OTP外部联调、资金条款定稿和真实出款仍待完成；`affiliate-001` 不能标记生产验收通过。

## 云端测试项目已创建（2026-10-28，最新）

- 用户授权新建后，通过现有 CLI 认证创建 `Ziwei Staging`，项目 ID `nxugldclbeeuhkwoyewg`，us-west-2。控制台确认组织 Free、实例 Nano、Healthy，无迁移且未连接 GitHub；详情 `docs/affiliate-staging-environment.md`。
- 随机数据库密码保存在本机 `~/.config/ziwei/staging-db-password`（0600），不入仓库。现有网站 `.env.local` 与生产项目未修改，测试项目为空，后续可在云端验证而不需要 Docker。
- 本轮 `./init.sh` 通过。下一步按实施 Prompt 准备隔离数据库结构、测试身份、认证与 Edge Functions；不能将创建项目当作完成分销。Docker 下载已停止。

## Docker 测试环境准备（2026-10-28）

- 用户确认注册前 30 天最后一次有效达人链接、手动输入有效码优先、注册后固定归属；费用承担先做可配置，真实付款关闭直至确认。已更新 `docs/affiliate-implementation-prompt.md`；当前候选码工具仍未实现该规则或接入注册，后续开发不能误认为已完成。
- 用户随后停止 Docker 下载，改为考虑云端 Supabase 测试环境；已确认无相关下载进程存活，Docker 尚未安装。临时下载残留在 /tmp，未执行安装。云端 CLI 只读列项目仅发现当前网站配置所用项目，尚无已确认独立测试项目；不得将其作为测试库写入。可采用本机 Next.js + 独立云端 Supabase + Dodo 测试模式完成联网开发验收，无需本机 Docker，仍需确定独立项目。

## 分销系统多 Agent 开发（2026-10-28，最新）

- 用户要求编写并执行 Prompt，通过多 Agent 完成功能；执行指令为 `docs/affiliate-implementation-prompt.md`。三名 agent 分别审查业务与编写 Prompt、设计身份数据草案、独立编写候选码测试；主 agent 统筹复核。
- 新增独立 `nextjs/lib/affiliate-referral.ts`，仅捕获 `partner` 候选并与积分邀请码隔离，尚未接入页面或注册，候选策略不是最终商业规则。7 项工具检查通过。现有邀请码测试先发现陈旧预期：网络失败现有实现会抛错且保留候选，已修正断言；19 项检查通过。`./init.sh` 和 24 页生产构建通过。
- 身份及权限 SQL 仍为未运行草案，归档于 `docs/design/affiliate-draft/`，不放自动迁移目录。机器有 Supabase CLI，但无 Docker/Podman、本地 Postgres/psql，无法运行数据库权限与并发验收；OAuth 可信新用户归因、后台、佣金及退款结算未实现。`affiliate-001` 保持 in_progress，不得称全链路完成。
- 归因窗口和码优先级、提现/银行/出款费用承担等仍待用户确认；真实转账关闭。需隔离 Supabase 测试环境、Dodo 测试样本及完整验收，勿将生产数据用作测试。标准入口 `./init.sh`。

## 站内分销集成设计（2026-10-28，最新）

- 用户要求融入现有后台，通过身份隔离及切换工作区，本轮只做设计。已只读核实 `/admin` 标签、Header、AuthContext 现有 `user/admin` 权限及邀请积分链路；设计见 `docs/affiliate-site-integration-design-2026-10-28.md`。
- 建议保持原管理员角色，独立绑定达人资格；后台新增分销标签，达人使用同站 `/partner` 工作区。包含权限矩阵、菜单、关键流程、费用展示和验收；费用承担及部分运营参数仍待用户审阅。
- 开工 `./init.sh` 基础验证通过；真实分销功能保持 `affiliate-001` 的 `not_started`，本轮没有应用代码、数据库或支付变更。后续从设计审阅和资金条款定稿继续，标准启动路径 `./init.sh`。

## 分销结算交互 Demo（2026-10-23，最新）

- 用户要求先体验Demo；完成独立本地HTML原型，路径docs/design/affiliate-demo/index.html。管理/网红双视角、拆账、规则修改、新客付款、30天成熟、月结批次、未知结果锁定、模拟回执和已付退款待抵扣可操作。
- ./init.sh、脚本node --check、本地HTTP200通过；Chrome走通付款至回执并在网红端显示149.68，已付退款后待抵扣3.62，规则保存通过；桌面与390px目视、无页面横向溢出、控制台error为空。已复位数据和视口。
- affiliate-demo-001仅Demo范围passing；真实affiliate-001仍not_started。无认证/数据库/付款集成，未部署。单批次、全额退款、共用首复购比例等限制及重启命令见README。体验地址http://127.0.0.1:8765，服务由本轮启动；若停止按README重启，项目标准启动仍./init.sh。

## 海外创作者分销调研与需求澄清（2026-10-23，最新）

- 本轮按用户要求只做 GitHub/官方文档调研、现有代码只读审查和分轮访谈，尚未实施分销系统。完整证据及问题树见 `docs/affiliate-discovery-2026-10-23.md`；新增 `affiliate-001` 为 `not_started`，不将调研当作系统验收。
- 已确认单层、代码数据完全自建、10+ 网红/每月 300+ 订单、正在联系合作方；管理员可按网红选择首单/限期/终身分成。用户确认当前 AI 占卜产品已获 Dodo 明确接受。
- GitHub 未找到已验证的成熟开源即装方案：Dub Partners 涉商业许可；OpenPartner MIT 但年轻、Dodo 需适配且金额舍入须复核；RefRef alpha。倾向沿现栈小范围自建，第三方 SaaS 仅作能力对照。现有积分邀请不可代替现金账本，退款目前只日志确认，必须纳入后续设计。
- 第二轮已确认：新客注册固定网红归属/老客不再归因、实际净到账扣支付等手续费计佣、全局默认+网红覆盖+首单复购不同百分比不分套餐、月结人工审核回执、允许积分奖励与现金佣金叠加。此前税前销售额及奖励互斥建议未采纳。
- Dodo 当前官方 Payment detail、Balance Ledger API 与 Reports 支持查结算/税费及费用流水，但尚未通过本账户真实样例验证完整逐单净额；不能把支付成功金额或 settlement_amount 直接视为最终可分佣净收入。无真实账户读取或业务数据导出。
- 第三轮已确认净额核实且满 30 天进入月结、规则更新影响老客户未来新订单且历史不变、已付后退款抵扣未来佣金。地区/主体/付款渠道由具体合作再定，作为实际付款前置而非继续催问项。
- 用户表示启动资金有限，请求扣费建议：已提出订单直接成本先扣、汇总收款费公司承担、出款实际费用经约定从佣金单列扣、月结门槛减少小额费用；尚未获用户确认。已生成可审阅 `docs/affiliate-system-prompt.md` 草案，并询问 Q16 费用、Q17 合作终止未来佣金、Q18 最后试运营参数包。待回复后定稿交付 Prompt；尚未实施系统。
- 最新：用户计划初期 40% 分成；Q17 确认正常终止后停止未来订单计佣、历史结清；Q18 大体接受但将补充调整，尚无具体调整内容。费用承担仍未确定。已核官方普通出款 <$1,000 每笔 $5、达到 $1,000 普通费免，USD SWIFT 另列 $25；银行/中间行/汇率需具体路线，不能报统一成本。已按非美国卡假设费用做四档及 300 单 Decimal 演算并保存，非真实账户账单；未改变平台设置。
- 当前审阅阶段：用户明确 Dodo 收款账户为 USD、国家/路线未定，要求先详细看尤其涉及钱的条款。本轮交付 `docs/affiliate-money-terms-review.md` 的 M01–M14 清单与扣费/退款/月结示例，区分确认/计划/待审；补记低额尾款、待抵扣最终处理等缺口。暂不继续问答、定稿或实施，待用户按编号给调整；网红出款币种未因美元收款而自动确定。
- 最新成本补充：按用户要求新增M15及Prompt的Dodo费用拆分/公司留存计算。公开标准是逐单比例+固定费、提现另有固定费，未核实统一额外提现百分比。非美卡5.5%+$0.40、净额40%佣金的四档预算留存（汇总及银行前）为50.63%/54.25%/55.45%/55.95%；300单$9.99普通免出款费为$1,626/54.25%，一次$25 SWIFT为$1,601/53.42%，均待扣银行与公司承担的网红出款费。Decimal与独立复核通过，费用承担仍未决定，未读取真实账单或修改系统。
- 开工 `./init.sh` 通过（依赖同步/TypeScript），工作区起点干净；文档收尾 JSON 解析、`git diff --check` 通过。没有应用代码、远端数据库、支付或部署变更。下一轮先继续访谈并更新上述文档，再形成最终设计开发 Prompt；标准启动路径仍为 `./init.sh`。

## 占卜认证弹窗视觉调整（2026-10-04，最新）

- 根据用户截图，将过宽的认证选择框收紧为 420px 深蓝卡片；标题、说明和新用户 10 积分提示分层，Google 白色主按钮、邮箱深色次按钮、已有账号登录放在页脚。认证入口与回调逻辑未改。
- `./init.sh`、`git diff --check` 和 24 页生产构建通过；本地 Chrome 实际打开未登录占卜弹窗，中文桌面及 390×844、320×640 截图目视通过，按钮和关闭入口可见。手机视口覆盖已复位。尚未进行真实认证、积分或扣费验收，`auth-divination-001` 保持 `in_progress`，未部署。

## 访客提问后登录继续占卜（2026-10-04，最新）

- 本轮唯一实施功能 `auth-divination-001`：首页访客入口直达占卜提问页；提交问题时显示认证弹窗，Google 为已启用的主入口，邮箱注册和已有账号登录复用现有 `/auth`。Google 与邮箱 provider 状态已通过所连 Supabase Auth 设置只读确认，真实授权未执行。
- 问题仅在当前标签页暂存；认证回跳等 profile、邀请码绑定和一次性注册积分处理完成后自动进入原抽牌流程。邮箱未验证停在验证码步骤，余额不足时转充值。对同一未完成占卜保存 UUID 请求 ID 与牌面，刷新和失败重试复用；结果成功后先呈现并清草稿，再刷新余额。未改积分、邀请奖励或数据库。
- 多 agent 独立审查发现并修复：资料未就绪误判余额、成功扣费后资料刷新误报失败、刷新期间覆盖请求 ID、邀请绑定失败时过早占卜。代码级复核未再发现明确重复扣费路径。
- `./init.sh`、TypeScript、`NODE_EXTRA_CA_CERTS=/etc/ssl/cert.pem npm run build`（24页）、草稿保存/暂停/恢复/存储不可用检查、JSON 解析和 `git diff --check` 通过；本地首页与访客占卜页 HTTP 200，SSR HTML 含可填写提问框。当前没有可用浏览器控制面，未完成真实 Google/邮箱、实际 10 积分占卜、320/390px 手机及键盘验收；未部署，`feature_list.json` 保持 `in_progress`。详情见 `docs/design/auth-divination-2026-10-04.md`。

## 邀请积分规则回退（2026-10-04，最新）

- 按用户最新要求，撤销 2026-10-03 的积分规则修订（提交 c3cdc9e）。恢复原规则：邮箱验证后的新用户一次性领取 10 积分；受邀新用户完成首次有效占卜后，邀请人获得 10 积分。
- 该修订此前仅在本地提交，未部署；此次回退也不需要生产数据库逆向迁移。功能状态和文案已恢复到 c3cdc9e 之前。
- 开工和回退后 `./init.sh`、TypeScript、`feature_list.json` 解析、`git diff --check` 均通过；与回退前基线 c98e064 比较，只有本节进度记录新增。

## 全站页脚统一（2026-09-22，最新）

- 用户要求参考首页重设计并替换全部旧footer，本轮功能footer-design-001。本地完成并验证，尚未部署。
- Footer.tsx统一品牌星标、深蓝底色、金色衬线品牌、探索/联系三栏、单一版权及政策行。删除首页专用HomeFooter和旧版Made with AI分支，相关样式迁入独立Footer.module.css；首页案例/行动区CSS不再包含页脚样式。根布局及已有PageLayout均引用同一Footer；PageLayout当前未被页面使用。
- 桌面1280px内容上限，探索链接两列；平板品牌独占一行，手机纵向排布、左右20px，政策可换行，页脚链接至少44px高、2px可见键盘焦点、reduced-motion及底部安全区。品牌采用Georgia/Songti SC/SimSun系统衬线字体，不为非首页新增中文字体下载。
- 开工/收尾init.sh、生产构建24页、git diff --check通过。18个路由SSR检查：16个有且只有一个新版footer、均9个正确链接；auth/callback与auth/reset-password保留原有0页脚。普通页面HTTP200，未知路由404且新版页脚正常；分享检查使用无效token的空/错误状态，未验证真实分享内容，受保护页仅检查SSR外壳。
- Chrome1440/768/390/320无横向溢出，英文政策在320px自然换行，全部页脚链接至少44px；中英文桌面/手机截图目视通过，仅会话查看不入仓库。实际页脚链接条款→隐私→每日运势→首页导航后均只有一个相同新版footer；键盘Tab到占卜链接有2px实线焦点，控制台error为空。非首页样式请求无Noto字体CSS。
- 工作区可直接./init.sh重新开始，最新生产预览3105。未部署，前轮performance-003仍待线上PSI复测；本轮未修改登录、支付、业务数据或页面内容。

## 案例详情阅读比例优化（2026-09-22，最新）

- 用户根据截图要求优化详情卡片及手机比例，本轮仅处理homepage-preview-001。ExamplePreviewCard桌面上限由768px收紧到672px，高度上限768px/88dvh；手机左右12px、按内容自适应高度且受动态视口限制，不再强制占满整屏。
- 大面积标题渐变改为紧凑主题栏，保留六色；问题移入正文滚动区，窄屏长标题不会挤掉全部可滚动空间。星曜改成小型标签，正文按空行拆成自然段，手机20px标题/15px正文，桌面24px/16px；原始文字完整保留。深色细滚动条、单一滚动区、固定顶部关闭与底部操作，按钮最小44px，底部预留安全区。
- 开工/收尾init.sh、生产构建24页、每日轮换4/4、首页HTTP200及git diff --check通过。生产3104验证1440×900、768×1024、390×844、320×568、844×390：全部无横向溢出、弹窗在视口内、两关闭按钮至少44px且可见。桌面实测672×768，390手机366×768，320手机296×约540。
- 320px英文6案例逐一比对段落与首页完整摘要（忽略空白分隔）一致，均能完整打开；中文6详情开关通过。长英文正文scrollHeight2140px、单一滚动区，可用End滚动到底。键盘Enter打开、Tab焦点循环、Escape关闭及焦点归还通过，控制台error为空；保留reduced-motion样式。桌面及手机截图仅在会话查看，未入仓库。
- 当前本地修订已验证，homepage-preview-001保持passing；尚未部署。查询、每日轮换、语言初始化、首页卡片尺寸和字体异步加载均未改。下一轮直接./init.sh，最新生产预览3104；前轮performance-003仍待上线PSI复测。

## 首屏字体阻塞与星空预加载（2026-09-22，最新）

- 本轮唯一实施功能 performance-003，in_progress。用户报告 p4ccrrdemf：性能81，其余三项100；FCP1.8s、LCP4.8s、TBT70ms、CLS0.004、SI2.6s，无CrUX数据。LCP为星空背景，资源加载延迟790ms；CSS阻塞预计1800ms，中文字体CSS占33.1KiB。
- 首页服务端调用ReactDOM.preload，生产HTTP Link头确认背景as=image、fetchpriority=high。三个首页区块通过useHomeSerif在水合后动态导入原字体，保留Noto Serif SC 400/600、自托管和字符分段；加载失败使用系统衬线字体，卸载后不更新state。
- 生产初始stylesheet从4份/341480未压缩字节降至3份/155146字节。移出的字体CSS仍为186346字节，与线上原文件完全相同；这是移出首屏阻塞，不减少最终字体总流量。浏览器确认水合后加载并应用Noto Serif SC。
- 可变字体试验虽减少未压缩CSS，但Brotli质量4体积33236→35279字节，故撤回；限定Tailwind扫描范围未改变产物，也撤回。
- 开工/收尾init.sh、每日轮换4/4、首页HTTP200、生产构建24页及diff检查通过。一次增量构建遇到Turbopack字体query解析错误，将生成.next移至/tmp/ziwei-next-clean-20260922-1148后按原命令完整构建通过，未改弱验证。
- Chrome最终生产390px中英各6卡、1440px英文6→中文6，无横向溢出；6英文详情弹窗打开/关闭通过，控制台error为空。初始HTML不含字体stylesheet，背景提示位于HTTP头。截图仅在会话查看，未入仓库。
- 尚未部署或复测线上PSI。慢网字体交换的CLS和LCP/FCP实际收益需发布后测量，不能以本地布局检查代替。全局CSS及剩余JS保留后续按报告评估。下轮直接./init.sh；本地生产3103，旧3101/3102可能持有旧构建，勿用于验收。

## 星空与案例区背景衔接修复（2026-09-21，最新）

- 用户截图指出背景硬切。根因是案例区.surface实色背景遮住了共享星空；仅覆盖.examples背景为透明到--home-bg的180px纵向渐变，让既有星空在顶部连续并渐隐。未改变卡片、间距、动态数据或其他区域样式。
- 开工init.sh与HTTP200通过；生产构建24页及TypeScript通过。Chrome 1440/375截图确认无硬切，计算背景为透明+180px渐变，均6案例、无横向溢出及页面错误。截图只存/tmp，不进入提交。未部署线上。

## 线稿组件内联与图片清理（2026-09-21，最新）

- 用户确认使用React内联SVG并删除提交中的图片。新增CaseLineArt.tsx，以类型约束的六款静态JSX图形替代img，currentColor继承主题；保留原线条、颜色、440×120坐标、110/96px装饰区及固定位置分配。
- 删除本轮首页改版的6个独立SVG及13张截图/参考图，文档已移除对应文件链接。保留既有文字验收记录，截图只在仓库外临时查看；其他既有产品图片未动。
- init.sh、TypeScript与生产构建24页通过。浏览器1440/768/375布局分别3/2/1列，卡高350/350/330px，无溢出；六款图形和颜色唯一、中英文六卡、6详情弹窗、零案例背景网络请求、零页面错误。记录见docs/design/home-compact-2026-09-21/inline-verification.txt。
- 背景现在完全由组件代码组成，但少量SVG路径仍计入HTML/JS，不能描述为零字节。未部署线上，标准启动仍为./init.sh。

## 案例区比例收紧与轻量线稿（2026-09-21，后续修订）

- 用户反馈首版案例过大、背景偏重，继续同一homepage-design-001。案例图片改为6张手写静态SVG，保留六色主题与按展示索引分配，不绑定案例、无Canvas运行时或动画循环。
- 1440px实测卡片648→350px（约-46%），装饰区约324→110px，手机96px；桌面问题22px/手机20px，摘要16px，仍为2行问题/3行摘要及完整详情。桌面三列两排、平板两列、手机单列保持。
- 6张WebP共393644字节已替换并移除；6张SVG共2936字节，背景文件减少约99.25%。这一对比不代表整个首页性能分数。
- 开工init.sh/HTTP200/每日轮换4/4通过；修改后TypeScript、生产构建24页、收尾init.sh通过。浏览器验证三种宽度、6详情、CTA登录跳转；最终截图与生产验收见docs/design/home-compact-2026-09-21。每日查询、轮换、认证、扣费、行动区和页脚未作本轮变更。
- 旧设计目录保留首版截图作为历史对照，README已指向新版素材。未部署或复测线上PageSpeed。标准启动./init.sh，最新生产预览端口3102。

## 首页案例、行动区与页脚还原（2026-09-21）

- 用户指定 homepage-design-001，本地实现与验收完成，passing，未部署。本轮没有继续其他历史 in_progress 功能。
- 保留桌面两排六个动态案例，六张512×512 WebP共393644字节，按展示索引固定紫/棕/青绿/酒红/蓝/紫罗兰；React key为真实ID。app/page.tsx与daily-examples.ts、查询/筛选/排序/轮换未改。
- 卡片图片固定比例、问题2行/摘要3行、完整详情保留；加载占位匹配尺寸，移除透明入场动画，保留中文首帧水合策略。首页局部Noto Serif SC字体实际加载已验证。
- 删除功能介绍、巨型CTA及重复版权，添加横向提问入口与SVG星轨。保留原登录跳转与积分规则；首页专用Footer不影响其他页面。
- 开工/收尾init.sh、每日轮换4/4、生产构建24页与diff检查通过。生产浏览器1440/768/375无溢出、3/2/1列、六背景唯一；六真实详情、CTA登录跳转、页脚6路由HTTP200、单一版权、键盘开关及焦点恢复、中英文六卡通过，页面错误0。
- 跨日验证：临时本地页面以100候选调用真实selectDailyPairIds，传入2026-09-21/22，两天Pair变化但主题不变，长短文案及完整详情通过；未改系统时间或生产数据。临时入口和生成类型已删除，生产请求404。首次构建因临时类型残留失败，清除该缓存后正常构建/init.sh通过，未改弱检查。
- 素材、参考图、生产截图及验证记录：docs/design/home-refresh-2026-09-21/README.md。源码位于nextjs/components/home，素材位于nextjs/public/images/home-cases。
- 限制：实际案例更长导致换行/省略与示意图不同；星轨SVG近似重绘。未部署、未付费占卜、未复测线上PageSpeed，新增字体/图片性能影响尚未测量；既有双lockfile提示保留。
- 下轮直接运行./init.sh。本地开发3100、生产预览3101（进程存活时）；按用户需要再部署并复测，不把本地验收视为线上发布。

## 流式首页水合稳定性修复（2026-09-14）

- 用户部署performance-002后，移动报告https://pagespeed.web.dev/analysis/https-www-whatsfate-net/f33datr7yz?form_factor=mobile 为性能91、无障碍100、最佳做法96、SEO100；FCP0.9s、LCP3.0s、TBT130ms、CLS0.089、SI2.6s。报告控制台出现React 418，本地英语Lighthouse也能稳定复现。
- 根因有两类：服务端与客户端计算SVG三角坐标时出现末位浮点差异；案例流式边界到达前，全局语言已从服务端默认中文切到英语，使案例标题首帧不一致。星盘坐标统一保留三位小数；HomeExamples首个客户端渲染固定沿用服务端中文，水合完成后再同步当前语言。全局LanguageContext逻辑未改变。
- 修复后本地英语Lighthouse最佳做法100、控制台错误0。TypeScript、带系统CA的生产构建、init.sh、每日轮换4/4、git diff检查通过。浏览器验证英语直达6张、中文6张再切回英语6张，标题同步且无横向溢出。
- 当前修复尚未部署，performance-002保持in_progress。部署后复测移动PSI，重点确认最佳做法100、CLS是否消除，并观察LCP背景资源与TBT的实验波动。

## 首屏与案例查询解耦（2026-09-13）

- 用户要求继续优化，当前功能performance-002，in_progress，未部署。线上基线保持移动91分、LCP3.0s、CLS0、TBT60ms。
- 原HomePage先await两次案例查询，才返回整个HomePageClient。现首屏直接渲染，案例查询等待移入DailyExamples异步组件，以独立Suspense与HomeExamples加载占位流式填入。HomePageClient接收ReactNode插槽，不接收/等待案例数组。
- 从HomePageClient精准提取案例展示组件，保留语言切换key、动画、梯度、空状态和ExamplePreviewCard。加载阶段aria-busy=true，六张min-h-64骨架卡支持reduced-motion。查询、认证、缓存策略、轮换算法与数据写入均未改动。
- 生产构建、init.sh、首页HTTP200、SSR六案例/加载及完成状态、每日轮换4/4、git diff检查通过。移动浏览器在等待案例时已显示标题；完成后中文6→英文6→中文6、预览弹窗与无横向溢出通过，英文六卡动画后opacity均1。
- 延迟实验：临时Node预加载脚本仅对/rest/v1/examples的fetch增加每次1500ms延迟，独立3102生产进程测试。HTTP标题/骨架0.252s到达，案例4.332s到达；首屏至少提前2秒断言通过。注入文件仅在/tmp，测试进程已停止，正式本地3100无延迟注入。该数据是隔离服务端输出实验，不是LCP测量。
- 下一步：部署后重复移动PageSpeed，确认LCP收益且CLS保持稳定。案例仍从服务端输出供搜索读取；总查询耗时并未缩短。首屏语言初始化、CSS阻塞及剩余JS仍可按新报告再评估。

## PageSpeed 上线验收完成（2026-09-13）

- 已确认9669ef3在线上生效，首页HTTP200，main包含min-h-[calc(100svh-4rem)]；仓库干净，./init.sh通过。本轮无应用代码变更，仅验收及记录。
- 新移动报告：https://pagespeed.web.dev/analysis/https-www-whatsfate-net/9gegsk96ob?form_factor=mobile 。13:51，Moto G Power/低速4G/Lighthouse13.4.1：性能91、无障碍100、最佳做法100、SEO100、智能体浏览2/2；FCP0.9s、LCP3.0s、TBT60ms、CLS0、Speed Index4.7s。
- 对比初始报告性能61、TBT1470ms；上一轮线上CLS0.775本次降为0。三轮修复已部署且要求的复测完成，performance-001标记passing。
- 本阶段完成不意味着所有性能提示消失。剩余首屏介绍段落LCP3.0s（报告归因TTFB210ms、元素渲染延迟2570ms）、CSS阻塞预计650ms、未使用JS约153KiB、旧版JS约14KiB。继续优化可独立研究首屏数据/语言初始化与依赖拆分；不得直接按未使用覆盖率删除登录或交互所需代码。
- 仍无CrUX真实用户数据；报告是单次实验室测量，不能保证所有设备/每次运行都为91分或CLS0。前文“待部署/待复测”均为历史记录，以本节最新状态为准。

## PageSpeed 移动首页优化（2026-09-12）

- 第三轮：用户已部署前两轮（仓库合并提交12eb7e7）。线上确认静态星空、优化Logo、h2页脚与16个首屏脚本生效。新移动报告：https://pagespeed.web.dev/analysis/https-www-whatsfate-net/vu1kpg9qzv?form_factor=mobile （21:55）：性能69、无障碍/最佳做法/SEO均100，FCP0.9s、LCP3.0s、TBT90ms、CLS0.775、SI3.5s。相比旧报告TBT1470ms显著下降，但CLS成为主要问题；仍无CrUX数据。
- 新报告将0.775布局位移归于footer。线上原始HTML确认main先输出空Suspense占位，再流入首页内容，导致首屏页脚被推出视口。RootLayout为main增加min-height:calc(100svh - 4rem)，按固定64px导航预留主内容区，保留流式加载。该规则覆盖共享布局的页面，短页面页脚位于首屏下方。
- 使用本次生产构建的真实导航/页脚/CSS生成隔离实验，在1500ms后插入3000px高内容：移动浏览器实际视口高783px，旧footer从425→3065px，记录CLS约0.5397；新footer从784→3065px，全程在首屏下方，未记录布局偏移事件。实验只验证空内容→流式内容的机制，不代表真实首页CLS为0；未把实验文件加入仓库。
- 第三轮生产构建、首页HTTP200、移动及桌面首页/桌面登录页无横向溢出通过。新布局修复尚未部署，下一步由最新线上报告继续复测CLS、LCP和总分；CSS阻塞预计830ms、未使用JS153KiB仍为后续候选。performance-001保持in_progress。

- 第二轮：Header改为通过DeferredShareModal按需加载分享模块，首次点击显示可关闭、双语的加载弹窗；首次打开后保留组件，让原有关闭时清理图片/异步任务的逻辑继续执行。
- 最终生产首页直接引用JS由19个/1410821字节降为16个/1217957字节；逐文件gzip估算421472→359863字节，减少61609字节（14.6%）。这是HTML脚本引用统计，不含交互加载/路由预取，不等同于PSI网络与性能分数。
- 浏览器真实登录入口完成桌面首次加载提示→分享内容/二维码→生成图片成功→关闭→重开清除旧图片；390×844无横向溢出，移动菜单邀请入口正常。临时perf-fixture测试页已删除，最终生产请求404；清除其遗留.next/dev类型缓存后重跑init.sh。未重新测试创建/撤销结果公开链接与奖励发放，相关业务未改动。
- 第二轮生产构建通过。CSS阻塞目前来自全站样式表，未启用实验性内联CSS或改变全站缓存策略；下一步部署两轮改动并复测移动PageSpeed，再决定是否继续处理CSS及剩余JS。performance-001保持in_progress。

- 当前用户指定功能为 `performance-001`，保持 in_progress；前两轮已部署并复测，第三轮CLS修复待部署。
- 报告：https://pagespeed.web.dev/analysis/https-whatsfate-net/61561rv69i?form_factor=mobile 。2026-09-11报告：性能61、无障碍93、最佳做法100、SEO100；FCP1.1s、LCP3.5s、TBT1470ms、CLS0.003、SI5.4s，无CrUX数据。
- 主要线索：6002个DOM元素、背景1200个无限循环动画节点；LCP是首屏介绍段落，其父容器初始透明。已删除运行期粒子采样及动画节点，以约7KB静态SVG纹理保留金色星空（不再闪烁）；首屏容器改为普通div直接显示。
- Header Logo改用Next Image，固定36×36并声明sizes；96px优化请求HTTP200、WebP2768字节，原图63717字节。Footer两个h4改为h2，视觉样式不变。报告菜单按钮名称问题已在既有代码修复。
- 改动前后生产构建、init.sh通过；本地首页HTTP200。星空改动后未压缩HTML从299423降到96048字节（Logo改动前）。浏览器DOM首个读数3141→434，异步加载、视口及展开状态会影响数量，不应与PSI采样6002直接比较；中途口头更新的“483左右”并非固定测量值。
- 浏览器完成390×844移动外观、说明展开、案例弹窗、1280×800桌面英文六案例和无横向溢出检查；Footer h2已确认。没有运行真实付费占卜。
- 下一步：部署后重跑同一移动端PageSpeed，确认TBT/LCP收益，再按报告处理CSS阻塞和未使用JS。Header分享模块拆包已在第二轮完成。不能用DOM/HTML缩减推算分数。
- 本地浏览器原有过期登录状态曾触发refresh_token_not_found，匿名首页和公开案例正常；未修改认证逻辑。构建有既有双lockfile工作区根目录提示。

## 占卜结果自动定位（2026-09-11）

- 占卜成功且结果区域完成挂载后，页面自动滚动到解读结果顶部，并预留固定导航间距；系统开启“减少动态效果”时改用即时定位。加载中、失败、语言切换和普通重渲染不会触发滚动。
- TypeScript、生产构建、`./init.sh` 与 `git diff --check` 通过。Vercel Production `dpl_D4Ek8Z9amgdRbTJ9RTbYZvDJB2cb` 已绑定主域名；未额外消耗真实账号 10 积分重跑完整占卜。

## 首页案例语言切换修复（2026-09-11）

- 根因是案例容器使用 Framer Motion `whileInView` 与 `viewport.once`：首次进入视口后观察器停止，切换语言新挂载的卡片仍保持 `opacity: 0`，数据实际已在 DOM 中。改为以 `language` 作为容器 key，并由 `animate="visible"` 明确驱动每次语言切换。
- TypeScript、生产构建、`./init.sh` 与 `git diff --check` 通过。Vercel Production `dpl_9tWy9cEzhyQL7BDEtU2UrLLiW11G` 已绑定主域名；Chrome 线上连续验证中文 6 张 → 英文 6 张 → 中文 6 张，动画结束后 opacity 均为 1。

## 分享与邀请奖励上线（2026-09-11）

- 根据上线截图重做分享弹窗基础布局：桌面调整为 44/56 预览与操作比例，弹窗固定头部并消除短卡双滚动；奖励信息降噪，主操作统一紫色；生成结果改为缩略图、保存按钮和查看大图的紧凑文件行，不再重复嵌入完整图片。Vercel Production `dpl_Ddpzhehor4QZM7U287QeudqTKqw6` 已绑定主域名。Chrome 验证 1280×800 生成前后无滚动条，390×844 仅一个主滚动区、无横向溢出，主要按钮 48px。
- `sharing-001` 已完成并上线：结果可生成匿名公开链接、精简图、完整分页长图和通用邀请卡；链接可撤销，隐私设置变化会使旧链接失效。新用户确认邮箱后领取 10 积分，首次实际消耗 10 积分完成占卜后邀请人领取 10 积分，不设奖励次数上限。
- 数据库 migration `20260910153459_result_sharing_referral_rewards.sql`、`result-share` 与 `referral` Edge Functions 已部署。生产事务断言覆盖 pending、首次发奖、重复幂等、失败不发奖、旧用户/自邀/循环拒绝、快照与撤销；匿名读取、未认证写入与统计边界通过，测试数据已清理。
- TypeScript、生产构建、Deno check、邀请逻辑 19/19、真实 Canvas 1080×1440 邀请图二维码回读、9 页完整长图、`./init.sh` 和 `git diff --check` 通过。Chrome 完成桌面及 390×844 手机公开页和邀请弹窗验收，无横向溢出，主要按钮 48px。
- 最终 Vercel Production 为 `dpl_8j8tFBxoEXYPGUkkgANvaPRQuCH9`，状态 READY 并绑定 `www.whatsfate.net`，包含移动标题平衡换行和菜单可访问性修复。真实邮箱/OAuth 提供商回跳没有在生产逐项创建账号重跑，归因逻辑和发奖数据库路径分别由自动化测试覆盖。

## 分享 UI 设计稿（2026-09-10）

- 用户指定先设计UI：完成 docs/design/share-v1/index.html 和 README.md，包含分享面板三种卡片、访客结果页、移动布局、邀请奖励、关键状态。sharing-001 保持 not_started，业务未实现。
- 确认规则：新用户注册10积分；首次有效占卜后邀请人10积分；不设上限。
- ./init.sh 含 TypeScript、首页HTTP 200、原型HTTP 200、JS语法、DOM内容切换/隐私/独立链接状态/撤销弹窗/访客与注册预览/奖励导航检查通过。Browser无可用实例，未做截图与实机交互验收。全部分享、保存、二维码及发奖为演示。
- 下一步：审阅UI后实施。设计稿可直接打开，或在对应目录运行 python3 -m http.server 4173；应用仍用 ./init.sh。未改动已有 divination-draw/index.ts 用户变更。

## 当前功能

- 本轮用户指定 `analytics-002`：登录 UV 按 UID 去重，未登录访客单列。已部署并通过真实管理员请求及前端 API 链路验证，待人工截图复核。

- 本轮按用户指定完成 `seo-sitemap-001`：动态 sitemap 与公开文章读取修复，已部署并验证；后续恢复原 payment-002 验收。
- `payment-002`：重构积分套餐、免费体验与退款账本。
- 状态：进行中。

## 域名配置待续（2026-09-09）

- 2026-09-09 22:59 CST：用户已配置 Host Records 后复查，Google DoH 仍返回验证 NS 及 A=198.54.117.242；两域名 Vercel misconfigured=true。HTTP 实测由 namecheap-web 返回联系人验证页，HTTPS 握手失败；尚未生效，需先解除 Namecheap 联系人验证限制。

- 用户指定新增 fatehub.life（Namecheap），使用统一跳转方案。Vercel 已添加根域及 www，均为 308 → www.whatsfate.net，verified=true。
- DNS 尚未生效：两域名 misconfigured=true，NS 为 verify-contact-details.namecheap.com / failed-whois-verification.namecheap.com；等待用户完成联系人邮箱验证。
- Namecheap DNS：@ 两条 A 分别为 216.198.79.1、64.29.17.1；www CNAME 为 d6dfabf0a41845eb.vercel-dns-017.com。来源为 Vercel config API。
- ./init.sh 通过，现有主站 HTTP 200。后续需回读 DNS/config，实测两域名 HTTPS 及路径/查询参数保留，之后再将 domain-redirect-001 标记 passing。未修改应用代码或重新部署。

## 已验证状态

- 2026-09-10：排查管理页“数据加载失败”，真实管理员请求旧 Edge 返回 HTTP 200/definitionVersion=2；本地 getAnalytics 只接受 V3，触发 ANALYTICS_VERSION_MISMATCH 后被 UI 通用错误文案遮蔽。远端 get_admin_analytics_v3 不存在，下载的 Edge 源码仍调用 V2；Vercel 当时仍为 9 月 9 日版本。根因是上一轮仅提交代码、未完成后端/前端同步发布，非数据丢失或管理员权限故障。
- 2026-09-10：已应用 migration 20260910024352，部署 admin-analytics revision 4（definitionVersion=3，verify_jwt=true），发布 Vercel Production dpl_2Ki6nLRcFQv4PxaX9mTRFUTMtjYB 并绑定 www.whatsfate.net；页面针对版本不同步显示明确双语提示。
- 2026-09-10：正式已部署函数的 23 项事务断言全通过；真实管理员 7/30/90 天 HTTP 200、V3 契约校验与前端实际 getAnalytics() 经真实 HTTP 调用均通过。检查时今日登录 UV=1、未登录访客=3、PV=6。匿名 401、普通用户 403，聚合仅 service_role 可执行；17 项既有安全告警无新增。Deno 3/3、Edge check、./init.sh、生产构建与 git diff --check 通过；本地/线上 /admin HTTP 200，线上 JS 已包含 V3 字段、标签和专用错误提示。临时账号已撤销会话并删除，敏感测试状态文件已删除。当前浏览器工具仍无可用实例，未做截图验收。

- 2026-09-10：按用户要求实现 analytics-002（V3 登录 UID / 未登录浏览器分开统计），尚未发布。新增 get_admin_analytics_v3，今日 UV 按 user_id 去重、anonymousUv 按无 UID 事件的浏览器哈希去重，PV 保留全部浏览；漏斗访问和充值按 UID。四卡、三条趋势线、每日新增列及双语说明已接入，明确两类人数可重叠且不能相加。旧 V2 RPC 保留，前端拒绝旧响应冒充新口径。
- 2026-09-10：linked 事务运行新函数与 23 项 pgTAP 断言全部通过，并收集全部断言、失败即抛错；真实 SQL 的 7/30/90 天响应通过 Edge 校验。回读临时 V3 函数已回滚、临时账号及事件为 0。Deno 测试 3/3、Edge 类型检查、./init.sh、带系统 CA 的生产构建、生产启动首页及 /admin HTTP 200、git diff --check 通过。linked dry-run 仅识别 20260910024352_analytics_uid_v3.sql；未应用远端或部署 Edge/前端。
- 本轮无可连接图形浏览器（browser 列表为空），未做真实管理员页面/截图验收；发布顺序为 migration → admin-analytics Edge → Next.js，之后验证真实管理员 7/30/90 天页面。未登录状态无法可靠区分是否注册；账号删除使旧事件 UID 置空的既有限制保留。详见 docs/admin-analytics-v3.md。

- 2026-09-09：按用户要求只读核查管理页 UV/PV 代码：顶部为北京时间今日值；趋势/明细为所选 7/30/90 天逐日值，漏斗访问为周期去重浏览器数。确认 localStorage UUID、1 秒客户端去重、event_id 入库幂等、白名单路径及上报失败不重试；未修改业务代码，未重新核验线上数据库，./init.sh 通过。

- 2026-09-09：`seo-sitemap-001` 完成。沿用 Next.js `app/sitemap.ts`，使用无 Cookie 的匿名 Supabase 客户端分页读取已发布文章，按小时重新验证；当前包含 110 篇文章、6 个非空分类、首页/每日运势/三项政策页，共 121 个唯一 URL。移除 `/auth` 和需要登录的 `/divination`，其他私人页面不入表；文章 lastmod 使用数据库 updated_at，静态页不再伪造每日更新时间。sitemap、robots、首页/每日运势/知识页 canonical 与 metadataBase 统一 www 域名。
- 2026-09-09：开工 smoke 发现知识页 HTTP 500，原因为 articles 管理策略对 PUBLIC 调用仅 authenticated 可执行的 is_admin()。窄范围 migration `20260909141432_restore_public_article_reads.sql` 将该策略限定 authenticated 并显式设置 WITH CHECK，保留匿名已发布文章只读策略；已应用远端。事务测试 `server/supabase/tests/public_article_reads.sql` 验证匿名公开读取、草稿不可读、不可增改删及非管理员不可读草稿/修改文章，测试数据全部回滚；权限回读正确。安全 advisors 的 17 项既有告警无 articles 项，未扩展到无关安全治理。本机无本地 Postgres，因此使用 CLI 创建迁移、远端事务验证和 linked push。
- 2026-09-09：`./init.sh`、TypeScript、生产构建、`git diff --check` 通过；110 篇公开文章 URL 与 lastmod 逐条匹配数据库。开发 smoke 曾出现首页 webpack 模块错误，切换至生产启动后复核无报错。生产启动与线上均通过 XML 121 条/唯一性/排除路径/robots、6 类分类及各一篇代表文章和 5 个静态入口共 17 页 HTTP 200/canonical 检查。Vercel Production `dpl_7yPe25hU6yhJRPV7GLntkwdyyQM3` 已绑定 www.whatsfate.net。

- 2026-09-09：增加 `basic` 单次占卜包（10 积分/$3.99 USD），充值页改为四档响应式布局，Checkout 恢复服务端 `basic` 白名单。Test/Live Product ID 已写入 Supabase Secrets，`payment-checkout` 与 Vercel Production `dpl_6PGu1YUEPASFXhm4yihdrZrbVPjS` 已部署；`./init.sh`、TypeScript、生产构建、Deno check 与线上未认证 401 smoke 通过，等待 Test Mode 真实支付验收。未提交代码。

- 2026-09-08：首页“每日真实问题”增加完整预览。案例卡片保留问题两行、摘要三行并成为原生按钮；点击后以 Radix Dialog 完整展示问题、解读摘要与全部星曜，桌面居中、移动端近全屏、正文独立滚动，支持双语、44px 关闭区、焦点管理和 reduced-motion。多 Agent 设计、实现及 QA 完成；TypeScript、生产构建、首页 SSR（6 个 Dialog 触发器）、每日轮换 4/4、`./init.sh` 与 `git diff --check` 通过。当前无可连接图形浏览器，未做截图级视觉复核；本功能尚未部署。

- 2026-09-07：管理后台分析精简升级至 V2。全站以隐私最小化的第一方随机标识采集匿名/登录 UV 与 PV，数据库仅保存域分离 SHA-256；页面只保留 UV、PV、总交易转化率、趋势、四阶段交易漏斗和每日明细。客户端不能声明结账或支付成功；结账以 Dodo Session 成功写入的 `checkout_started_at` 为准，支付以正式环境签名 Webhook 履约为准。远端 migration `20260907120551`、23 项事务断言、权限回读、Deno 3/3、TypeScript、生产构建及线上匿名幂等/非法事件/管理员 V2 响应均通过；Edge v2、payment-checkout v44 与 Vercel Production `dpl_HXeHVBPejb6EURm9ErwQ9rMmKwj5` 已上线，临时账号和事件已清理。

- 2026-09-07：完成管理后台数据分析 V1。新增北京时间每日产品活动幂等采集、仅 service role 可调用的管理员聚合 RPC 与双重鉴权 `admin-analytics` Edge Function；后台增加 7/30/90 天、8 张指标卡、4 张趋势图和每日明细，覆盖活动/核心 DAU、占卜、新增、正式付费与分币种基准收入。PRD 与技术设计已写入 docs；远端 migration `20260907044256`、15 项事务断言、权限回读、Deno 2/2、TypeScript、生产构建和 90 天约 20.4ms 聚合通过。Edge v1 与 Vercel Production 已部署；真实临时 JWT 验证 401/403/200、活动重复写入只计一次且响应无敏感字段，测试账号及数据已清理，www 首页/后台/占卜/充值均返回 200。
- 2026-09-04：完成首页案例双语替换与每日轮换。将评估表中文/英文测试集规范化为 200 条 `examples`（各 100 条、100 个 Pair、600 个卡牌引用），保留三牌角色与正逆位；首页按北京时间每天稳定选取 6 个不同领域 Pair，并向中英文界面展示同组案例。管理后台增加语言筛选，移除已失去首页意义的手动排序；同时删除公开 UPDATE 策略，匿名篡改请求返回 401。migration 已应用、Vercel Production 已部署；轮换测试 4/4、数据回读、TypeScript、生产构建、`./init.sh`、远端 migration 对齐与 `git diff --check` 通过。
- 2026-09-02：以 `ca6d882` 初版流程为主干适配现有框架：`divination-draw` 根据三张牌的规范中文键、分类、`source=ziwei_tarot` 和 `version=2.0` 真正读取 `knowledge_base`，按抽牌顺序与正逆位注入原版 `{stars}` 模板；兼容过渡期 `card_id` 和初版标题数据，单卡缺失时使用初版静态释义。线上 70 张牌知识完整覆盖；查询失败、DeepSeek 非 2xx/空响应和保存失败均不会扣积分。多 Agent QA、Deno check、TypeScript、生产构建和 `git diff --check` 通过；Edge Function v33 已部署，等待真实占卜验收。
- 2026-09-02：完成占卜卡牌一致性多 Agent 修复：抽牌改为单一快照并增加同步单飞门禁，翻牌定时器支持卸载清理；`starInput` 同时携带稳定 ID、中文名称和正逆位。`divination-draw` 兼容旧 `{stars}` 与新版细分 Prompt 变量，校验 ID/名称/层级并将新记录持久化为 `id:upright|reversed`；历史页和个人中心兼容新旧记录格式。Prompt/卡牌契约测试 11/11、Deno check、TypeScript、生产构建与 `git diff --check` 通过。Edge Function v30 和 Vercel Production 已部署，`/divination`、`/history`、`/profile` 均返回 200；用户已完成真实占卜，确认抽牌、解读和历史记录一致。
- 2026-09-02：定位占卜解读失败为前端与 `divination-draw` 请求契约不一致；前端已统一发送 `question + starInput`，并将 `ssupport_stars` / `support_stars_positi` 修正为 `support_stars` / `support_stars_position`。Next.js 生产构建、TypeScript、Deno check 与 `git diff --check` 通过；尚未部署或进行真实占卜验收。
- 2026-09-02：占卜结果改用现有 `react-markdown + remark-gfm` 渲染，适配标题、强调、段落、列表、分隔线、引用与行内代码，并补充中文长文层级、行距和暗色对比；生产构建与 `git diff --check` 通过，等待本地视觉验收。
- 2026-09-02：新增共享 `InterpretationMarkdown`，新占卜结果、独立占卜记录和个人中心占卜详情统一使用相同 Markdown 结构与暗色排版；Next.js 生产构建和 `git diff --check` 通过。
- 2026-09-02：本地 `localhost:3000` 完成 Dodo Test Standard 真实支付验收。首次 Webhook 暴露 Adaptive Currency 边界：商品基准 `$9.99 USD` 实际以 `1,665 JPY` 支付，旧硬编码 USD 校验返回 400。新增 `20260902042017_support_adaptive_payment_currency.sql`，分别保留基准金额与实际 provider 金额/币种；回放原 `payment.succeeded` 后成功幂等入账 30 积分，页面自动结束确认。数据库与 Checkout/Webhook 已部署，Vercel 前端未部署，代码未提交。
- 2026-09-01：针对“积分已到账但旧订单仍确认中、Toast 重复、回跳闪登录”完成支付流程 V2 多 Agent 审计与 P0 重构；设计记录在 `docs/payment-flow-v2.md`。已删除跨订单 superseded 推断，状态接口只返回指定订单及同一快照中的权威余额。
- 2026-09-01：Checkout 增加 attempt UUID/数据库唯一约束/provider idempotency key；订单固化 Test/Live 环境。Webhook 同时验证两套环境 secret，late success 可安全覆盖先到的 failed/cancelled，积分批次仍幂等。
- 2026-09-01：充值页确认逻辑抽离为可恢复协调 Hook；支持刷新/跨标签存储、单飞请求、退避、离线/focus/visibility 恢复、订单级一次性 Toast；`refreshProfile` 增加请求世代保护，旧响应不能覆盖新余额。Next.js 生产构建、TypeScript 与 `git diff --check` 通过。
- 2026-09-01：支付 V2 Checkout/Webhook Deno check 通过，Webhook 签名测试 4/4 通过；Supabase linked dry-run 只识别 `20260901153148_payment_flow_v2.sql` 且确认未写远端。
- 2026-09-01：用户提供 Dodo Test/Live 三档新商品 ID；Ultimate 最终定价调整为 $31.99，六个环境隔离 Product ID 已写入 Supabase Secrets。
- 2026-09-01：`20260901_credit_ledger` 已应用到远端；6 个正余额账户迁移为 6 个 legacy 批次，对账差异 0。随后关闭旧 `increment_credits` 公共执行权限并将邀请奖励纳入批次账本，复核差异仍为 0。
- 2026-09-01：支付环境切换为 `test_mode`；新版 `payment-checkout`、`divination-draw` 和 Vercel 前端已部署，www 充值页返回 200。生产构建和 TypeScript 通过。
- 2026-09-01：完成 `payment-002` PRD 与技术方案；三档套餐、历史余额批次迁移、一次性注册体验、支付批次入账、服务端原子消费和管理员安全 RPC 已实现但未部署。
- 2026-09-01：移除前端二次保存/扣分与未使用的客户端余额写 Hook；Next.js 类型检查、生产构建、`./init.sh` 和 `git diff --check` 通过。
- 2026-09-01：Deno check 通过三支 Edge Function，webhook 验签测试 4/4 通过；Supabase linked dry-run 确认会识别新迁移且未写远端。本机无 Docker/Postgres，数据库 lint/并发测试仍待执行。
- 2026-09-01：Dodo Live 真实支付验收通过；指定账号支付 CNY 4.00，签名 webhook 将订单 `d72f264f-e7d6-4188-81a6-f624e555b133` 原子完成，积分从 2110 增至 2111，并记录唯一 provider payment/webhook/checkout ID。
- 2026-09-01：Live 验收后已删除临时前后端入口、授权测试和两个临时 Secrets，重新部署正式 Checkout/Webhook/前端；支付环境恢复 `live_mode`，线上充值页 200，未认证 Checkout 401。
- 2026-09-01：Dodo Live API Key、Live webhook key、四个正式产品 ID 已配置；Live webhook 已注册到生产 endpoint。
- 2026-09-01：新增临时 Live 验证商品；首次 USD 0.01 Checkout 被最低金额限制拒绝，未扣款且本地 pending 记录已标记 failed。根据 Live Checkout 实测最低额，临时商品最终调整为 CNY 4.00；正式套餐仍只接受 USD。临时白名单存在期间所有 Live Checkout 只允许 Supabase 用户 `84b8b0b9-e6a3-4fbe-9dcb-1c4193b9f009`。
- 2026-09-01：临时 `payment-checkout` 和前端已部署；Deno/Webhook 测试合计 8/8、Next.js 生产构建、`git diff --check` 通过；线上充值页 200，未认证 Checkout 401。
- 2026-08-29：修复线上密码重置回跳白名单；Supabase Auth `uri_allow_list` 已加入 `https://www.whatsfate.net/**`，Management API PATCH 返回 200 并回读确认。
- 2026-08-29：定位本地 Knowledge 空数据为 Node 开发进程未加载系统 CA，Supabase 查询报 `UNABLE_TO_GET_ISSUER_CERT_LOCALLY` 后被旧代码吞成空数组；开发启动改用 Node system CA，Knowledge 查询错误不再伪装为空数据。
- 2026-08-28：忘记密码代码闭环完成；登录页可申请重置邮件，新增 `/auth/reset-password` 处理有效/无效恢复会话、新密码校验和更新。
- 2026-08-28：首次邮件验收发现 Supabase 将未放行的新回跳路径退回默认登录后首页；重置邮件已改为复用既有 `/auth/callback`，确认恢复会话后再转入 `/auth/reset-password`。
- 2026-08-29：修复改密后恢复会话仍保持登录的问题；密码更新成功后全局退出，失败时至少清除本地恢复会话，确保必须用新密码重新认证。
- 2026-08-29：密码恢复回调页与重置页改为隔离界面，不渲染全局导航栏和页脚，恢复会话期间不再暴露个人中心、积分或其他站内入口。
- 2026-08-28：`./init.sh`、`npx tsc --noEmit`、`npm run build`、`git diff --check` 通过；本地 3100 端口 `/auth?mode=login` 与 `/auth/reset-password` 均返回 200。
- 2026-08-28：`deploy-nextjs.sh` 自动加载可用的系统 CA bundle，解决 Node/Vercel CLI 的 `unable to get local issuer certificate`；Shell 语法检查通过，Node 访问 npm/Vercel API 均返回 200。
- 2026-08-28：Next.js 已部署到 Vercel Production，并绑定 `https://www.whatsfate.net`；首页、管理员页和充值页线上均返回 200。
- 2026-08-28：Dodo Test Mode 回跳地址已从本地端口恢复为 `https://www.whatsfate.net/recharge`。
- 2026-08-28：用户确认 Dodo Test Mode 线下支付流程测试完成；BASIC 成功支付并通过签名 webhook 自动到账。
- 2026-08-28：新增管理员“支付设置”入口，可在 `test_mode` 与 `live_mode` 之间切换；线上数据库当前保持 `test_mode`。
- 2026-08-28：部署更新后的 `payment-checkout` 与 `payment-webhook`；未认证 Checkout 与无签名 webhook 均返回 401。
- 2026-08-28：`npx tsc --noEmit`、Deno check、webhook 测试 4/4、`npm run build` 与 `git diff --check` 全部通过。
- 2026-08-27：在仓库根目录执行 `./init.sh`，依赖同步及 `npx tsc --noEmit` 通过。
- 2026-08-27：`npm run build` 通过，24 个页面完成生成；仅保留仓库既有的多 lockfile 警告。
- 2026-08-27：`npx --yes deno check` 通过 `payment-checkout`、`payment-webhook` 和 Dodo webhook helper。
- 2026-08-27：`npx --yes deno test server/supabase/functions/_shared/dodo-webhook_test.ts` 通过，4/4。
- 2026-08-27：`git diff --check` 通过。

## 当前约束

- 管理分析 UV 使用浏览器随机第一方标识，是运营估算值；清理本地存储或更换设备会被视为新访客。V2 上线前日期不会伪装为 0，客户端流量事件不作为支付或财务事实。
- 案例数据源是 GPT-5.6 Pro 合成评估集，并非真实用户记录或 DeepSeek 生产输出；首页现有“真实问题 · 真实天机”标题是否调整仍需产品决定。
- 本机没有 Docker/Podman，无法运行本地 Supabase reset；migration 通过远端事务断言、应用后数据回读和权限探测验证。远端 database lint 仅保留既有 `generate_invite_code` 缺少 RETURN 的 warning，与本功能无关。
- 支付 V2 代码与 migration 尚未部署或提交。部署门禁：在临时/远端数据库应用 `20260901153148_payment_flow_v2.sql` 后完成 Webhook 乱序/重复事务测试及 Test Mode 真实支付；当前机器无本地 Supabase/Postgres，数据库事务测试尚未执行。
- `payment-002` 已部署到 Test Mode；等待三档 Checkout 支付验证，以及生成一笔真实 Test refund webhook fixture。
- 退款自动冲正尚未实现：需要 Dodo Test 的真实 refund webhook payload fixture 后再固定字段和状态机，不能凭猜测部署财务逻辑。
- 新退款条款已按 PRD 更新，但正式上线前仍需人工法律复核。
- `auth-001` 尚需真实邮箱完成邮件接收、恢复链接、改密及新密码登录的人工验收；当前会话无可连接图形浏览器。
- `payment-001` 的 Test 与 Live 真实支付均已完成，正式四档商品和生产配置已启用。
- 保留现有 Supabase 积分账本、四档套餐和历史 Paddle 交易。
- 新支付使用 Dodo Payments Hosted Checkout，由签名验证后的 webhook 发放积分。
- 不修改工作区中与支付迁移无关的用户改动。

## 已实现

- 登录页“忘记密码”入口复用现有 Supabase `resetPasswordForEmail`，预填已输入邮箱并展示发送状态。
- 新增双语密码重置页；恢复会话无效时拒绝提交，有效时校验密码长度与一致性后调用 `updateUser`。
- 管理员可在支付设置中查看并切换沙盒/线上环境，实际状态持久化在 `ai_configs.payment_environment`。
- Checkout API、产品 ID 和 webhook 密钥统一由服务端当前环境选择；Live 配置缺失时安全失败，不回退到 Test Mode。
- Checkout 仅使用认证 JWT 中的用户身份，服务端选择环境、套餐价格和产品 ID。
- 前端跳转 Dodo Hosted Checkout，回跳只轮询内部状态，不直接发积分。
- Webhook 严格校验 Standard Webhooks 签名、时间戳、金额、币种和 metadata。
- `complete_dodo_payment` RPC 原子完成交易与积分增加，重复成功事件不会重复到账。
- 数据库保留历史 Paddle 字段，同时增加 provider-neutral 字段和唯一索引。
- 已移除 Paddle.js 依赖、前端适配器、运行时配置和公开品牌文案。

## 尚待外部验收

- 将 `https://www.whatsfate.net/sitemap.xml` 提交至 GSC；本轮未操作 GSC，实际抓取和收录需后续观察。

- 完成退款流程验证；当前 `refund.succeeded` 只确认事件，不会自动冲正积分。
- 在 Dodo Dashboard 归档临时商品 `pdt_0Nmb33Tux3u9tBMs4r6SC`。
- 使用管理员账号对线上支付设置入口进行权限与视觉验收。
- 通过人工法律审核确认支付、隐私和退款文案。

## #3 A03 原单成熟后抵扣（2026-12-30）

- 基线 integration/whatsfate-v3.2 d0058bd。隔离 PostgreSQL 私有 socket 53471，合成 Auth、profiles、payment_logs，按序加载 affiliate 迁移，测试库 restricted=false。仅在同等隔离环境运行 server/supabase/tests/affiliate_maturity.test.sql，事务回滚。
- 红灯依次为可付 1800 而非 3600、3500 门槛制单失败、只修金额后提前占用退款导致到期净额 3600 而非 1800。迁移 20261229030000 同步检查余额、汇总与占用的 mature_at，保留历史。绿灯为首批 USD 36，第二单到期 USD 18，重放刷新仍两批且可付 0。
- 空库重放及 affiliate_maturity、affiliate_finance、affiliate_rehearsal SQL 通过，./init.sh 和 29 项客户端操作回归通过。未覆盖浏览器、托管部署或真实资金。原函数谓词变化会中止迁移，集成需复验。仅处理成熟扣减，不改变注册计佣窗口，不签 D01–D07。

- #6 集成复验（204eacd + b5dacb8）：./init.sh、referral/admin access、PGlite 支付 A06/A17/A21 和事实 SQL 通过。另用私有 socket PostgreSQL 18.4 合成 Auth（JWT sub、profile、积分邀请触发器）及支付外壳，按文件名重放全部 affiliate 与 #9，解除测试库限制后 identity、attribution_deadline、partner_access、admin_settings_command 通过。未复跑浏览器。

## #4 A04 已付冲回结转（2026-12-30）

- 本地 integration/whatsfate-v3.2 204eacd 已含 #3，收尾 fast-forward 检查无新增。复用现有按达人加锁、净额校验及占用，不另记冲回。20261229040000 保持模拟 USD 制单边界，统一可付与应付的环境，并限定同币种同环境的未决阻断。确认模拟付款时记录 paid_at，旧日期未知留空，不回填创建时间。
- 红灯依次为已付日期缺失、合成异环境分录使 USD 20 变 26、异范围冻结阻止制单。绿灯为已付 40 全退后加 10 结转 −30，事务内加 30 至零仍拒绝，回滚后加 50 得 20。两连接用 pg_blocking_pids 确认等待，首笔提交后另一笔拒绝，刷新仅一张新草稿且可付 0，原已付整条记录（含日期和凭证引用）不变，另一达人仍有 40。
- 复验仅用一次性 PostgreSQL 18 私有 socket，合成 auth.users、自动建 profiles（默认 user）、payment_logs，按序加载 *affiliate* 与 20261229090000，隔离库 pilot restricted=false。安装 pg 8 后执行 NODE_PATH=<隔离依赖>/node_modules node scripts/test-affiliate-carry.cjs <绝对socket目录> <端口>，连接 postgres 库，双事务会提交合成数据。另在空库重放，A04、affiliate_finance、maturity、rehearsal、reports、simulated_receipt SQL、客户端操作 29 项及 ./init.sh 通过。
- 未改注册起按渠道成功时间 [0,720h) 的 #9 规则。无 UI 改动，未验浏览器、托管环境或真实资金。迁移依赖既有函数谓词，变化时中止。D01–D07 待签。

- #4 集成复验（31cf80c + 94af55f）：新建私有 PostgreSQL 18.4，合成 Auth、profiles、支付表及 service_role 权限，按序重放全部分销迁移（#2、#3、#4、#6 后加载 #9）。#6 四组 SQL 与 finance、maturity、rehearsal、reports、simulated_receipt 通过。A04 双连接验证 −30、零拒绝、仅一张 20 草稿、旧回单不变。./init.sh、操作 29 项、原支付脚本及临时扩展至全部分销迁移的 A06/A17/A21 和事实 SQL 均通过。仓库支付脚本仍选载迁移，#8 合入时需保留 A17。

## #5 A02 与 A10 的退款、送款互斥（2026-12-30）

- 从 204eacd 快进至 integration/whatsfate-v3.2 fe2a6de。复用 #2 的批次行锁和撤批逻辑。红灯为先提交的回执缺 paymentReference。20261229050000 使 affiliate-commands 使用的 affiliate_batch_command 在锁内记录模拟批次 UUID，同参重放及已提交或未知冲突均返回原号。未修改历史回执。
- PostgreSQL 18.4 禁 TCP、私有 socket 54505，预建 anon、authenticated、service_role BYPASSRLS。以 NODE_PATH=<隔离安装 pg@8 的 node_modules> node scripts/test-affiliate-batch-race.cjs <私有 socket 目录> 54505 复验。脚本创建并删除独立库，仅该库关闭 pilot 限制。注册后第 11 天渠道付款成功，40 天后通知，经 record_affiliate_payment_fact 履约、核净额、制单审批。每对事务用 pg_blocking_pids 确认等待。
- 绿灯：退款先到则 USD 36 批次 failed，旧页 VERSION_CHANGED 无原号；提交先到则退款后 unknown，重放与重送冲突指向同号。双提交仅一个 applied，同请求并发另一个 replayed，重复退款刷新仍 unknown。./init.sh、29 项操作检查、test-payment-window.mjs 和 affiliate_finance、maturity、refund_fact_guard、dispute_event_order、pilot_isolation、rehearsal 六组 SQL 通过。合成基座补齐 auth.users.updated_at 和 service_role 读取 payment_logs、profiles 权限。
- 范围限模拟 RPC。#19 双人复核与改户、#20 正式参考号与查款、托管环境及浏览器集成待验。未操作生产、真实资金或签认 D01–D07。

- #5 集成复验（b9d9984 + 6fb47c4）：保留 #8 和 #5 两条功能记录。私有 PG 18.4 从空库按序应用 #4、#5、#6、#8、#9 等迁移。上述六组及设置、旧限期、报表、模拟回单共十组 SQL 通过。双连接退款先到拒旧额，送款先到维持原号，双提交及同请求重放、A04 通过。./init.sh、操作 29 项及 POLICY_UI=1 全序支付、审批及中英文回归通过。仍限隔离模拟，#19、#20 及正式签认待验。

## #7 注册来源确认与一次归属（2026-12-30）

- 从集成 fe2a6de 起步，快进至 b9d9984、373ef75。沿用未签 D01 的候选行为（有效手填优先，无效或暂停则回退有效点击，点击 30 天，意图最多 30 分钟且不延长点击）。20261229070000 只补充 prepare_signup 的公开码和来源，沿用限流、灰度与消费时资格检查。邮箱和社交入口共用中英确认，取消继续注册且不传意图。先部署迁移，旧响应缺来源时新客户端跳过绑定。未改变注册起默认 [0,720h) 按渠道付款成功时间判断的逻辑，固定归属不代表终身计佣。
- 红灯为 RPC 缺少手填来源、取消仍返回令牌。复验命令为 ./init.sh、node scripts/test-affiliate-referral.cjs（20 项）及 NODE_PATH=<隔离依赖>/node_modules node scripts/test-payment-window.mjs（Node 26、PGlite 0.6.4）。后者重放分销迁移并运行 affiliate_signup_source.test.sql，通过公开 RPC、邮箱 profile 触发器和 OAuth 命令覆盖自购、暂停、无效回退、灰度拒绝、老客、换会话重试、注册时刻与来源不变；A17 同码跨月两人不同截止点、A21 支付边界及既有回归一并验证。
- 本地 Chrome 390×844，Next /auth?mode=register&partner=LUNA88 刷新后手填 UNKNOWN，拦截合成来源及 Auth，中文确认提交含令牌、英文取消无令牌，模拟注册 400 后输入恢复。重登和换设备用独立 RPC 请求及客户端会话重载模拟，未连第三方 OAuth、托管库或真实资金。D01–D07 未签；手机原生确认框按钮语言随系统。迁移依赖既有函数文本，锚点变化会中止。

- #7 集成复验（373ef75 + f89762c）：./init.sh、referral 20、operations 29、POLICY_UI=1 顺序迁移 A05/A17/A18/A21、A06/A15/A24 和中英政策面板通过。另在空白 PGlite 合成 Auth 复验 identity、attribution_deadline、partner_access 和同一 bind_signup 请求三次，均保持 LINK77 及 Auth 注册时间。先迁移再发客户端，未连真实 OAuth。

## #10 A07 按单核费和更正（2026-12-30）

- 本地 integration/whatsfate-v3.2 从 fe2a6de 快进至 b9d9984、373ef75，含 #9。原有管理员核净面板显示选单金额、费用和凭证，切单清空输入，已核单显式更正。沿用 verify_net、预期版本、模拟 USD、权限和请求回执。20261229100000 限定无冻结、无冲回且未被批次占用的已核订单，以原费率和到期时间追加佣金差额，审计保存操作者、请求和更正前后凭证与金额。不改注册起按渠道成功时间 [0,720h) 的默认规则。
- 隔离 TDD 红灯为最新版本更正被 VERSION_CHANGED 拒绝、客户端未发送 correction、面板未显示原凭证。绿灯为合成 USD 100 手续费 6 更正至 5，净额 95，佣金和可付均为 38。未核可付 0，漏费、EUR 混入、越权、旧版和入批后更正被拒，重放仅一条更正审计，达人看不到凭证。
- 复验用 Node 26、独立安装 @electric-sql/pglite@0.6.4，NODE_PATH=<隔离依赖>/node_modules node scripts/test-payment-window.mjs 含 affiliate_fee_review、command_verify_net、finance、maturity、A06/A17/A21 与政策回归。另跑 node scripts/test-affiliate-operations.cjs 30 项、./init.sh。临时 esbuild + Playwright Chrome 合成接口挂载实际面板、翻译与 CSS，中文 390px、英文 1360px 检查凭证、空值阻止、提交与刷新回调、无横向溢出。刷新数据和权限由 SQL 验证。
- 未验托管环境或真实资金。已入批、退损、冻结不开放直接更正，凭证沿用引用。迁移依赖既有命令定义锚点，变化时中止。D01–D07 仍待签。

- #10 集成复验（a164b83 + f2dd0cf）：./init.sh、operations 30、POLICY_UI=1 顺序迁移及支付政策、中英面板、fee_review 和 command_verify_net 通过。独立 PGlite 追加断言验证重放后仅一笔 +40 美分佣金差额、一次更正审计，漏费、混币、越权拒绝。#7 重放及三组身份 SQL 再过。限模拟，未签认。

## #13 A14 套餐确认与积分消费明细（2026-12-30）

- 起点 373ef75，先跑 ./init.sh 和隔离 test-payment-window.mjs，后快进合入 #7、#10 至 8af6641。红灯为未确认仍返回 200、消费 metadata 为空、充值页缺确认框及明细。真实入口为 /recharge → payment-checkout 和 divination-draw 使用的 consume_credits。
- 20261229130000 迁移保留原订单空确认，服务端记录服务条款与退款政策日期、套餐、币种、价格、积分及确认时刻。更新法律文本时同步更新 nextjs/lib/checkoutTerms.ts 与 payment-checkout 的日期。旧确认不得取回不同版本的收银台。已签发的外部链接不在本地撤销范围内。
- 保留分享奖励依赖的单笔 −10 流水，metadata.allocations 记录有序批次及扣量。原有不可还原消费标记 reconciliation_required，未猜测批次。充值页按 RLS 分页展示本人明细。隔离试验用 Node 26、独立 NODE_PATH 指向安装 @electric-sql/pglite@0.6.4、esbuild、playwright-core 的 node_modules 和本机 Chrome。
- node scripts/test-credit-trace.mjs 验证先购后赠、同类 FIFO、3+3+4、余额 14→4、冻结不足回滚、幂等冲突和越权拒绝。node scripts/test-checkout-consent.mjs 以合成 Auth、PostgREST 和渠道适配器验证 401、旧版或换包 409、保存、重放与唯一键冲突分支。node scripts/test-checkout-ui.cjs 用本地实际组件和合成网络检查中文 390px、英文 1360px，覆盖错误、刷新清空确认、明细和历史待核。
- 仅本地合成验证。未访问托管库、真实资金及生产，未代签 D01–D07。#9 仍为开放依赖，已集成本地实现，保持注册起 [0,720h) 按渠道付款成功时刻判定。
- 8af6641 上最终 ./init.sh、上述三组 A14 及 node scripts/test-payment-window.mjs 均通过，含 A05/A18、A06/A21、A17、政策与费用 SQL。

- #13 集成复验（8af6641 + e85cf36）：接续暂存合并，记录前索引与来源提交一致。./init.sh 及上列四组脚本通过。test-payment-window 按文件名顺序重放相关迁移至 20261229130000，签名支付重放、冲突、金额拒绝、政策和费用 SQL 均通过。旧版或换包 409，确认版本与时刻落库，中 390 / 英 1360 通过。3+3+4 扣 10，14→4，冻结不足回滚、跨用户不可见、越权扣分拒绝和历史待核通过。条款 2026-09-01、退款 2026-05-27 两端一致，需手动同步。已发外链无法本地撤销。仅隔离合成验证。

## #11 注册窗口逐笔佣金（2026-12-30）

- 从 8af6641 续做，115ca16 实现，c7cd164 合入本地 integration/whatsfate-v3.2 7f8bb35。20261229110000 仅对签名支付命中内置默认规则时使用注册窗口快照，保留已复核版本优先级、定制旧规则及历史快照。达人 /partner 显示注册、测试已核付费去重人数、首购或复购、比例和付款时间。
- 隔离红灯：略过本票迁移，四笔合计 3800 而非 15200 美分，注册数缺失；原页面复购标签 0 而非 3。绿灯：签名 HTTP → 核净命令 → partner_overview，注册 2 人，1 人首购加三次复购，单笔 USD 100−5=95，40% 各 38。第二人窗口外首购正常履约。A20 注册起点及截止前一秒计佣，满 720h 和后一秒只履约，每笔成熟时间另从付款起算。A21 迟到、并发及换事件号重放、缺时间待核通过。其他达人不可见本单，费用凭证未泄露。
- 合入后 ./init.sh、node scripts/test-affiliate-operations.cjs 30 项、ORDER_UI=1 POLICY_UI=1 NODE_PATH=<隔离依赖>/node_modules node scripts/test-payment-window.mjs 通过（Node 26、PGlite 0.6.4、esbuild、playwright-core、本机 Chrome）。真实达人页使用合成会话和 RPC 返回值，中英 390px 检查错误重试、刷新、四行标签及页面宽度；政策页中英 390/1360px 和支付、核费、成熟等 SQL 通过。
- 仅本地模拟，未接托管库、生产或真实资金。迁移依赖既有函数文本锚点，变化时中止。首购标识沿用入账时快照，乱序跨单通知不追改旧标签。D01–D07 待签。

### #11 乱序签名通知复验（2026-12-30）

- 35214f9 上重现：UTC 2025-01-01 注册，先报 1 月 30 日 23:59:59 并核净 3800 美分，再报注册起点，首次和换事件号均 200 requires evidence，核净 invalid。旧顺序保护将等费率注册窗口与依赖顺序的旧规则一并拦截。
- 20261229110001 保留旧规则、缺时间和冲突保护。签名支付遇到更晚的注册窗口订单可继续入账，在原事务按渠道时刻及同刻订单 ID 校正注册窗口首购标识，不改费率、成熟时间或账本。替代上一节关于乱序标签的限制。未自动处理历史已进入人工复核的记录。
- scripts/test-payment-window.mjs 永久回归分别将恰满 720h 订单放在最先和最后通知。两组均三单 30 积分，起点首购、截止前一秒复购各 3800，合计 7600 美分，截止单无佣金，换事件号无重复。./init.sh、operations 30、ORDER_UI=1 POLICY_UI=1 支付窗口 A19–21 及 SQL、A14 test-credit-trace.mjs、test-checkout-consent.mjs、test-checkout-ui.cjs 均通过。依赖同上，仅隔离合成；已含本地集成 7f8bb35，未改集成树。

- #11 集成复验（7f8bb35 + 3c7e6b4）：基线 init 和隔离支付 smoke 通过。合并后 ./init.sh、operations 30、ORDER_UI=1 POLICY_UI=1 顺序重放相关迁移至 20261229130000、A19–21、费用/政策/成熟 SQL、A14 三组及上述中英 UI 均通过。2025-01-01 UTC 注册，先报 1 月 30 日 23:59:59 后报起点并换事件号重放，720h 单先报或后报均三单 30 积分，起点首购、前一秒复购各 3800 美分，截止单零佣。另在内存中暂缓 110001 重现旧待核，补跑该迁移后 payment_logs 行不变、总积分 20、起点零佣且核净仍 invalid。历史待核需人工处理，文本锚点仍受上游函数变化影响。限本地模拟，未签认。
## #14 A08／A09 普通整单退款（2026-12-30）

- 工作树与本地 integration/whatsfate-v3.2 同为 7f8bb35，结束前 git merge --ff-only 确认无新增提交。#2、#13 在 GitHub 仍开放，本地已含撤批与消费批次实现。先跑 ./init.sh、隔离支付 smoke，红灯为缺 request_order_refund、结案和查询 RPC，无佣金全退被拦，浏览器找不到订单与退款。
- /recharge → 订单与退款，按本人查看、申请和邮件申诉。20261229140000_order_refund.sql 以渠道付款成功至锁后受理时刻 [0,336h) 检查原购买批次，原子冻结可用额及佣金，沿 #2 撤销未送批次、保留已占原号。未决不自动释放。每单一个普通申请，驳回后复议走申诉。注册起 [0,720h) 的计佣资格不改。
- Node 26，NODE_PATH 指向隔离安装 @electric-sql/pglite@0.6.4、pg、esbuild、playwright-core 的 node_modules。本轮 ./init.sh、node scripts/test-payment-window.mjs、node scripts/test-credit-trace.mjs、node scripts/test-checkout-consent.mjs、node scripts/test-checkout-ui.cjs 均通过。Chrome 合成接口挂载实际充值页，中文 390px 和英文 1360px 检查申诉、错误重试、冻结 10、刷新恢复和页面宽度。
- REFUND_PG_BIN=<本地 PostgreSQL 17 bin 目录> node scripts/test-payment-window.mjs 也通过。脚本临时 initdb，仅 Unix socket，固定 UTC，结束即销毁。pg_blocking_pids 确认第二事务等待，两种顺序各仅一笔 −10。验 336h 前一秒与截止后、匿名和跨用户拒绝、冻结中断回滚、跨期消费其他批、重复驳回、无佣金整退。签名本地 HTTP 先退后付、乱序争议、重复事件，模拟核费 100−5 后佣金 38，全退结案重放余额 0，后续拒付不重复冲回。
- 仅本地合成。close_order_refund 限 service_role 凭证结案，不发起退款。有佣金先沿用现有财务复核，无佣金需单一匹配的全额成功事实。复杂冲突留待人工核对。渠道事实测试启用本地 AFFILIATE_ENABLED，托管环境、客服后续工单、真实资金和生产均未验证，D01–D07 未签。

- #14 集成复验（dd72d08 + 3eb4f39）：基线 init 和隔离支付 smoke 通过。合并后 ./init.sh、operations 30、ORDER_UI=1 POLICY_UI=1 支付窗口（PGlite）、REFUND_PG_BIN 临时 PostgreSQL 17.10 支付窗口、credit-trace、checkout-consent、checkout-ui 全通过。相关迁移顺序至 140000，含 110001。#11 乱序两组 30 积分及 7600 美分。#14 两种锁序各一笔 −10，中断回滚、跨期另批消费、重复驳回、权限、签名先退后付和乱序争议通过。另经 stdin 临时扩展 PG 测试，用同一订单 provider_paid_at 加 336h 前一秒和整点直接调用 private.can_request_refund 得 true/false，full 案申请时间回拨 40 天后全退重放及后续拒付仅冲回 3800 美分、账本净零。仅模拟申请时间跨期，未实跑资金结算，签认与人工复核限制同上。

## #18 财务模拟制单（2026-12-30）

- 起点 827493e，gh #1、#18 无评论，#4/#8/#11/#14 虽开放，集成树已有对应实现。开工 ./init.sh 和隔离支付 smoke 通过。红灯依次为截点前一秒仍入批、请求新增参数仍 HTTP 200、中文财务表单缺 cutoff_at。
- 管理员 → 订单与测试结算 → 创建模拟结算批次。20261230060000_affiliate_settlement_cutoff.sql 要求 UTC 或带偏移量的截点和公司到账凭证编号，门槛按本批和生效政策取高。只取模拟 USD，锁定同组已成熟且无未决事件的已核分录，保留已知的成熟订单负项以防回拨截点绕过冲回。凭证只进管理员概览。命令按请求参数记指纹，回执含原批号及金额。原注册起 720 小时按渠道成功时间计佣的规则未变。
- Node 26，隔离 NODE_PATH 安装 PGlite 0.6.4、esbuild、playwright-core、pg。./init.sh、node scripts/test-affiliate-operations.cjs 30 项、ORDER_UI=1 POLICY_UI=1 node scripts/test-payment-window.mjs。A01 36 撤批冲回 18，20 顺延、10 重建并再审批。A03 36 先入批，未成熟负项不抢扣，到期 18 仅一次。A15 1999 留存，2000 含 720h 整点，提前一秒及非法输入拒绝。Edge 本地合成 HTTP 非管理员 403、已支付后同参重放 200 原批、异参 409。中 390px 英 1360px 未决退款排除，2801 门槛报错、2800 成功、刷新保留凭证。
- REFUND_PG_BIN 指向隔离 PostgreSQL 17.10，test-payment-window.mjs 临时 Unix socket 实例上另跑 test-affiliate-carry.cjs 和 test-affiliate-batch-race.cjs（参数为同实例 socket 目录和端口），负 3000、零顺延、并发一个 2000 草稿、原回单不变，批次竞态通过。ZIWEI_PILOT_TEST_DIR 指向含 PGlite 和 pgvector 的隔离安装，node scripts/test-affiliate-pilot-local.mjs 顺序迁移和环回签名场景通过。
- 限本地合成，沿用 admin 权限。到账编号由财务填写，未接银行核验。旧调用方需补新字段，迁移依赖既有函数文本。未连远程库、生产或真实资金，D01–D07 未签，D05/D06 正式口径和托管验收待定。
## #12 历史订单、原注册证据与跨期退款（2026-12-30）

- 起点 dd72d08，./init.sh 和隔离支付 smoke 通过。5b5996a 增量迁移 20261229120000，5a9d2e4 合入本地 integration/whatsfate-v3.2 827493e，b7a0897 增加逐单规则显示及升级回归。#11 在本地已集成，GitHub 依赖仍 OPEN。
- 红灯为非有限注册时刻被当成窗口外、恢复原证据并同步后仍有待核、管理页缺注册原因、达人旧单缺规则标签。现由签名 HTTP 入账，原 Auth 时刻空或非有限则履约 10 积分、零佣待核；管理员可查原因，达人不可见付款问题。合成恢复原证据后旧 sync_payments RPC 生成佣金并移除该待核，不补造时间。
- A24 在 110000 之前用旧 finance 写核费、制单、批准、提交和模拟回执 SIMULATED-A24，再顺序升级至 140000。旧单和批次读回一致，原注册起第 720 小时前一秒复购按 40%，旧单全退回单不变。另测 20% 旧单在 40% 和 35% 两次复核生效后按 USD 95 × 20% 冲回 1900 美分。
- A22 合成 UTC 1 月 1 日注册，1 月 30 日 23:59:59 渠道付款，2 月 2 日签名全退和复核各重放。已付批次 15200 美分原样保留，余额 −3800；未付另单 +3800 后退回 −3800 总余额，两笔原成熟时刻与快照不变，截止点另购仍只履约。
- 合入后 Node 26，NODE_PATH 指向隔离安装 @electric-sql/pglite@0.6.4、playwright-core 和 esbuild。./init.sh、node scripts/test-affiliate-operations.cjs 30 项、node scripts/test-credit-trace.mjs、node scripts/test-checkout-consent.mjs、node scripts/test-checkout-ui.cjs 通过。ORDER_UI=1 POLICY_UI=1 node scripts/test-payment-window.mjs 使用本地 Chrome 和合成会话，达人中英 390px 重试、刷新、切换后旧回执和管理员入口消失，后台中文 390px 英文 1360px 复验待核原因、错误和刷新。
- 只验证本地合成数据。未跑托管、真实出款或生产迁移，未签 D01–D07，尤其未设 D03 真实切换日期。仍依赖现有 job 函数文本锚点，改变时迁移中止；不回写旧结清或已完成任务。真实历史缺证需人工核对。

- #12 集成复验（827493e + 6488e40）通过。合并前后 init、隔离支付 smoke，合并后 operations 30、A14 三脚本、双 UI 支付窗口和临时 PostgreSQL 17.10 双锁序通过。另取支付脚本建表和 migrate(false)、migrate(true) 连续执行，空合成基表无业务数据按序至 140000，clear_registration_review 已创建。升级路径保留 SIMULATED-A24，缺证两笔待核，恢复一笔同步后消项。A19–21 乱序、A22、A24 和 #14 均通过。
### 2026-12-30 #15 客服匹配与结案
- 本树基线与收尾 integration/whatsfate-v3.2 均为 827493e，含 #14（GitHub 依赖仍 open）。基线和收尾 ./init.sh、隔离 node scripts/test-payment-window.mjs 均通过。沿用注册起 720 小时按渠道付款成功时间，A19–21 回归通过。
- /admin 支付页 → 退款客服。现有 admin 角色按待处理列表或站内订单 UUID 查原单，邮件人工录入当前账户邮箱和凭证编号。站内证据用原单、登录人和服务端受理时间。共享 #14 原子冻结，结案记录操作者与独立凭证。无转账，部分退款、拒付或冲突交财务。邮箱变更或特殊申诉须人工核对。
- Node 26，NODE_PATH 指向隔离安装 @electric-sql/pglite@0.6.4、pg、esbuild、playwright-core。SUPPORT_UI=1 REFUND_PG_BIN=<本地 PostgreSQL 17.10 bin> node scripts/test-payment-window.mjs 通过。仅临时 Unix socket、回环 HTTP 签名 webhook、真实 SQL，Chrome 390px 中英文组件经本地 RPC 桥验证普通用户拒绝、错邮箱、受理、重载待办、驳回。红测依次捕获缺 RPC、邮箱未拦截、无队列、缺界面及渠道金额缺失。
- A08/A09 双事务两种锁序、336h 前一秒及截止、跨期、先退后付和乱序争议通过。10 积分重复申请固定首次时间与证据，驳回两次余额 10，全退两次余额 0，本人订单可查结果。部分退 2500 分保持 pending，拒绝两种结案。退款后同损拒付仅冲 3800 分。node scripts/test-checkout-ui.cjs、test-credit-trace.mjs、test-admin-affiliate-access.cjs（均在 scripts/）通过。
- 仅合成环境，未验证托管鉴权、真实邮件或资金，未操作远程库或生产，D01–D07 未签。后续集成复核跨票场景。

- #15 集成复验（2d6ae78 + 3296ffe）通过。沿用 #12 分段升级并按序加入 20261230030000，空合成基表及旧批次升级均通过。./init.sh、PGlite 支付窗口、临时 PostgreSQL 17.10 同开 SUPPORT_UI=1 ORDER_UI=1 POLICY_UI=1 通过，含 A08/A09 两种锁序、签名 HTTP、重复驳回、全退、部分退冻结、A19–21、A22/A24。后台权限 6 项、A14 追溯及充值 UI 通过。仍限本地合成。

- #18 集成复验。合入 #12 2d6ae78 后 A22 升级后测试缺制单依据报 22023，已仅补升级后调用，升级前 A24 保留原请求。再合入 #15 c0fa4d5，复跑 ./init.sh、operations 30、ORDER_UI=1 POLICY_UI=1 支付窗口含 A22/A24 及中英浏览器、隔离 PG 17.10 支付窗口及 carry、batch-race、pilot-local 顺序迁移至 20261230060000 及环回 HTTP 均通过。仅本地合成，限制见上方 #18。

- #18 独立合并复验（c0fa4d5 + 398a088）。前后 ./init.sh、PGlite payment-window 通过，pilot-local 从 schema 顺序到 20261230060000 通过。operations 30 项、临时 PG 17.10 上 payment-window 同开 ORDER_UI、POLICY_UI、SUPPORT_UI 通过，含 A01/A03/A15、720h 边界、A24 旧回单、中文 390 英文 1360 未决退款隔离、错误和刷新。另在关闭临时实例前以连接的 host、port 跑 carry 和 batch-race，负 3000、零结转、单个 2000 草稿及竞态通过。
- 临时 Node registerHooks 将 policy-ui 的 send 通过 127.0.0.1 随机端口转发给真实 Edge handler 和合成鉴权，单缺或双缺 cutoff_at、arrival_evidence 均 400，非管理员 403，改参 409，同参重放原批 2000 分。旧制单调用方须升级。仅模拟，凭证未核银行，D05/D06 待签认。

- #16 独立集成复验（6bff0ab + 70cba89）。合并前后 ./init.sh、PGlite payment-window 通过。pilot-local 从 schema 顺序重放至 20261230060000（含 040000），签名回环通过。隔离 PostgreSQL 18.4 同开 SUPPORT_UI、ORDER_UI、POLICY_UI，A09 双锁序、A22 未付与已付、D04 两单分别冲回 USD 19/20、剩 USD 19/18、同损拒付去重、已付批次回单不变、#18 截止重放与退款隔离、中英 390px 客服差异纠正与刷新通过。batch-race 首跑 42P01，测试基表漏载退款依赖，仅同步 payment-window 的三项迁移后 batch-race 和 carry 通过。限本地合成，重叠仍需人工核实，费用方案未签认。

### 2026-12-30 #19 独立复核和付款前核查
- 起点 6bff0ab，./init.sh、隔离 payment-window 通过。d7e1bc9 后合入集成 tip 1efda2a（#16），迁移 20261230070000。/admin → 达人分销 → 订单与测试结算 → 独立复核与模拟付款。沿用合成 admin 双身份，列出收款版本、逐项正负金额、付款 ID、费用及到账依据。退回留原因，可同时更换模拟账户版本。旧无快照未送批只能退回重制，已送仍用原号。
- TDD 红测先见自审成功、HTTP 缺摘要、改户重制仍为 v1、缺界面及布尔退回原因误收。合并后 --all-sql 另发现 #16 复核读权限不足及完整 schema 注册夹具缺邮箱。仅授 service_role 读取 order_losses 的 payment_id/refunds/disputes，夹具补合成邮箱。
- Node 26，隔离 npm 前缀装 @electric-sql/pglite@0.6.4、@electric-sql/pglite-pgvector、pg、playwright-core、esbuild，NODE_PATH 指向该 node_modules。收尾 ./init.sh、node scripts/test-affiliate-operations.cjs 30 项、ZIWEI_PILOT_TEST_DIR=<前缀> node scripts/test-affiliate-pilot-local.mjs --all-sql 的 23 份 SQL 和环回 HTTP 通过。制单旧请求 400，A 自审 403，B 缺摘要 409、空白或布尔原因 400、有效批准 200，旧摘要送款 409。批次与概览用 service_role，鉴权为合成适配器。
- node scripts/test-payment-window.mjs 在 PGlite 及 REFUND_PG_BIN=<PG 17.10 bin> POLICY_UI=1 ORDER_UI=1 SUPPORT_UI=1 下通过。批准后修改费用凭证阻止送款。Chrome 中 390 英 1360 自审禁用、切身份批准、改户退回、错误和刷新通过。A19–22 仍按注册起 720 小时和渠道成功时刻。用 test-refund-race.mjs 的 isolatedPostgres 创建只监听临时 socket 的实例，在支付脚本关闭前用该 host、port 执行 test-affiliate-carry.cjs，A04 通过。另建带三角色的临时实例运行 node scripts/test-affiliate-batch-race.cjs <socket> <port>，A10 改户先行旧页冲突、重制版本 2、退款两种锁序、争议撤批、双提交唯一原号和同请求重放通过。
- 限制：改户是模拟批次退回时递增版本，不存真实账户。未访问远程库、生产或资金，未跑 Staging 脚本，仅适配调用和语法检查。D01–D07 未签，#5/#18 在 GitHub 仍 open，集成分支已含相关实现。

- #19 集成复验（1efda2a + 2da635c）。init、operations 30、pilot-local --all-sql 顺序至 070000 共 23 SQL 与签名回环、自审 403 和独立批准、双引擎 payment-window、中文 390 英文 1360 改户退回刷新、batch-race 两锁序与原号重放通过。临时 PG 追加断言将已批准 basis 的 review、review_digest、approved_by、approved_at 置空，提交 conflict，退回重制有摘要。order_losses 的 service_role SELECT 恰三列，anon/authenticated 实读均 42501。仅合成。

- #17 集成复验（dcbd21c + ad311ae）。init、operations 30、pilot-local --all-sql 顺序 030000 至 070000、双引擎 payment-window、临时 PG batch-race 均通过。A09 双锁序、A22 已付与未付跨期、720h 无佣金迟到开案已决、中英 390 刷新成熟秒、A10 两种锁序及无摘要旧批通过。限合成，新投递生效，旧未决未回填。
### 2026-12-30 #22 达人中心
- 基线和收尾 integration/whatsfate-v3.2 1efda2a，已含 #11、#16（GitHub 仍 open）。页头 → /partner → affiliate 的 me 与 partner_overview。迁移 20261230100000 在本人账单查询中附带分享资格，暂停保留历史、返回空码。页面校验两次身份一致，按账号重建。暂停在刷新或重新加载后反映，无实时推送。
- Node 26，隔离 NODE_PATH 安装 @electric-sql/pglite@0.6.4、playwright-core、esbuild。本树先 ./init.sh 和 node scripts/test-payment-window.mjs。红测捕获 HTTP/RPC 缺 membership、320px 溢出、长链接输入缺失和负数币种不明确。收尾 ./init.sh、node scripts/test-affiliate-operations.cjs 30 项、ORDER_UI=1 node scripts/test-payment-window.mjs 通过。合成 Auth 和 pilot，回环 HTTP 真实 Edge 与 SQL，401/403、伪造 partner_id 不越权、签名支付与退款重放通过。
- A12/A13 浏览器加载真实页面与样式，合成会话和账单响应。中英各 320/390/820/1360，64 字符推广码剪贴板失败可全选，重试、刷新、暂停无分享、空记录、切号旧回执及管理入口消失。1 月 30 日 23:59:59 UTC 的单据 3 月 1 日同秒最早可审核，FAQ 说明不代表到账，冲回及余额各 -USD 38.00。
- A19 注册 2、已核 1 人、首购及三次复购共 USD 152；注册起 720 小时按渠道付款成功时间，截止及之后不计佣，期外首购发 10 积分。A20–22/A24、D04 回归通过。限本地合成，未验证托管、生产或真实资金，未签 D01–D07。迁移依赖已有函数文本锚点，变化时中止。应先升级 SQL 再更新页面，否则缺身份快照时页面拒绝显示。

- #22 集成复验（283e893 + 5278957）。保留 time 元素及 UTC 秒、合并两组 ORDER_UI 断言。init、operations 30、pilot-local 全序至 100000、23 SQL 和回环、双引擎 payment-window、batch-race 通过。A12/A13 中英 320/390/820/1360 刷新、剪贴板失败手选、切号、暂停无链接、-USD 38.00、空态及 23:59:59 UTC，A19 四单一人、#17 与 A10 回归通过。限合成，暂停需刷新，先部署 SQL。

### 2026-12-30 #20 出纳原号查款（A10/A11）
- 本地 integration/whatsfate-v3.2 c9a2ce9 含 #19，GitHub 依赖仍 open。管理员 → 达人分销 → 订单与测试结算 → 独立复核与模拟付款。沿用 approved → submitted 锁内占用的批次 UUID。仅首次 applied 与原号一致时显示一次演练提示，重载、处理中、差异和未知只查原号。
- 20261230080000_affiliate_payout_lookup.sql 在现有命令指纹中纳入 lookup。管理员概览返回结果和版本，原 finance RPC 在批次行锁下校验版本、原号、金额、币种、查款结论及凭证编号，沿用审计。查到成功保留回单，明确未扣款才释放并重新制单复核。旧在途批次首次查款版本为 0。历史已付回单保持不变。
- 红测发现任意文字关单 HTTP 200、直接 RPC 仅凭回执即标成功、界面缺少占号和查款。隔离 Node 26，NODE_PATH 指向临时 npm 前缀的 node_modules，含 PGlite 0.6.4、pglite-pgvector、pg、esbuild、playwright-core。./init.sh 和 node scripts/test-payment-window.mjs 基线通过。收尾 node scripts/test-affiliate-operations.cjs 30 项，ZIWEI_PILOT_TEST_DIR 指向该前缀运行 node scripts/test-affiliate-pilot-local.mjs --all-sql，23 SQL 与回环签名 HTTP 覆盖 403、原号同参重放、异参冲突、错误凭证拒绝、差异锁定、明确未扣款后新号重制。
- 临时 socket-only PostgreSQL 18，REFUND_PG_BIN 指向本地 bin 跑 node scripts/test-payment-window.mjs，注册起 720h 按渠道成功时刻、截止不计、A09 两锁序通过。node scripts/test-affiliate-batch-race.cjs 和 test-affiliate-carry.cjs（临时 socket 目录及端口）双提交一胜，退款和改户竞态、A04 原回单及 2000 分重制通过。
- 仅本地合成，人工查款结论与凭证编号由获授权管理员录入，未连接银行核验真实性。未代签 D01–D07，未操作真实资金、远程环境或发布。旧调用端提交终态须升级补充查款字段。
- 最新集成 c9a2ce9 收尾 ./init.sh、POLICY_UI=1 node scripts/test-payment-window.mjs 通过。中文 390、英文 1360 真实管理组件与样式、合成会话，首次占号，刷新只查原号，处理中重载，凭证金额不符报错仍锁定，录入正确原号、金额、币种和凭证后回单可见且不再允许送款。
### 2026-12-30 #23 推广转化
- 基线及收尾 integration/whatsfate-v3.2 c9a2ce9 已含 #22。真实 ?partner= → validate_candidate，签发成功写私有点击，浏览器随机 UUID 只落摘要。运营订单与测试结算及 /partner 共用 affiliate_finance 的角色范围和 FinanceLists。已核测试订单按币种、账户去重，部分退损取已核剩余净额，缺依据时净额待核，全退移出有效统计。未改变归属、佣金快照和付款规则。
- Node 26，临时 npm prefix 安装 @electric-sql/pglite@0.6.4、@electric-sql/pglite-pgvector、esbuild、playwright-core，NODE_PATH 指向其 node_modules，ZIWEI_PILOT_TEST_DIR 指向 prefix。先 ./init.sh 和 node scripts/test-payment-window.mjs。红测见 HTTP 无 traffic、浏览器无访客标识、RPC 无 conversions、界面无统计区域及候选清理后点击 3→0。最终 ./init.sh，node scripts/test-{affiliate-referral,affiliate-operations,admin-affiliate-access}.cjs 各自运行 21/30/6 通过，node scripts/test-affiliate-pilot-local.mjs --all-sql 顺序到 110000、23 SQL 与回环通过。
- ORDER_UI=1 POLICY_UI=1 node scripts/test-payment-window.mjs 通过。签名通知、复购全退重放 A23 注册恒 8，人数/单数/USD 净额/佣金 2/3/275/110 → 2/2/180/72 → 1/1/85/34。事务内 EUR 85/34 与 USD 190/76 分列。3 点击 2 访客清理后保留。回环 401/403 及伪造范围、达人中英 320/390/820/1360 错误重试、刷新净额 380→285、切号，运营中 390 英 1360 重载通过。A19–21 注册起 720 小时按渠道付款成功时刻含起不含止，A24 保留旧单规则。
- 仅本地合成 Auth、PGlite 及浏览器，未接远程、生产、真实资金，未签 D01–D07。先迁移再部署前端，函数文本锚点变化会中止。仅回填尚存候选，已清理历史不可恢复。无标识只计点击，清存储或换设备会分作新访客，访客数不是实名人数。

- #23 集成复验（c9a2ce9 + af67400）。合并前后 ./init.sh、隔离 PGlite payment-window 通过。合并后 referral/operations/admin-access 21/30/6，pilot-local --all-sql 顺序至 110000、23 SQL 与签名回环通过。ORDER_UI=1 POLICY_UI=1 中英达人 320/390/820/1360，运营中 390 英 1360，A23 注册恒 8，2/3/275/110 → 2/2/180/72 → 1/1/85/34，EUR/USD 分列，401/403、伪造范围、A24 旧单及复购通过。3 点击 2 访客清理后保留。另在 migrate(true) 前签发无 visitor_id 的 TEST 候选，临时断言升级后点击数等于存量候选且访客摘要数零，再签发旧请求只增一次点击。仅合成，历史已删除候选无法恢复，先迁移后部署。

### 2026-12-31 #20 集成复验
- a5743f8 同步 dc04bb3 得 048b33a，再以 --no-ff 合入。#1、#20 无评论，#19 已合入但票仍 open。两侧基线 init 与 payment-window 通过，同步及合入后 ./init.sh、referral/operations/admin-access 21/30/6、pilot-local --all-sql 23 项及签名回环、ORDER_UI=1 POLICY_UI=1 node scripts/test-payment-window.mjs 通过。
- A10/A11 中文 390、英文 1360 独立复核、改户、占号后刷新和处理中只查原号，金额差异锁定、匹配回单，HTTP 覆盖重放、过期查款及明确未扣款。达人中英 320/390/820/1360。A23 注册 8，人数/单数/USD 净额/佣金 2/3/275/110 → 2/2/180/72 → 1/1/85/34。
- 临时 PostgreSQL 18.4 仅 Unix socket，REFUND_PG_BIN 运行 payment-window，A09 双锁序、A19–21 注册起 720 小时按渠道成功时刻含起不含止、逆序通知及 A24 通过。batch-race 与 carry 通过，双提交一胜，A04 原回单不变、仅一笔 2000 分草稿。carry 使用 payment-window 全迁移夹具，补合成 auth.users.email_confirmed_at 和注册建档触发器并解除本地 pilot 限制。仅本地合成，查款凭证真实性依赖人工核实，未签 D01–D07，未触及生产或真实资金。

### 2026-12-31 #21 独立付款核验与财务对账
- gh 读取 #1 与 #21（无评论），原生依赖 #20 仍 open，代码已在基线及收尾 integration/whatsfate-v3.2 e1a94d1。独立 ./init.sh 通过。首次 smoke 缺 PGlite，临时 npm prefix 安装 @electric-sql/pglite@0.6.4、@electric-sql/pglite-pgvector、esbuild、playwright-core、pg、@embedded-postgres/darwin-x64，NODE_PATH 指向其 node_modules，ZIWEI_PILOT_TEST_DIR 指向 prefix，node scripts/test-payment-window.mjs 基线通过。
- 红测依次出现未知回单动作、无独立匹配、损坏文件 400 未校验、界面无流水输入。迁移 20261231010000 复用 pilot 授权与私有回单，默认无人获任命。合成管理员须列入 private.affiliate_verifiers，不能为制单人、审批人、操作批次者、收款人或所选回单上传者。查款成功保留 paid_simulated，独立核验另记唯一流水、凭证摘要、人员与时间。旧批次不补造核验。流水在模拟域内去两端空格、统一大写后唯一。同参重放原结果，不重复记账。
- 停新付款后仍查款及对账 2000 分，核实佣金减模拟已付等于期末未付，核验前后汇总一致。金额、币种、回单编号、摘要、回单 ID 差异拒绝。REFUND_PG_BIN 指向临时 18.4 bin（包内 hydrate-symlinks 后），Unix socket-only payment-window 两个 service_role 会话同步阻塞竞争，仅 TEST-016 成功，OTHER 返回 22023，A09 双锁序、A19–21 注册起 720 小时按渠道成功时刻含起不含止、A22/A24 历史回单通过。
- 收尾 ./init.sh、operations/admin-access/referral 30/6/21、node scripts/test-affiliate-pilot-local.mjs --all-sql 顺序至 20261231010000、23 SQL 与签名回环 A11 明确未扣款及重放通过。ORDER_UI=1 POLICY_UI=1 node scripts/test-payment-window.mjs 覆盖达人中英 320/390/820/1360，运营中文 390 英文 1360 原号刷新、处理中、差异、查款成功后切 C，跨批 test-016 重复拒绝，TEST-017 对账并重载。真实 Edge handler 合成 Auth 与内存 Storage，下载 200，其他身份和撤管理员后 403，损坏对象 500。
- 仅本地合成，未操作远程、生产、真实资金或签认 D01–07。先迁移再更新 affiliate-receipts-v2 与前端，函数文本锚点缺失会中止。文件完整性由服务核验，文件内容与渠道真实性仍依赖人工比对，未接银行。沿用管理员和所属达人下载范围，每次重新鉴权。

### 2026-12-31 #21 集成复验
- 干净 e1a94d1 与远端一致，#1/#21 无评论，依赖 #20 仍 open 但已合入。基线 ./init.sh 与临时 PGlite payment-window 通过，dde2811 已含基线，--no-ff 合入后按上节临时依赖与命令重跑，init、30/6/21、迁移至 20261231010000、23 SQL 与签名 HTTP 通过。
- ORDER_UI=1 POLICY_UI=1 达人中英 320/390/820/1360、运营中 390 英 1360 通过。A11 原号占用一次、刷新、处理中、差异锁定、成功匹配，回环明确未扣款及重放。A16 跨批重复拒绝、独立对账重载、停付后 2000 分余额复算、下载撤权及损坏拒绝通过。
- REFUND_PG_BIN 临时 PG 18.4 双连接仅 TEST-016 成功，OTHER 22023。A09 两锁序、A19–21 注册起 720 小时按渠道成功时刻含起不含止、逆序 30 积分与 7600 分通过。A22 退款后 15200 分原批次含回单不变，A24 升级前已付及两次改规后旧单按 20% 退款通过。仅本地合成，未签认、未接真实资金或远程业务环境。历史核验不补造，渠道真实性仍需人工核实。

### 2026-12-31 #25 自定义演练及异常场景
- gh 读取 #1、#25，均无评论，原生依赖 #17、#21 仍 open，已合入。起点及收尾本地 integration/whatsfate-v3.2 均 0009f0d，git merge --ff-only 无新增。前后 ./init.sh 和 payment-window 通过。按 #1 确认入口，红测固定 3600 而非 4000、改户动作无效、无结转、无异常查款、界面缺输入、空延时被接受和无演练时钟后逐项修复。
- 20261231030000 只改演练表和演练函数。注册 UTC 零点，渠道成功偏移秒，模拟到期跳到冻结终点。只读正式 current_affiliate_policy(NULL,paid) 全局规则，默认 720 小时含起不含止，40%，不导入真实达人身份、凭证和订单。部分退款为净额折半的合成比例样例，拒付为累计全损。已分配冲回的来源锁定，明确未扣款终止该演练。先迁移再更新管理界面，沿用现有开关和成员权限。
- 临时 npm prefix 安装 @electric-sql/pglite@0.6.4、@electric-sql/pglite-pgvector、pg、esbuild、playwright-core、@embedded-postgres/darwin-x64，NODE_PATH 指向该 node_modules，ZIWEI_PILOT_TEST_DIR 指向 prefix。node scripts/test-affiliate-pilot-local.mjs --all-sql 及追加 --production-baseline（只读本地 git 历史）分别通过 23 SQL、签名回环、旧回执重放。REHEARSAL_UI=1 node scripts/test-payment-window.mjs 以 Chrome 中文 390 英文 1360 实测组件接本地 RPC，拒权、费用错误后恢复、100−5 佣金 38、原号处理中重载通过。
- 包内 hydrate-symlinks 后 REFUND_PG_BIN 指向 native/bin，node scripts/test-payment-window.mjs 临时 PG 18.4 仅 Unix socket，A02 提交先占号后退款仍锁原号、重复退款和旧版本拒绝，A04 −40+10→−30 再加 50 制单 20、双会话仅抵一次，A09 消费受理两锁序与签名乱序、A10 改户撤批、自审拒绝、独立审批和双提交一胜，A11 处理中、差异、查到成功或明确未扣款通过。仅本地合成，未签 D01–07、未接真实资金或远程业务环境，Staging 另验。

### 2026-12-31 #25 集成复验
- 干净 0009f0d 与 origin 一致，gh #1/#25 无评论，#17/#21 open 且已合入。基线 ./init.sh、payment-window 通过。a8e5cac 已含起点，--no-ff 合入，按上节临时依赖复跑 init、全量及本地历史基线各 23 SQL、签名 HTTP 和历史写入回放通过。
- PGlite 演练界面中 390 英 1360 拒权、纠错、佣金 38 和处理中刷新通过。临时 PG 18.4 双连接 A02 先提交后退款保留原号、拒重复和旧版，A04 −40+10→−30 再加 50 制单 20、单次抵扣及原回单不变，A09 双锁序及乱序重放，A10 自审拒绝、独立审批、改户撤批和单次提交，A11 处理中、差异、成功和明确未扣款通过。注册后 2591999 秒计 4000 分，2592000 秒为零，A19–21 逆序 30 积分和 7600 分通过。
- 仅本地合成，未操作远程业务环境、真实资金或签认。沿用上节全局规则和退款样例限制，Staging 待验，#24 单独集成。

### 2026-12-31 #24 达人脱敏账单与财务审计
- gh 已读 #1、#24，原生依赖 #21、#22 仍 open，四票均无评论，两个依赖的代码已在 integration/whatsfate-v3.2 0009f0d。起点干净，./init.sh 与 node scripts/test-payment-window.mjs 基线通过。临时 npm prefix 安装 @electric-sql/pglite@0.6.4、@electric-sql/pglite-pgvector、esbuild、playwright-core、pg、@embedded-postgres/darwin-x64，NODE_PATH 指向 prefix/node_modules，ZIWEI_PILOT_TEST_DIR 指向 prefix。
- 逐步红绿见 partner_statement 未识别 400、audit_statement 越权未正确拒绝、中文按钮缺失、审计收款版本缺失。独立迁移 20261231020000 后再部署 affiliate-commands 与前端，未改写共享函数。每次下载按当前会话鉴权，复用现有管理员审计权限，未新增角色。模拟 JSON 按 UTC 和币种以最小单位整数字符串导出，达人仅本人分录与批次白名单，无 UUID、凭证、客户信息或链接。管理端保留审批快照中的收款版本，缺失的历史信息不补造。回单仍走私有接口，文件仅列摘要及核验关联。
- HTTP 强传其他达人编号无效，非达人及达人越权审计 403，authenticated 直接 RPC 42501，service_role 合法审计成功。只读事务中四单合计 15200 分，已付后冲回一单 3800 分，USD 净分录 11400 减模拟已付 15200 得期末 -3800，审计逐币重算一致。临时 PostgreSQL 18.4 包内 hydrate-symlinks 后 REFUND_PG_BIN 指向 native/bin，Unix socket-only payment-window 通过 A09 双锁序、A16 停付查款和并发仅一个流水、A19–21 注册起 720 小时按渠道成功时刻含起不含止、A24 旧单两次改规后按 20% 退款。
- node scripts/test-affiliate-pilot-local.mjs --all-sql 至本迁移，23 SQL 及签名 HTTP 通过。operations/admin-access/referral 31/6/21 与 batch-csv 通过，包含身份切换后丢弃账单及回单响应。仅本地合成，未签 D01–D07、未操作生产或真实资金。全量 JSON 一次读取，仅验证演练规模，渠道真实性仍需人工核实。
- 收尾 git merge --ff-only integration/whatsfate-v3.2 已是最新 0009f0d，./init.sh 与 ORDER_UI=1 POLICY_UI=1 node scripts/test-payment-window.mjs 通过。达人中英 320/390/820/1360 下载、断网重试、刷新、长链接手动复制、FAQ、切账号，管理端中 390 英 1360 原号处理→凭证差异→成功、重复流水拒绝、重载后审计 TEST-017 与回单摘要相等、登出删除回单及审计入口通过。回单合成存储损坏 500、他人和撤权 403。

### 2026-12-31 #24 同步 #25 集成
- 94e901f 起点 ./init.sh 和 payment-window 通过，合并本地 integration/whatsfate-v3.2 1240d86。仅进度及清单冲突，核对双方记录保留，payment-window 自动合并保留演练及账单测试。沿用 #24 临时依赖，合并后 ./init.sh、operations/admin-access/referral 31/6/21、batch-csv 通过。
- node scripts/test-affiliate-pilot-local.mjs --all-sql 及追加 --production-baseline 两轮均按序执行 20261231020000 账单、20261231030000 演练，各 23 SQL 和签名 HTTP 通过，本地历史写入回放通过。REFUND_PG_BIN 临时 PG 18.4 payment-window 通过 A02/A04/A10 单次提交与抵扣、A09 双锁序、A16 单流水及期末 11400−15200=−3800 分，A19–21 注册起 720 小时按渠道成功时刻和 A24 旧规回归通过。
- ORDER_UI=1 POLICY_UI=1 REHEARSAL_UI=1 node scripts/test-payment-window.mjs 一次通过中英演练、达人 320/390/820/1360、管理中 390 英 1360，含差异处置、审计下载、刷新和登出清除入口。仅本地合成，未签认、未接真实资金或生产，沿用双方演练规模和数据限制。

### 2026-12-31 #24 集成复验
- 干净 1240d86 与 origin 一致，gh #1/#24 无评论，依赖 #21/#22 open 且已合入。基线 ./init.sh 和 payment-window 通过。5e67dbc 已包含该 tip，--no-ff 合入后沿用上节临时依赖，init、operations/admin-access/referral 31/6/21 和 batch-csv 通过。
- --all-sql 及追加 --production-baseline 本地历史两轮均先 20261231020000 账单后 20261231030000 演练，各 23 SQL、签名 HTTP 通过，历史写入回放通过。临时 PG 18.4 双连接 A02/A04/A10 单次提交和抵扣、A09 两锁序、A16 单流水通过。强传他人编号仍仅本人脱敏账单，非达人下载与达人审计 403，authenticated RPC 42501，service_role 管理审计重算 USD 11400−15200=−3800 分。A19–21 注册起 720 小时按渠道成功含起不含止，逆序 30 积分与 7600 分，A24 两次改规后旧单按 20% 退款通过。
- ORDER_UI、POLICY_UI、REHEARSAL_UI 同开通过中英演练、达人 320/390/820/1360、运营中 390 英 1360，覆盖断网恢复、刷新、差异、重复流水、审计和登出，私有回单撤权与损坏拒绝通过。仅本地合成，未操作远程业务环境、资金或签认。全量 JSON 仅验演练规模，渠道真实性和 Staging 待验。

### 2026-12-31 #26 测试员差异导出与本地验收
- 新工作树与本地 integration/whatsfate-v3.2 同为 4efec13。gh 读 #1、#26（无评论），原生依赖 #23/#24/#25 open、无评论，代码已含。基线 ./init.sh、PGlite payment-window 通过。TDD 经协调确认接口，逐次红绿覆盖 38→37、漏项/跳过、整轮重跑及多出付款。补 A04 恰好抵清拒绝制单及测量输出。
- 第一轮本地 PG、UI、辅助契约通过，pilot-local 因漏设临时 ZIWEI_PILOT_TEST_DIR 中止，未算通过；设置后两基线各 23 SQL 及签名 HTTP 通过。同步集成仍为 4efec13。19c6687 完整复跑 init、checkout-consent/credit-trace/checkout-ui、referral 21、operations 31、admin 6、batch CSV、PG 18.4、四 UI 开关、双基线 SQL 各 23 及回环签名、报告器 4/4 通过。A04 实测 4000→3000→2000 分，零额无批次；A19–21 按渠道成功时间注册起含首不含尾 720 小时。空模板退出 1，24 项 untested。
- docs/affiliate-acceptance.md 含重跑与 #27 空模板，affiliate-acceptance-local.json 逐项实测本地 24 passed，输出节选见同名 txt。A04 直接取回执测量，其余由测试员按断言登记。CLI 不鉴定证据真实性。组件使用模拟身份，本轮不证明托管权限、真实渠道或资金；#27 需最终 SHA 独立托管复验，D01–07 未签，未部署。

### 2026-12-31 #26 集成复验
- gh #1/#26 无评论，原生依赖 #23/#24/#25 open，代码均在干净的 4efec13，origin 同步。基线 init 与 payment-window 通过，确认 f7b56bc 包含该 tip 后 --no-ff 合入。按 docs/affiliate-acceptance.md 临时依赖复跑 init、PGlite、PG 18.4、checkout 三项、referral/operations/admin 21/31/6、CSV、报告器 4/4。两套本地基线各 23 SQL 和签名回环、历史写入回放通过。
- 独立对照 #1 与 19c6687 报告。A01–04 finance 撤批重审、陈旧拒绝、maturity 分期、PG 并发保留原号及一次抵扣，A04 输出 4000/3000/2000 分及零额无批次。A05–09 注册候选、支付中断重试、净额 95 佣金 38、336h 受理与双锁序、争议不重冲。A10–11 双人改户失效、单指令及原号查款分支。A12–13 达人中英四宽度暂停、负值、空表、复制与脱敏下载。A14–16 换约和跨批、1999/2000 分及冻结 720h 整点、竞争单流水与审计 11400−15200=−3800。
- A17 同码绑定后回填两注册时刻，A18 SQL 重绑拒绝保留 LINK77 与注册时刻，referral 模拟回跳。A19–21 渠道成功注册起 0/2591999/2592000/2592001 秒计佣 1/1/0/0，逆序 30 积分及 7600 分。A22 退款保留到期时刻、规则与回单，A23 8/2/3/275/110 → 8/2/2/180/72，A24 旧单两次改规后按 20% 退款及复购。四 UI 开关同开通过，客服中英 390、达人中英 320/390/820/1360、运营与演练中 390 英 1360，含重载、错误和权限。
- 示例重算 24 passed，A07 改 38→37 返回 1 且仅该行 failed，清空 cases 与文档空模板均返回 1、24 untested。比较器不校验各场景应有字段或证据真伪，除 A04 外为人工摘录。A18 所引断言未直接换浏览器标识或跨设备登录，A17 为合成时钟，组件模拟身份。仅本地，#27 需最终 SHA 托管复验并补换设备，未签认、未接真实渠道或资金。

### 2026-12-31 #27 本地准备，托管 24 项均待验

- 起点和收尾 integration/whatsfate-v3.2 均为 6b9ecee。gh 读 #1、#27 及原生依赖 #12/#26（open，均无评论）。先 ./init.sh 与 payment-window 通过。按已确认浏览器、签名 HTTP、隔离 PG、报告 CLI 逐项红绿。临时 npm prefix 首选 arm64 与 x64 主机不符，改为 darwin-x64 PG 18.4 并在临时目录执行 hydrate-symlinks。演练初跑缺政策依赖，换设备初跑缺本地 bind 命令传输，补充后通过。
- 按 docs/affiliate-acceptance.md 完整复跑，checkout 三项、referral/operations/admin 21/31/6、CSV、旧报告 4/4。四 UI 开关通过中英演练、客服 390、达人 320/390/820/1360、运营财务中 390 英 1360、权限与断网重试、登出、回单损坏拒绝。A17 同一旧码两次注册，UTC 2025-01-01→01-31、02-02→03-04，02-03 支付分别 0/1。A18 两独立 Chrome 上下文与模拟登录令牌刷新重绑两次 already_bound，仍 TEST、02-02。A19–21 注册起 720 小时按渠道成功含首不含尾，逆序 30 积分、7600 分。A23 8/2/3/275/110→8/2/2/180/72，A24 旧单两次改规仍按 20%。
- 两套 --all-sql 各 23 SQL，旧 Web 在新命令前后均写入重放，签名 v2 伪签 401、缺时刻与先退 400、成功与退款重复、异参 409，零发分。payoutsEnabled=false、simulationOnly=true，非模拟批次拒绝且零批次。默认无策略仍可做模拟。仅合成，不能据此证明托管或生产设置。
- 3f5b9d5 同步集成已最新，复跑 init、smoke、test-affiliate-hosted 3/3（旧本地报告、篡改设备证据、缺注册证据、无保护等拒绝）、test-affiliate-access（五身份、写日志失败回滚、并发变化中止、原禁用与原工作区和缺行还原、拒绝未限制库）。test-affiliate-upgrade 共享 32544/32545、专用 32570/32574 阻塞退款只成功一次，旧 create/pay 逐字段重放、异参冲突、service_role SQL 与迁移前克隆旧读通过。REFUND_PG_BIN payment-window 32600/32601 A02 双序、A04 与 A10 交换胜方和重放，32600/32602 A09 两锁序，A16 单流水及审计 11400−15200=−3800 通过。
- docs/affiliate-release-checklist.md 记录操作、放行与回退。仅本地离线验证，未接远程业务、未签认、未部署。最终受保护 Preview 项目与团队、配置和代码、五主体、模拟订单、直连 TLS、私桶与全库隔离均待核。受限库不支持公开注册及真实履约，缺安全入口保留未测，禁止关闭限制。授予 admin 不证明岗位隔离。托管登录、签名 HTTP、ACL 恢复及原始证据须另派复核，摘要不能证明真实性。D01–07、两人发布签认及额外授权未齐。

### 2027-01-01 #27 集成准备复验
- gh #1/#27 和依赖 #12/#26 均 open 无评论，依赖实现 2d6ae78、6b9ecee 在集成历史。干净基线与 origin 同为 6b9ecee，init、payment-window 通过，确认 bfcf451 已含该 tip 后 --no-ff 合入准备工作。
- 按 docs/affiliate-acceptance.md 与 affiliate-release-checklist.md 用临时依赖复验 init、PGlite、checkout 三项、referral/operations/admin 21/31/6、CSV、报告 4/4 和托管报告守卫 3/3。权限日志写入失败回滚、原禁用/缺行/既有记录恢复、并发变更与非受限库拒绝通过。
- PG 18.4 共享 33170/33171、专用 33207/33211 退款阻塞仅一次，旧 create/pay 回放、异参冲突、迁移前克隆回退读通过。两套各 23 SQL、旧 Web 前后写入及回退、回环签名 HTTP 冲突重放退款零发分通过。默认 payoutsEnabled=false、simulationOnly=true，拒绝非模拟批次。
- 33012/33014 交换锁序验证 A02/A04/A10，33012/33015 A09 双序，A16 单流水余额 −3800 分。按渠道成功时刻，注册起 720h 含首不含尾，逆序 30 积分和 7600 分。A17 同码不同注册窗口，A18 两浏览器上下文重绑两次拒绝。
- 四开关首次日志到 maturity 通过，续跑并行时达人切回账号等订单超时一次，后续通过，仍有时序风险。单跑两次演练金额匹配两处，限定 test-rehearsal-ui.cjs:53 精确核对 USD 100.00 / USD 95.00 / USD 38.00 整行。未改超时或业务。四开关同开完整复跑退出 0，演练及客服中英、达人 320/390/820/1360、运营财务中 390 英 1360 含权限、错误、刷新恢复通过。
- #27 仍 blocked。仅本地合成与模拟身份，待受保护最终 SHA 托管 A01–24、真实权限恢复和隔离核验。D01–07、两人签认及额外授权缺，未部署。

### 2027-01-01 PR #28 双轴修复与本地复验

干净基线 4815e46，gh 读取 #1–27，先 init 与 payment-window 通过。业务提交 3557820 含最新 integration/whatsfate-v3.2 4815e46，远程同 SHA。临时依赖，未使用外部业务配置。按 docs/affiliate-acceptance.md 及放行清单从 01:40:25 UTC 复跑，详见 docs/affiliate-acceptance-local.json 末轮及同名 txt。八项证据如下。

1. 规范 1。RefundOrders、CreditUsage 走 api/payment，SupportRefund 走 api/admin。迁移中浏览器曾发现 queryTable 残留，修正后 checkout 390/1360 与客服 390 中英通过，覆盖消费批次、退款失败重试、受理与重载。
2. 规范 2。报告所列视图和注册确认提取 359 个类型化双语键，affiliateText 调 t 并替换动态参数。tsc、referral 21、operations 31、admin 6、CSV 通过。四开关同开，含演练中英、达人 320/390/820/1360、运营财务中 390 英 1360，拒权、切号、刷新、断网恢复与凭证损坏拒绝。
3. 规范 3。_shared/checkoutTerms.ts 唯一定义日期和格式，Edge 独立按套餐取价。checkout-consent 旧版和错套餐 409，checkout-ui 核对 standard/USD/9.99/30，credit-trace 通过。
4. 规范 4。affiliate-commands 两处共用 commandErrors。Settlement HTTP 权限、非法参数、幂等重放和冲突通过。
5. 规范 5。compile-ui-css.cjs 共享 Tailwind 编译，客服及演练保留独立断言，演练三项金额精确匹配通过。
6. 规格 1。先复现 1999 误入批及历史注册绕过门槛。仅新增 20261231040000/050000，共享 check_affiliate_batch。test-affiliate-policy 用同一复核策略在隔离事务改为全局对照，1999 顺延、2000 制单，超 5000 拒绝，周期内拒绝、30 天整放行，批准后调门槛拒绝送款。停付拒绝 pay/pay_unknown，处理中和不符均保留原号，原号成功，财务仍可核对。演练按当前全局策略检查制单和送款，按合成时间计算周期，未改历史回放或无策略模拟。
7. 规格 2。修前 ok=true + pending 返回 0。修后即使保留有效证据，24 行 ok=true 仍全部 untested、退出 1。按仓库末轮固定必要字段，包含 A11 两种锁定、A15 719:59:59 与 720:00:00、A17 两个截止点及 A18 双上下文。旧轮按新要求 7 通过 17 缺测，新轮 24 通过，重导逐字节相等。
8. 规格 3。A07 实际 37、预期 38 且缺 mixed，修前 untested 丢差异，修后 failed、missing=[mixed]、differences 含 38/37，退出 1。报告 CLI 7/7、托管守卫 3/3、权限恢复及并发变更中止通过。

两套各 23 SQL，回环签名 v2 伪签 401、缺时刻和先退 400、重放及异参 409、零发分，旧 Web 前后写及回退、默认停付与仅模拟通过。PG 18.4 39162/39163 验证 A02/04/10 双序及单次抵扣，39162/39164 A09 双锁序，A16 单流水 11400−15200=−3800。共享 39418/39419、专用 39454/39461 阻塞退款一次、旧 create/pay 回放、异参冲突、克隆回退读通过。A17 同码不同注册期，A18 两次拒改。注册起 720h 按渠道成功 0/2591999/2592000/2592001 秒计佣 1/1/0/0，全部履约，逆序三单 30 积分 7600 分。A23 8/2/3/275/110→8/2/2/180/72，旧单两次改规后仍按 20%。

#27 保持 blocked。本地断言由测试员录入，报告无法证明附件真实性。受保护 Preview 最终 SHA、托管权限与隔离、真实托管登录和安全注册履约入口仍待验。D01–07、双签及额外授权未齐，未部署、未推送、未签认，未接生产或资金。

### 2027-01-01 独立集成复验 4815e46 + 5cb6f8c

干净集成与 origin 均 4815e46，init、payment-window 通过后 --no-ff 合并。临时本地依赖按 docs/affiliate-acceptance.md 和放行清单复跑。对照 gh issue view 1 的验收表、末轮逐行参数及下列断言，未发现预期与本地算例冲突。金额看各行单位，A04 是冲回和结转的绝对分值。未复制实际值生成新轮。

- 规范五项。CreditUsage、RefundOrders 走 api/payment，SupportRefund 走 api/admin。类型化 affiliateText 双语、共享 checkoutTerms、两处 commandErrors 和客服/演练共用 compile-ui-css 经源码与 init、checkout 三项、referral/operations/admin 21/31/6、CSV、Settlement HTTP 与浏览器验证。规格三项见 A15 策略和下述两项报告检查。
- A01–04 finance、maturity SQL 与 test-rehearsal。36 撤批退半，20 顺延、10 重审 18；旧额 VERSION_CHANGED，退款一次，分期 36/18；已付冲回 40 抵 10 再加 50 得 20，零额无批，回执不变。PG 18.4 40606/40630 交换 A02/04/10 胜方，保留原号、抵扣一次。
- A05–09 signup_source、identity、referral、test-payment-window 与 signed。LINK77 回退，自购暂停老客拒绝，候选未公开；500 后重放一次发分计佣，异参 409，成功时刻不变。fee_review 与 command_verify_net 核对 (100−5)×40%=38，未知费待核、混币拒绝。336h 前一秒受理、整点关闭，跨期冻结仅释放一次；40606/40631 消费与受理双锁序，先退拒绝、争议不重冲。
- A10–13 rehearsal、policy UI 和 registration-orders UI。自审 42501、改户旧批失效、独立审批单指令。处理中和不符锁定，原号成功、未扣关闭。达人中英 320/390/820/1360 首购和三复购、暂停无复制、−USD 38、空表、手动复制、UTC、FAQ 无到账承诺及切号清除。
- A14–16 checkout-consent、credit-trace、affiliate-policy 和 audit。换约 409，跨批消费 10 余 4，历史待核。同策略结算与演练 1999 顺延、2000 入批，超限与周期内拒绝，冻结 719:59:59 拦截、720:00:00 放行，停付阻止发送仍可查原号。竞争单流水，11400−15200=−3800，拒重、拒不符、拒越权下载。
- A17–21 payment-window、devices 和 referral。旧 TEST 绑定后回填合成注册时钟，1/1、2/2 的截止为 1/31、3/4，2/3 计 0/1。两 Chrome 上下文模拟换登录两次 already_bound，仍 TEST、2/2，另测 SQL LINK77。两注册一买家四单，期外履约。注册起渠道成功 0/2591999/2592000/2592001 秒计 1/1/0/0，四笔均履约。逆序三单 30 积分 7600 分，晚通知按原时刻，缺时刻待核。
- A22–24 payment-window 与 policy。末秒订单跨期退款，未付冲回、已付 −3800，原回单、成熟与窗口不变。8/2/3/275/110 减一复购 95/38 得 8/2/2/180/72。匿名与跨角色拒绝，新规复购 40%，两次换规旧单仍 20%。
- 两基线各 23 SQL，签名 v2 401、缺时刻与先退 400、成功退款重放、冲突 409、零发分，旧 Web 前后写及回退，默认停付仅模拟。upgrade 共享 40666/40667、专用 40705/40709 阻塞退款一次、旧 create/pay 回放、冲突与克隆回退读通过。hosted 3/3，access 原权限恢复、并发变化及非受限库拒绝。
- acceptance 7/7，重导逐字节一致，旧轮 7 通过 17 缺测，末轮 24 通过。逐个同时删除预期和实际的 122 个键均 untested。A07 缺 mixed 且 38→37 保留差异并 failed。反例：两边同改 37 仍退出 0。CLI 只核字段与一致性，无法鉴真或独立推导预期。附件多为人工摘录，A17 用伙伴创建时间与模拟注册，A18 模拟令牌，均不能证明真实链接签发和托管登录。#27 blocked，最终受保护 SHA、隔离与五主体、受限注册履约、托管全轮和权限还原待验。未部署、未签认、未接生产资金。
- 四开关同开退出 0，演练中英、客服中英 390、达人中英四宽、运营财务中 390 英 1360，含刷新、切号、损坏凭证和权限。

### 2027-01-01 PR #28 翻译入口复审

- 5cb6f8c 干净起步，init 和 payment-window 通过。读复核报告及 CLAUDE.md:89，快进至已提交集成 c73a895 后复验。移除 affiliateText 布尔语种分支，所有 359 个 affiliate 词条通过 useLanguage 的 t 读取，非组件状态、金额、邮件注册和 OAuth 确认由调用方传 t。formatTranslation 只对译文做插值。两份词表键、非空值与占位符核对通过。
- 红绿证据：checkout-ui 首轮找不到 hook 注入的 Test catalog，referral 中文手填确认误显示英文，客服移除外传 zh 后找不到订单号。修正后 checkout-ui 中 390 英 1360 同页往返切换，检查替换标题、消费记录、冻结 10 积分及重载。另用临时本地 Chrome 390、实际 LanguageProvider、模拟用户及订单，验证 zh→en→zh 的 URL、消费记录和已展开待退订单数量。referral 21、operations 31、admin 6、CSV、checkout-consent、credit-trace 通过。
- 同步后 init、PGlite payment-window 及 SUPPORT_UI=1 ORDER_UI=1 POLICY_UI=1 REHEARSAL_UI=1 同开退出 0。演练中英、客服 390 中英、达人 320/390/820/1360、运营财务中 390 英 1360，含双设备重绑拒绝、切号、拒权、重试、回单与刷新。仅本地合成，未部署、未推送、未接生产与资金，#27 仍 blocked，托管与签认缺口不变。

### 2027-01-01 独立集成复验 c73a895 + 207619a

- 暂存工作区原有 CLI 版本缓存到临时目录，干净基线与 origin 一致。init、PGlite payment-window 通过后 --no-ff 合入 review tip，合并后 init 再通过。
- 两语言 359 键集合、非空值、占位符和 t 逐键一致。临时 Chrome 390、真实 LanguageProvider、模拟未登录，zh→en→zh 每轮 359 项、URL 和 localStorage 均匹配。checkout-consent、credit-trace、checkout-ui 中 390 英 1360 往返切换、referral 21、operations 31、admin 6 和 CSV 通过。
- SUPPORT_UI、ORDER_UI、POLICY_UI、REHEARSAL_UI 同开 payment-window 退出 0。演练中英、客服 390 中英、达人双语四宽、运营财务中 390 英 1360 通过。注册起 720h 左闭右开，截止通知先到或后到均履约 30 积分、计佣 7600 分。仅隔离本地合成数据，#27 托管仍 blocked，未部署、未签认、未接生产资金。

### 2027-01-01 PR #28 A24 回单错误原地切换

- 本地快进 e9926d0，离线 init 与 payment-window 通过。scripts/test-receipt-language.cjs 首轮复现网络错误切回中文仍显示英文，修正回单组件后再复现拒权提示旧译文。回单、明细改存翻译键和刷新失败或 CSV 成功标记，由当前 t 渲染。意外异常使用通用重试译文。
- 本地 Chrome 使用真实组件与词表，模拟身份、语言上下文及响应。中英各起一次，请求中及完成后原地往返，网络错误、拒权、上传成功但刷新失败均通过。换号中迟到拒权不覆盖新账号，撤权后回单、下载与 CSV 隐藏，再换号只留查看入口。operations 31、admin 6、CSV、tsc、四开关同开 payment-window 通过，含演练、客服 390、达人四宽及运营财务中 390 英 1360。
- 只读预检脱敏摘要及最小条件见 session-handoff.md。#27 blocked，托管 A01–24 全未测。本次无远程操作，未推送、部署、签认或接触真实资金。

### 2027-01-01 独立合并 650cb29 与 A24 复验

- bullhead 与远端集成起点 e9926d0 一致，保留外部 CLI 缓存。init、payment-window smoke 通过后 --no-ff 合入 285aec1，合并后 init 通过。
- A24 网络及拒权提示请求中与结束后双向切换、撤权与换号通过。operations 31、admin 6、CSV、四 UI 同开通过。720h 左闭右开，截止通知先到或后到均 30 积分、7600 分。报告测试 7/7，已有样例重导逐字节一致。
- PG 并发冻结、消费、付款及追加订单通过。共享与专用升级阻塞退款分别 49177/49180、49231/49244，旧 create/pay 重放、冲突、仅退一次与回退通过。两基线各 23 SQL，回环签名 HTTP、旧 Web 写入与回退通过。仅隔离本地合成，#27 blocked，托管 A01–24 仍未测，未部署、未签认、未接生产资金。

### 2027-01-01 #27 独立 Preview 与受限本地准备

- afd7706 离线 init 首次缺缓存，复制同基线 node_modules 后通过。NODE_PATH=/tmp/merge27.ajyOSK/node_modules，payment-window 回环 HTTP 和 SQL 通过。--restricted-only 在公开分享拒绝时先复现空 token，再以事务临时函数限定模拟达人，五身份两次绑定、打断回滚、重放、一笔佣金和零积分通过。未改云端或迁移。
- 新 ref zctxvxmrscfmghtwbcpv。旧目标及冲突部署证明先红后绿。hosted + acceptance 13 项通过，包括本地 Chrome 五账号登录页，四端仍需实际成员手验。构建与入口见 docs/affiliate-release-checklist.md。保留独立分支与集成工作区已有 CLI 缓存变更。
- #27 blocked。A01–24 托管全未测，CLI 来源、成员保护、自然注册、非消费履约账本、双基线托管回退和 D01–07 签认未证。未推送、部署或接触业务环境。

### 2027-01-02 #27 审查修复与隔离复验

- wf27-fix 基于 8019a65，合入 integration/whatsfate-v3.2 提示已包含。离线 init 缺缓存，复用同提交依赖后通过。NODE_PATH=/tmp/merge27.ajyOSK/node_modules，PG_BIN 指向其 embedded-postgres native/bin。
- 先复现五主体查询 42703、核验人未受任仍授权、达人 me 循环和会话 Cookie，再修复。test-affiliate-access 临时 PG 验证五人、十会话、独立 C、拒绝漂移及恢复。test-affiliate-hosted 与 test-affiliate-acceptance 共 18 项通过，含 Chrome 双语、达人稳定请求、退出切号、320 消费模拟与刷新、部署及七入口守卫。
- test-payment-window 通过。A17 合成链接签发 2024-11-15，同链接独立归因 2025-01-01 和 02-02，截止 01-31 和 03-04。--restricted-only 临时密钥 ES256 回环两代签名、重放、冲突、零积分和中断回滚通过。test-affiliate-pilot-local --all-sql 两种隔离历史基线各 23 SQL、旧写入与回退通过。
- 托管 A01–24 仍未测。静态文件 API 返回格式、成员回跳、独立双会话签发、Edge 依赖及出站、自然注册、真实履约待核、托管回退与 D01–07 未证。模拟消费仅标签页。未访问云业务环境、部署、推送或接入资金。下一轮先运行 ./init.sh，见 docs/affiliate-release-checklist.md。

### 2027-01-02 #27 复审后续

- 3f5bcab 上复核两份追加审查，已包含集成 tip 8019a65。重跑离线 init、payment-window、--restricted-only、test-affiliate-access、node --test scripts/test-affiliate-{hosted,acceptance}.mjs 通过，后两套共 19 项。仅本地临时 PG、PGlite、回环和 Chrome 拦截夹具。
- 先红后绿覆盖第十一条会话、错绑恢复、六上下文四端四宽刷新、订单待确认与完成、缺失归因和回单失败。禁止刷新令牌，加载及请求复核固定身份。回单返回错误脱敏 503，仅重复对象 409 经原字节及哈希复核才继续。统一 Edge 目标、公开套餐字段和构建前后 HEAD 检查。
- 受限入口要求已合法消费的注册意图，同一订单以零积分签名履约、退款事件及佣金记录核对。托管禁用标签页模拟。当前权限无法自然注册或为旧用户补造意图，无合规前置证据必须停止。六次成员 SSO、十一会话签发、托管四端完整业务操作、实际退款与 A01–24 均未验，仍 blocked。未访问远程或改云权限。接续从 ./init.sh 和 docs/affiliate-release-checklist.md 开始。

### 2027-01-02 #27 独立集成复验

- bullhead 合并前 ./init.sh 和 test-affiliate-acceptance 7/7。确认 1fbf1dd 含 8019a65，--no-ff 合并为 6c2d4a8，合并后 ./init.sh 通过。保留原 CLI 缓存差异，独立本地干净副本首次缺 React，链接本树 nextjs/node_modules 后按放行清单 --build 两次，四文件逐字节相同，清单 fa18b1f24761b78c1949ca5a1be68dffcb9db07294a83b3c72deab16bc68e991。
- 按 docs/affiliate-release-checklist.md 和 docs/affiliate-acceptance.md 使用临时依赖。node --test scripts/test-affiliate-{hosted,acceptance}.mjs 19/19，含拦截四端六会话及报告守卫。access 权限恢复、payment-window --restricted-only ES256 双入口重放与冲突、REFUND_PG_BIN 竞态通过。pilot-local --all-sql 默认及 --production-baseline 各 23 SQL、旧 Web 写入与回退通过。upgrade 共享和专用历史库均观测到并发退款阻塞、仅退款一次及旧回单回退。
- 四 UI 全开首次策略回单失败，旧 keyUpload 替身返回 undefined，无法读取 upload.error。仅修测试替身，成功返回 error:null，重复对象模拟 409，未改断言或业务。SUPPORT_UI=1 ORDER_UI=1 POLICY_UI=1 REHEARSAL_UI=1 node scripts/test-payment-window.mjs 完整重跑通过，含中英复核、刷新和审计。清单其余八个独立脚本通过。仅本地合成，双构建对应合并提交。托管 A01–24、自然注册与真实履约、授权签认仍缺，blocked。下一轮先 ./init.sh。

### 2027-01-02 #27 Preview 核验修复与 Standards 复验

- 从本地 integration/whatsfate-v3.2 6c32ce5 开始，读取 #1/#27 本地副本、接续手册与 Standards 复审。离线 init 初跑缺 npm 缓存，复用同基线已安装依赖后 init、TypeScript 及 payment-window smoke 通过。
- test-affiliate-preview 使用原生 Fetch Response 和浏览器接口夹具，先复现 401 与官方 302 均报 status is not a function。f8e5bea 修正数值属性读取，401 和官方 SSO 302 通过，拒绝公开 200、伪官方域名、错误回跳、无成员响应、错误成员 SHA 及文件字节差异。保留精确部署、构建前后 HEAD、成员、文件、CSP 与 Edge 版本验证。
- 8528ead 用具名成员与浏览器映射核对十一条会话，隔离 PostgreSQL 拒绝第二设备绑定到错误主体。两版回单共用不可覆盖上传及 409 分类，v2 保留 ready 跳过上传，两版仍分别核对存储字节并返回各自响应。离线 Edge 打包与夹具拒绝不确定上传，允许同字节 409 重放。
- 合入本地 integration tip 时已包含 6c32ce5。复跑离线 init、payment-window、隔离 PG access、preview/hosted/acceptance 26/26。仅合成数据与拦截夹具。平台成员真实登录、回跳 Cookie、托管文件 API 原字节和 A01–24 仍待验，#27 保持 blocked。未访问云、日志或凭据，未改共享配置、部署或推送。

### 2027-01-02 #27 SSO 独立集成复验

- bullhead 核对集成 6c32ce5 和 wf27-sso 10f6393，合并前离线 ./init.sh、报告守卫 7/7、payment-window smoke 通过。非快进合并 7f37859 的两父提交为上述提交。合并后离线 ./init.sh 通过，原 Supabase CLI 缓存逐字节保留。
- 原工作树的缓存改动触发 Preview 干净工作树守卫。在 7f37859 的干净副本重跑 preview/hosted/acceptance 26/26。合成原生 401 与官方 SSO 302 通过，公开 200、伪域名、错误回跳、无成员响应、错误 SHA 或文件字节均拒绝。静态双构建四文件逐字节相同，清单 ff06c157c3726d48087f1f9de886e6663d3b6cd2837b685e2cb0296326d54c83。七 Edge 入口隔离打包通过。
- 私有 PostgreSQL access 验证十一会话归属、漂移拒绝和权限恢复。payment-window 四 UI 全开与 PostgreSQL 双连接竞态通过，--restricted-only 的 ES256 双入口、重放、冲突和中断回滚通过。仅本地合成。平台成员实际 SSO、回跳 Cookie、托管文件字节和 A01–24 仍待验，#27 保持 blocked。
