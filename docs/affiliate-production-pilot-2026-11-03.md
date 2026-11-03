# 正式站指定账号分销灰度（2026-11-03）

范围：正式站 www.whatsfate.net，仅三位用户指定的现有管理员；独立达人资格不改变 profile.role。当前分销只做 USD 签名模拟，不创建 Dodo Checkout，不调用真实退款、不转账、不发积分。全站原 payment_environment=live_mode 保持原值，不能将“真实付款关闭”误解为关闭原有充值业务。

## 使用

- 748844785@qq.com：PILOT_84B8B0B9
- icerebel7@gmail.com：PILOT_4B8F9C26
- xieyzbupt@163.com：PILOT_407ED161

登录后打开 https://www.whatsfate.net/admin?tab=affiliates；个人导航也有 /partner 达人中心。

1. “指定账号灰度演练”选择达人并创建虚构订单，记录显示的订单 ID。
2. 点击“签名模拟成功”；同一页面重复操作复用请求，不会重复生成佣金。
3. “订单与测试结算”选择订单，输入虚构的已知费用及清楚标注的模拟说明。金额输入美分，10000=$100。
4. 回到演练面板“模拟到期”，再创建模拟批次。到期操作仅适用于专门登记的虚构样本，保留 original_mature_at 和独立审计；不倒填真实合作历史，不改真实规则。
5. 批次按 draft → approved → submitted → paid_simulated 演练；上传的回执也必须为虚构文件。可查看明细和导出 simulation CSV。
6. 可模拟 $50 退款，然后在事件审核面板按实际模拟事件核实累计退款5000，检查原佣金按比例冲回。已付后的冲回产生负余额，保留原批次，不改写历史。

刷新/离开页面会清除演练面板的临时选择；已创建的订单和佣金仍在列表，不能把重新建单当作恢复上一笔。创建接口本身按 actor + request UUID 幂等。

## 安全边界

- Edge 使用服务端配置的三个 Auth UUID；数据库另外检查调用者、目标和整套分销数据。撤销数据库成员资格即可让新请求拒绝，前端可见性不是权限依据。
- 虚构客户使用 .invalid 邮箱、未确认邮箱、无密码/identity 且 banned_until=infinity；只在数据库加入模拟成员，不加入 Edge 操作员白名单。
- 测试付款必须 test_mode、pilot_sim_ 前缀及隔离客户。普通真实订单、非名单用户、实际 Test Checkout 均不进入分销任务。
- 不开放匿名推广注册/归因。旧账号不补绑为“新客户”；真实新注册和普通非管理员达人验收仍需独立新测试账号。
- 禁止全局 sync_payments；前端灰度构建隐藏该操作；实际 payment-checkout、payment-webhook 均未重新部署。
- 单独签名密钥仅服务端保存；独立 affiliate-pilot-events 同时验证 JWT、名单、原始请求签名和时间戳，数据库记录 webhook 指纹和资源幂等。服务端签名不代表 Dodo 真实支付事实。
- 私有 affiliate-simulation-receipts 桶，5 MiB，PDF/PNG/JPEG；逐次授权、内容哈希及文件头校验。

## 已验证证据

- init.sh、管理访问6项、归因协议19项、Deno5项、函数类型检查、TypeScript和25页Webpack生产构建通过。
- Staging：隔离及模拟SQL事务、实际HTTP无效签名拒绝/有效签名/重放/积分不变通过；新建场景重试及网页动作→服务端签名→独立入口→当前时间佣金通过。
- 生产安装前：19个分销迁移打包为原子事务，带源文件SHA256；多次ROLLBACK，最新包含当前时间场景→核实净额→模拟到期→批次完整事务断言。实际安装为单次COMMIT，禁止全量db push。没有写入CLI migration history，后续迁移必须按已安装manifest检查，不能重装。
- 生产已安装受限结构、三位active达人、两个专用Secrets及私有桶；仅部署 affiliate、affiliate-receipts、affiliate-pilot-events。
- 三位真实账号分别用临时认证会话验证 pilot_access / me；未发送邮件、未改密码，结束时仅退出这些临时会话。
- 生产完整虚构样本：payment 665d2ef9-ccd6-429f-a866-f29fff6eb59d，batch 519ee0cd-9cd1-4955-88bd-a593abee395c。$100 gross / $5费用 / $95净额 / $38佣金，模拟批次完成、虚构PDF上传、$50签名退款后冲回$19。三位操作员role和credits前后完全一致，credited_at为空。
- 浏览器真实点击创建和签名模拟成功：a8903f82-1361-4e3d-9dc6-dc7ee2c4f25d，留下净额待核，供用户继续演练。页面可见三个资格、样本$38模拟已付与$19冲回。
- 生产付款环境回读仍 live_mode，分销 payoutsEnabled=false、simulationOnly=true；首页、后台、达人页、注册页、充值页HTTP200。

## 发布与恢复

生产前端构建必须同时设置 NEXT_PUBLIC_AFFILIATE_ENABLED=true 与 NEXT_PUBLIC_AFFILIATE_PILOT_ONLY=true，不能复用Staging构建。第二个开关关闭匿名归因UI，不能遗漏。

首次前端部署 dpl_z62X5PaMue2239BHUF1RaJmEvLvr READY，绑定 www；手机复核后修正新面板文字对比度和按钮换行，最终修订dpl_ASTsN9v8WDzRn2PFe8ZLWhq12ysN经inspect确认READY并绑定www；英文320新面板、中文390新面板及达人批次/回执目视与页面宽度检查通过。匿名推广复制入口已隐藏；生产非名单用户调用identity的拒绝断言通过。

停止灰度可先禁用private.affiliate_pilot_members的三个操作员，或清空服务端AFFILIATE_PILOT_USER_IDS，再构建NEXT_PUBLIC_AFFILIATE_ENABLED=false；保留审计、已存在测试账目与回执，不能删除财务历史或回退影响真实支付的SQL函数。不要旋转/覆盖Dodo真实密钥。

未完成：真实新用户注册、邮件/OAuth、Dodo Test外部退款/实际费用、真实转账/条款验收、旧Staging回执诊断与清理。整体affiliate-001不标记passing。
