# 分享与邀请奖励后端设计

状态：已部署并完成生产验证。本文件对应 migration `20260910153459_result_sharing_referral_rewards.sql`。

## API

所有分享响应包含 `Cache-Control: no-store`、`X-Robots-Tag: noindex, nofollow, noarchive`、`Referrer-Policy: no-referrer`。网页层也必须禁缓存与索引。

Edge Function `result-share`：

| 请求 | 身份 | 响应 |
| --- | --- | --- |
| GET `?token=<uuid>` | 匿名可读 | `{token,snapshot,invite_code}`，不存在或撤销统一 404 |
| POST `{action:'create',divination_id,show_question,locale}` | 已验证 JWT | `{token,snapshot,invite_code}` |
| POST `{action:'list',divination_id}` | 已验证 JWT | `{shares:[{token,show_question,created_at,revoked_at,snapshot,invite_code}]}`，最多最近 50 条 |
| POST `{action:'revoke',token}` | 已验证 JWT 且本人 | `{success:true}`，他人或不存在统一 404 |

`snapshot` 为 `{question:string|null,cards:string[],interpretation:string,created_at:string,locale:'zh'|'en'}`。公开响应不包含 owner、邮箱、姓名、原结果 ID。cards 保留数据库持久格式，由前端现有解析器解码。

create 只接受记录 ID 和公开设置，服务端从本人数据库记录生成快照。数据库行锁串行化同结果创建；相同设置复用唯一活动 token，更改任一设置原子撤销该结果所有旧链接后生成新 token。UUID v4 令牌不可顺序枚举；表本身不向客户端授权，匿名只可单 token 查询。撤销无法收回已经下载的图片或访客已取得的响应。

隐藏问题只去掉独立的 question 字段；解读正文可能提及原问题内容，不能宣称自动脱敏。分享预览应明确提醒用户检查正文。

## 成功结果判定

现行结果必须有本人 `credit_ledger` 中 `kind='consume', delta=-10, reference_type='divination', reference_id=结果ID` 的实际消费证据。未成功扣费的新结果拒绝分享（409），不得由客户端伪造内容或成功状态。

兼容账本启用前历史：仅记录 `created_at < ai_configs.credit_v2_started_at` 且解读非空时免于新账本要求。所有分支仍要求 owner 匹配。此分支信任既存历史记录；旧系统无法重建逐笔消费，不能证明其历史扣费，也不据此发放邀请奖励。migration 撤销客户端对结果的 INSERT/UPDATE/DELETE，防止上线后回填时间绕过账本。

## 注册归因与奖励

新注册试用沿用 `claim_signup_trial()`，邮箱确认后领取 10 分。新邀请关系初始 `pending/credits_awarded=0`，首次成功消费 10 分后变为 `completed/credits_awarded=10`，无奖励上限。历史 completed/revoked 不重发、不改写既有奖励。

邮件注册在 auth.users 首次创建触发 profiles INSERT 时，读取当时 `raw_user_meta_data.invite_code` 并固化关系。后续 metadata 修改不会重新绑定；metadata 不是 JWT 授权依据。OAuth/补偿调用仍使用 referral `completeReferral` action，服务端认证后才向 service-only RPC 传 uid。

绑定仅允许功能启用时间后注册、注册不超过 24 小时、从未产生占卜/消费的新用户。每 invitee 唯一关系；拒绝自邀、已有归因、循环邀请；归因边增加使用事务 advisory lock 串行化，避免并发互邀形成环。既有用户不能通过改 cookie/metadata 获取邀请奖励。

返回失败 reason：`missing_code`, `invalid_code`, `self_referral`, `already_invited`, `already_participated`, `not_new_user`。成功返回 `{success:true,status:'pending'}`。

发奖使用 private schema 中 credit_ledger AFTER INSERT trigger，要求真实非空结果属于消费者、实际 -10 占卜消费、邮箱已确认及 pending 关系。同事务更新关系、增加不可退款 referral_reward lot、余额与 grant ledger；唯一 invitee 与账本 idempotency key 防重复。失败事务整体回滚，不会先发积分。非占卜 admin 消费没有有效结果，不触发奖励。

referral `getReferralStats` 返回记录的 `id,credits_awarded,status,created_at,completed_at`，不返回受邀者身份或占卜内容；含 total_referrals、completed_referrals、pending_referrals、total_credits_earned。总计在数据库聚合全部记录，不受 REST 1000 行上限影响；明细返回最近 100 条。

不把同 IP 当成作弊，也未承诺识别所有批量虚假邮箱。确认邮箱、真实完成、一次归因、禁止循环只是基础防护；运营应观察奖励成本和异常增长。占卜退款系统当前未实现，本功能不新增自动奖励追缴；失败消费不发奖。

## 权限与部署

新 result_shares 启用 RLS，anon/authenticated 无表权限，只有 service_role 访问。privileged RPC 显式撤销 PUBLIC/anon/authenticated EXECUTE；private trigger 无客户端调用权限；函数固定空 search_path 并使用限定表名。原 referrals INSERT 全开策略删除，撤销客户端全部表权限以免邀请人直接读取 invitee UUID；客户端 profiles 邀请字段 UPDATE 撤销。generate_invite_code 锁定本人 profile，使用随机 UUID 生成稳定 code，避免并发首次生成返回失效 code。

不修改 divination-draw 用户工作区改动，复用现有保存结果后 consume_credits 的真实账本路径。

部署顺序（由主 agent 执行）：

1. `supabase db push --linked --workdir server --dry-run --skip-vault`，确保仅该 migration 待应用；若旧历史不一致，先核对，不使用 include-all 盲推。
2. `supabase db push --linked --workdir server --skip-vault`。
3. `supabase functions deploy result-share referral --workdir server --use-api --no-verify-jwt`。这两者自己验证写操作 JWT，result-share GET 刻意允许匿名。不要无参数部署所有函数。
4. 部署前端；验证生产匿名 GET、写入 401、注册归因、分享创建/隐私切换/撤销、图片导出与注册落地。
5. `supabase db advisors --linked --workdir server --type security --level warn`，比较既有基线。

若禁用新 UI，保留已发账本及归因数据；不要回滚到旧“注册立即发奖”的 complete_referral。

## 验证证据

2026-09-11：Deno check 对 result-share/referral 通过。远端 `BEGIN + migration + tests/result_sharing_referrals.test.sql` 执行后 ROLLBACK，返回 `sharing/referral assertions passed`。断言覆盖注册 pending、不提前奖励、旧用户、自邀/循环、重复归因、失败扣款无奖、首次完成奖励 10、二次消费与重复不重复发奖、快照不可变、隐私切换撤销、跨用户拒绝、客户端权限收窄；本机无本地 Postgres/Docker，采用真实远端回滚事务。

2026-09-11：migration 已应用，`result-share` 与 `referral` Edge Functions 已定向部署。生产匿名 token GET、未认证写入 401、未认证邀请统计 401 均通过；部署后 advisors 未出现 result_shares、complete_referral 或新 private trigger 告警。基线仍有旧函数 search_path、既有公开 SECURITY DEFINER、public vector、泄漏密码保护关闭等既有 warning，此轮未扩展修复无关事项。
