# 海外创作者分销与结算：调研和需求决策

日期：2026-10-23（北京时间）。本轮仅调研、访谈与准备最终设计开发 Prompt，不实施或部署系统。本文中的建议不是已批准业务规则；待用户回答后继续更新。

## 用户已确认

- 单层现金分销：网红只获得自己带来订单的佣金，不做发展下级分佣。
- 必须自建，代码与数据完全自有；商业 SaaS 仅作对照，不作为实施选择。
- 首期预计 10 多位活跃网红、每月 300 多笔分销订单，已经联系合作对象。
- 管理员可按网红选择仅首单、限期复购或终身复购分佣。
- 用户确认 Dodo 已明确审核接受当前 AI 占卜产品。
- Q7：只接受新客户推广归因，在注册时绑定有效网红；此后不因其他网红链接改绑，已有老客户不参与新归因。
- Q8：按实际净到账额计佣，还要扣支付等手续费；不可沿用此前建议的税前销售额口径。费用承担范围仍待最后确认。
- Q9：全局默认、网红覆盖、首单/复购分别设置比例，第一版不按套餐细分。
- Q10：月结、人工审核转账、付款回执登记，第一版无需自动出款 API。
- Q11：允许现有邀请积分奖励与网红现金佣金叠加，分别记账；保留既有奖励资格、触发条件和幂等规则。
- Q13：实际净额已核实、支付满 30 天、无未解决退款/争议后进入月结，未满足顺延。
- Q14：改比例或期限影响既有客户之后的新订单；历史订单不变。已有客户锁定原合作规则的建议未采纳。
- Q15：已付后退款冲回对应佣金、抵扣未来收入，不足保留待核清；额外退款/争议费用由公司承担，不自动扣网红银行账户。
- 初期计划 40% 分成，继续保留管理员自由配置；费用承担尚未决定，用户要求先了解提现与银行收款成本。
- Q17：正常合作终止后停止未来新订单计佣，历史应付与待抵扣照常结清。
- Q2：用户明确首发平台、国家/语言、付款主体与渠道尚不确定，要根据实际合作对象和方式决定。将其作为可配置和首次真实付款前置条件，不继续要求用户现在定死。
- 最新明确 Dodo 收款账户使用 USD，账户国家、银行和本地/SWIFT 路线未定；网红付款币种仍未确认。

## 仓库事实

- Next.js 16 / React 19，Supabase Auth、Postgres、Deno Edge Functions，Dodo 托管 Checkout。四档一次性积分包为 10/$3.99、30/$9.99、60/$18.99、120/$31.99；当前没有订阅产品。
- 已有积分邀请：7 天候选 Cookie、新用户首次认证时固化邀请、受邀人首次有效占卜后邀请人获得 10 积分。不能直接当作商业分销归因或现金账本。
- `payment-checkout` 创建内部 `payment_logs`、传递内部订单 metadata 和幂等键；`payment-webhook` 验签后调用 `complete_dodo_payment` 原子履约。这是最窄的订单归因快照和佣金事实接入点。
- Adaptive Currency 已存在：商品目录 USD 与实际支付金额/币种分别保存，不能直接按目录价格或将不同币种金额相加计算应付佣金。
- `refund.succeeded` 当前只记录人工对账日志；没有完整退款/拒付状态机、现金佣金冲正或付款能力。现有 `payment-002` 仍未完成。
- 原有分析只采规范化页面等活动，不能作为结算事实。网红身份须独立于 `admin`，不能获取消费者占卜问题、解读或邮箱等信息。

## GitHub 方案核查

结论：未核实到同时满足成熟、完整开源、直接兼容现有 Dodo 收款、海外自动付款即装即用的完整系统。不能以 stars、README 功能表或项目名称替代结算正确性验证。

