# 分享与邀请 QA 记录

日期：2026-09-11。独立 QA agent 与主 agent 完成代码、数据库、图片和真实浏览器验收；功能已上线。

## 已执行

- 阅读分享 PRD、批准 UI 交接、邀请迁移、referral/result-share Edge、AuthContext、auth-config、referral Cookie、useReferral、ShareModal 和图片生成代码。
- `git diff --check` 通过（截至本次审查）。
- 新增 `scripts/test-sharing-referral.cjs`，使用现有 TypeScript transpileModule 与 Node VM，直接加载真实纯逻辑，无新增依赖。
- 初次 `node scripts/test-sharing-referral.cjs`：前 6 项通过，第 7 项失败。失败来自实施中的候选归因策略调整：PRD“后来的有效邀请替换候选”与新代码“普通 URL 保留已有候选”不一致，已交主 agent 明确规则；未弱化测试。

## 审查发现与跟踪

| 项目 | 当前状态 | 证据/影响 |
| --- | --- | --- |
| 奖励状态前后端契约 | 已静态复查修复 | 初版前端 `rewarded`、数据库 `completed` 不匹配；当前 useReferral/AuthContext 已统一 `completed` |
| 绑定终止原因 | 已静态复查修复 | auth-config 已涵盖 `already_invited`、`already_participated`、`missing_code` 等真实返回值 |
| 历史结果分享资格 | 已修复复查 | 账本启用前本人非空历史结果兼容，当前新记录要求消费账本 |
| 候选归因替换规则 | 已明确并测试 | 未验证 URL 保留已有候选；服务端验证成功后可替换，19/19 逻辑测试通过 |
| 账号切换并发 | 已修复复查 | loadProfile 异步边界及最终写回、refreshProfile 和通知均检查 active UID |
| 图片超长问题 | 已修复验证 | 问题与正文进入统一分页行流；真实 Canvas 极长输入 9 页且每页不超过 8000px |
| 英文图片底部 | 已真实渲染 | Canvas 渲染与二维码解码通过，底部文案未与二维码重叠 |

## 静态审查结果（不等于运行验收）

- result-share 公开接口按单个随机 token 取活动快照，响应设 no-store、noindex；仅 owner 可列举或撤销自己的分享。
- 隐藏问题以快照 null 字段输出；ShareModal 已说明正文仍可能提及个人细节。公开页 metadata 使用通用品牌文案，页面与匿名响应均禁缓存和索引。
- 修改公开设置时数据库锁定结果并撤销旧活动分享；重新发布产生新 token，生产数据库事务断言已通过。
- 邀请奖励在 consume ledger 触发，校验实际结果、-10 消费、邮箱确认、pending 关系并加锁；账本幂等键防止重复发奖，生产数据库事务断言已通过。
- OAuth 候选归因依赖浏览器 Cookie 和新账号服务器时间窗口；不能宣称支持无标识跨设备追踪。

## 验收边界

真实邮箱注册与 OAuth 提供商回跳没有在生产环境创建新账号逐项重跑；注册候选归因由 19 项前端逻辑测试覆盖，首次占卜发奖由生产数据库事务断言覆盖。生产测试账号、分享记录和邀请关系在验收后清理。

## 复查更新

- 主 agent 明确归因策略：未验证 URL 不覆盖已有候选；验证成功的邀请入口可替换。测试已分别覆盖两条规则，`node scripts/test-sharing-referral.cjs` **19/19 通过**。
- 历史分享已加入 credit_v2_started_at 之前本人非空记录例外；新记录仍需消费账本。后端 agent 报告对应断言通过，独立 QA 未亲自执行数据库测试。
- AuthContext 已加 active UID 守卫、会话切换失效以及通知/refreshProfile 检查。仍反馈 loadProfile 最终需检查活跃 UID，并在绑定与领取积分前检查，防止跨账号异步回调。
- 主 agent 已补齐 loadProfile 每个异步边界和最终写回的 active UID 检查；退出登录同时使 profile 请求失效。
- 生产构建与 TypeScript 通过。使用真实 Canvas 实现渲染邀请图 1080×1440，图内二维码经 jsQR 解码回完整邀请 URL；超长问题与正文生成 9 页且每页不超过 8000px，精简图生成通过。该检查验证像素输出和二维码数据，不替代真实手机长按保存。
- 数据库 migration 已应用后，`supabase db query --linked --file supabase/tests/result_sharing_referrals.test.sql` 返回 `sharing/referral assertions passed`，测试自带 BEGIN/ROLLBACK，无测试数据落库。result-share/referral Deno check 通过。
- Edge 生产 smoke：无效匿名 token 为 404；匿名创建分享为 401；匿名读取邀请统计为 401。部署后 advisors 未出现 result_shares、complete_referral 或新 private trigger 告警；其余为已记录的既有告警或有意开放且自行校验 UID 的邀请 RPC。
- 真实 Chrome 完成公开结果页与通用邀请弹窗的桌面、390×844 手机验收。页面无横向溢出，结果卡图片完整加载，主要操作按钮高度 48px；手机菜单补充可访问名称、展开状态与控件关联。公开页标题增加平衡换行，避免中文末字孤行。
- 生产公开分享 fixture 验证匿名响应只含快照、token、邀请码，不含 owner 或原结果 ID；隐藏问题为 null，响应含 no-store/no-referrer/noindex。撤销后相同 token 返回 404，测试数据随后清理。

## 独立收尾复查

- 2026-09-11 再次执行 `node scripts/test-sharing-referral.cjs`，19/19 通过。
- 最终代码的三类图片、匿名完整快照与撤销、双方各 10 积分、邀请人在首次有效占卜消费后到账、无奖励上限与确认范围一致。
- PRD 已同步 OAuth 24 小时补偿绑定边界及极长图片分页行为。
- 公开页 metadata 使用通用品牌文案并禁索引，force-dynamic；focus 时重新拉取活动分享，失败或不可用状态不显示先前正文。
- PNG 尺寸、二维码数据、后端 API smoke 与桌面/手机视觉布局已由后续证据覆盖；真实手机扫码和长按保存、真实邮箱与 OAuth 首次占卜完整链路仍未逐项重跑。