| 项目 | 已核实情况 | 本项目判断 |
| --- | --- | --- |
| [Dub](https://github.com/dubinc/dub) | 完整商业产品；Open Core，根许可证为 AGPL 与商业目录混合。合作伙伴 API/后台涉及商业目录；官方自托管指南还需 Tinybird、Upstash、PlanetScale、Vercel 等依赖 | 成熟的产品和架构参考；不能把完整 Partners 当作免费自托管分销模块复制 |
| [OpenPartner](https://github.com/getcoherence/openpartner) | MIT；归因、佣金审批、退款冲抵、Stripe Connect、人工付款批次文件；2026 年创建、v1。无已核实的 Dodo 原生集成 | 最贴近需求的真正开源研究对象，但不是已验收的财务底座；原有归因/身份/部署也需适配 |
| [RefRef](https://github.com/amicalhq/refref) | AGPL-3.0，Next.js/Postgres，自定义奖励，官方明确 alpha；实际现金奖励引擎有默认 USD 和待发放状态 | 参考模型和交互，不作为成熟全球结算系统选用 |
| [Toppromoter](https://github.com/src200/toppromoter) | Next.js/Supabase 与现栈相近，但 README 为 beta、原生 Stripe；GitHub 元数据无许可证，最近推送为 2024-05-25 | 源码可见不等于获得复用授权，不选用 |
| [Reflio 官方组织](https://github.com/Reflio-com) | 调研时旧官方仓库 404，官方组织无公开仓库 | 不作为持续维护的开源选型 |

直接证据：

- [Dub 根许可证](https://github.com/dubinc/dub/blob/main/LICENSE.md)、[商业目录许可证](https://github.com/dubinc/dub/blob/main/apps/web/app/%28ee%29/LICENSE.md)、[自托管依赖](https://dub.co/docs/self-hosting)。
- [OpenPartner 非 Stripe 事件接入](https://github.com/getcoherence/openpartner/blob/main/docs/quickstart.md)：适配 Dodo 签名事件是可行方向推断，尚未在本项目验证。
- [OpenPartner 人工付款](https://github.com/getcoherence/openpartner/blob/main/docs/manual-payout-files.md)：导出文件由商家自行上传到付款渠道，导出或标记不移动资金。
- [OpenPartner 规则及舍入边界](https://github.com/getcoherence/openpartner/blob/main/docs/commission-slabs.md)：文档承认部分百分比计算使用浮点数并存在一分舍入差异，不能直接照搬为现金账本算法。
- [OpenPartner 退款追扣设计](https://github.com/getcoherence/openpartner/blob/main/docs/refund-clawback-netting.md)。
- [RefRef 实际奖励代码](https://github.com/amicalhq/refref/blob/main/apps/api/src/services/reward-engine.ts)。

## 商业服务对照：用于验证能力边界，不代表采用

[Dodo 官方 Affiliates 文档](https://docs.dodopayments.com/features/affiliates)列出 Affonso、Dub Partners、Rekomi；Dodo 自己的 Partner Program 是推荐商家使用 Dodo，不是代我们管理网红佣金。

- Affonso 有 Dodo 集成、[个人/产品费率](https://affonso.io/help/managing-affiliates/setting-individual-commission-rates)、[退款与争议状态](https://affonso.io/help/for-affiliates/commissions-and-payouts/refunds-disputes-and-declined-commissions)、[人工批次付款](https://affonso.io/help/payouts/how-to-pay-affiliate-commissions)及[托管付款](https://affonso.io/help/payouts/managed-payouts-explained)。托管是商家先支付独立账单，再由服务发佣金，不等于 Dodo 销售款实时拆分。Dodo Test Mode 支持、部分退款映射及已付款后追扣须验证。
- [Dodo → Dub 官方指南](https://docs.dodopayments.com/integrations/dub)覆盖 click ID → Checkout metadata → 已验签成功事件 → Track API；该指南本身没有证明 Dodo 退款自动冲佣。[Dub 条款](https://dub.co/legal/terms)还有平台付款及合作伙伴直接付款方面的限制。
- [Dodo → Rekomi 官方指南](https://docs.dodopayments.com/integrations/rekomi)明确税前计佣、退款/争议冲佣及海外付款，仍需核实成熟度、主体准入、规则灵活性和真实收款覆盖；要求 live write key，不在本轮连接。
- [Dodo 商户政策](https://docs.dodopayments.com/miscellaneous/merchant-acceptance)把 Astrology 列为需审查、娱乐用途类别。用户已确认本产品获明确接受；网红宣传素材仍应与获准范围一致。

未开通第三方账户、未配置 webhook、未调用真实付款 API。官方或供应商宣称的覆盖不等于我们的付款主体及所有网红均可使用。

## 当前建议：站内小范围自建

这是依据当前规模和完全自有要求的技术判断，尚不是最终架构决议。

- 沿用 Next.js/Supabase/Dodo，独立增加创作者身份、推广关系、佣金规则、佣金流水、结算批次及审计；不替换现有认证/支付/占卜引擎，不整体引入另一套平台。
- 以服务端确认的订单为计佣事实；建单时快照归因及规则版本，支付成功幂等产生佣金。调用任何外部系统不得阻断已付款用户的积分到账。
- 自由配置采用明确有限的字段与覆盖规则，不先建设通用规则引擎；每个历史订单可还原当时比例、期限、基数与舍入结果。
- 应计、冻结、可结算、已付与冲正分别表达；退款/拒付、并发批次、付款结果未知不能靠一个可修改余额字段处理。
- 归因、佣金结算、真实付款和招募是不同能力。首期已有合作方，不自动扩大到全网爬取、群发联系或网红发现市场。

## 净到账计佣的数据来源核查（第二轮回答后增补）

- [Dodo Payment detail](https://docs.dodopayments.com/api-reference/payments/get-payments-1)提供 `total_amount`、`tax`、`settlement_amount`、`settlement_currency`、`settlement_tax`。`settlement_tax` 是 settlement_amount 中的税额部分；不能仅凭字段名称断定 settlement_amount 已经扣尽税与手续费。
- [Balance Ledger API](https://docs.dodopayments.com/api-reference/balance-ledger/list-ledger-entries)可以按 `reference_object_id` 查询关联账目，返回金额、币种、事件类型、借贷方向和流水 ID 等。支付费、税和调整有独立事件，仍需以真实脱敏样例核实逐单关联、迟到费用及完整性。
- [Payout Breakup Details](https://docs.dodopayments.com/api-reference/payouts/list-breakup-details)和[对应 CSV](https://docs.dodopayments.com/api-reference/payouts/download-breakup-csv)可辅助提现对账，但关联对象可空且有 `unattributed` 差额；不能将汇总提现费用或未归属差额静默摊给某个网红。
- [Reports 官方说明](https://docs.dodopayments.com/features/reports)提供逐笔费用视图和 CSV/XLSX 对账导出，报告仅 Live Mode 可用。可保留实际导出的原始文件做月结核对；不能假定 Test Mode 付款能验证生产费用数据。
- 本轮未读取真实账户或导出任何业务数据；尚未证明 API/报告字段足以全自动核算该账户每笔订单的最终净额。设计应支持预估、待核实与可结算状态，不用猜测费率填充缺失的实际费用。
- 首期可用只读查询及原始 CSV 导入辅助人工月结；保存原始文件/行、哈希和审计，防重复导入。上线前以实际脱敏支付、费用、退款、提现样例证明金额、币种、方向和关联正确；对账完成不等于已经向网红付款。

## 启动资金有限：费用建议与最后确认

用户 Q12 表示初创资金有限，请求推荐。建议把成本控制放在订单实际净额、每月合并付款、最低付款额及可实际使用的低费用渠道，暂不开发跨订单分摊汇总提现费用。

- 佣金基数扣可归属订单的税、支付费及实际换汇成本，同一费用不重复扣；公司汇总提现/银行收款费用由公司承担，AI/营销等经营成本不扣。
- 给网红转账的实际手续费可在事先约定且渠道允许时，从其当次佣金单列扣除，不加价、不再按订单重复扣。
- 建议 USD 累计满 $50 月结一次，可按网红/币种调整，未达持续累积。该门槛是业务建议，不是任何支付服务的报价或要求。
- [PayPal 官方费用说明](https://developer.paypal.com/payouts/fees/)表明渠道向付款方收出款费，具体随地区等变化；合作协议中的费用承担与渠道向谁扣费要分别记录。[Wise 费用说明](https://wise.com/help/articles/2522717/fees-for-sending-money)也说明取决于金额、资金来源及汇率。不能预设未确定地区的费率。
- [Dodo 出款流程](https://docs.dodopayments.com/features/payouts/payout-structure)说明出款至银行与到账不同。建议成熟期之外还确认对应销售资金实际到账，避免初创垫资；不把保证金暂扣当作永久费用扣佣。

最后三项问题及最新答复：

1. Q16：用户提出初期计划 40% 分成，并询问汇总提现/银行收款费用，尚未接受费用承担方案。
2. Q17：用户确认正常终止后停止未来新订单计佣，历史账照常结清；已迁入确认规则。
3. Q18：用户选择“大体采用，我补充需要调整的条款”，但未提供具体调整内容，不能视为完整接受草案第 3 节的所有数值。待明确人工审核、30 天候选、期限起算、首单退款、规则快照、10 日结算及 $50 门槛中的改动。

完整可审阅草案见 [设计开发 Prompt](affiliate-system-prompt.md)。合作终止已确认；费用承担及试运营调整待补充后定稿，不实施代码。

## 40% 分成下的提现费用核查与预算（2026-10-23）

[Dodo 官方实时中文价目表](https://dodopayments.com/zh/pricing)及[10 月 22 日更新的出款流程](https://docs.dodopayments.com/features/payouts/payout-structure)给出的公开标准：普通出款每笔低于 $1,000 收 $5，达到 $1,000 普通处理费免费；非美国商家的 USD SWIFT 另列 $25。公开说明未明确 $25 与小额 $5 是否叠加，不能擅自报价为合计 $30。

本地转账没有 SWIFT 每笔电汇费，但小额普通出款费仍需按条件考虑；具体可用路线依账户。银行/中间行及银行自动换汇费用未给统一标准，且不体现在 Dodo 出款发票。未指定收款地区、币种和银行路线时不能可靠报价；已仅询问账户地区/币种/本地或 SWIFT，不要求账号资料。

提现的默认门槛为 $100、最低可设 $50；这是门槛而非手续费。平台收款、Dodo 汇总出款、公司银行入账及给网红付款是不同成本环节，40% 分成本身不改变 Dodo 出款费率。

预算演算采用公开标准基础支付费 4%+$0.40，再加非美国卡场景 1.5%，即假设 5.5%+$0.40；无税、退款、特殊付款方式、额外费用或个别商户优惠。每笔手续费及佣金四舍五入至分，只作演算，不代替实际费用对账：

| 套餐价格 | 演算支付费 | 订单净额 | 网红 40% | 公司保留、待覆盖其他成本 |
| --- | --- | --- | --- | --- |
| $3.99 | $0.62 | $3.37 | $1.35 | $2.02 |
| $9.99 | $0.95 | $9.04 | $3.62 | $5.42 |
| $18.99 | $1.44 | $17.55 | $7.02 | $10.53 |
| $31.99 | $2.16 | $29.83 | $11.93 | $17.90 |

300 单全为 $9.99 时：销售 $2,997，演算支付费 $285，平台净额 $2,712；网红约 $1,086，公司剩余约 $1,626，仍需承担 AI、赠送/邀请积分、退款、提现和运营等成本。如果 $2,712 符合一次普通出款的实际可提现条件，普通出款处理费为 $0；SWIFT 则另按适用电汇和银行费用核实。不能因为月总额超过 $1,000 就保证每次自动分期出款都超过 $1,000。

费用承担仍未决定；当前建议优先评估同币种本地收款路线，再判断是否值得承担汇总收款费用，不为节省小额费盲目压缩现金流或变更出款周期。

## 用户详细审阅阶段

用户要求先列出需特别关注、尤其涉及金钱的条款，再详细阅读，不继续碎片提问。本轮交付 [资金条款审阅清单](affiliate-money-terms-review.md)，以 M01–M14 区分已确认、初期计划、待定，并给扣费先后、退款追扣及月结时间的假设演算。

特别保留：40% 是初期计划；公司汇总提现/银行费与网红出款费承担尚未决定；满 30 天/净额核实/无未解决退款争议已确认，但每月 10 日、最低 $50、公司银行实际到账前置、首单退款不恢复、建单锁规则、注册前 30 天最后候选均待审。正常终止后的低额尾款豁免、最终核清时点和无未来佣金时待抵扣余额的最终处理还未约定，不能默认为清零或必然追回。

用户进一步要求明确Dodo扣费及公司实际留存比例，已在资金条款M15补充：公开标准的逐单比例+固定费与提现固定费分列，不存在已核实的统一额外提现抽成百分比；非美卡5.5%+$0.40、网红净额40%的预算下，四档公司留存（扣汇总出款/银行前）分别50.63%/54.25%/55.45%/55.95%。300单均$9.99，普通免出款费条件下$1,626=54.25%；一次$25 SWIFT为$1,601=53.42%，均再扣未知银行和公司承担的网红付款费用。逐单舍入由Decimal演算及独立复核一致，不是实际账户账单。

成本透明与公司留存计算已补入Prompt草案；费用承担仍保持待定。未付的应付佣金也须从公司可留存扣除，不能将银行暂存的网红应付款当作公司收益。

## 最终 Prompt 必须包含的正确性约束

- 一次只实施一个可验证子功能，保持 AGENTS 开工/收尾及 `./init.sh` 路径；先 PRD、规则示例、数据/状态设计，再按依赖实施。
- 禁止从支付回跳、浏览器 conversion、UV/PV、未验证推荐参数直接生成可提现佣金。
- 首单/限期/终身可按创作者配置；明确客户绑定起点、首笔有效付费定义、退款后首单资格、变更的未来/历史范围与停用合作方处理。
- 金额采用币种最小单位或精确定点数，比例精度、舍入方式及冲正规则明确；不可复用未经验证的统一除以 100 算法；不得直接汇总异币种。
- 同一订单只有一份有效计佣事实；重放/并发/乱序、先退款后成功、全/部分退款、争议胜负和已付后冲回均可恢复和对账。
- 结算批次需防止同一佣金重复纳入，人工重复导出不等于新付款；付款超时未知须先核对，不能直接当失败重付。
- 历史财务流水追加冲正，不静默覆盖；用户注销不得级联抹除应付/已付记录，按明确留存及脱敏策略处理。
- 创作者只能看自己匿名汇总与佣金明细，不能查看消费者私密占卜、问题或其他创作者数据；管理配置与财务动作有审计。
- 回归现有支付积分到账、免费体验、积分邀请、OAuth/邮箱认证往返及分享隐私；未通过真实验证不能标为完成或自动付款上线。

## 本轮验证与继续入口

- 开工已确认路径、读取进度/功能清单/最近提交；`./init.sh` 成功（依赖同步及 TypeScript 检查）。
- 没有应用代码、数据库或外部业务变更；`feature_list.json` 解析与 `git diff --check` 通过。
- 已记录 USD 收款与详细审阅要求，本轮 `./init.sh` 成功；以资金条款清单供用户按编号阅读修改，暂不再追问或定稿。`affiliate-001` 保持 `not_started`，不把调研或草案视为系统已经实现。
