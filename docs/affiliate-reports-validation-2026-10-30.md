# 批次明细、CSV与用户查找验收（2026-10-30）

仅独立 Staging nxugldclbeeuhkwoyewg。无生产修改或真实转账。

## 实现

- 原后台开通达人前可按邮箱/姓名/ID查找已有用户。至少3字符、最多20项，通配字符按字面匹配；明确选择后才填用户ID，搜索不改资格。错误与无结果分开，输入变更及切账号丢弃旧响应。
- 管理员和对应达人可查看批次原始组成及订单历史规则。使用持久 affiliate_batch_items，失败释放/重新占用 ledger.batch_id 后原结算单不变。
- 完整性核对原组成数量、金额、币种、达人及佣金关系；缺少组成不重建，误关联其他达人时过滤异属明细并标为不完整，禁止导出。
- 金额通过API传整数字符串，前端BigInt格式化/合计。CSV含批次状态、simulation标识、币种、金额、回执、partner_id及规则快照；RFC4180 quoting、真实BOM/CRLF、文本公式防护，文件名固定UUID和simulation后缀。
- 每次下载重新请求当前权限和完整组成，不从旧账号缓存直接导出。只读查看/下载不确认付款、不释放占用。管理员批次卡片显示达人标识。

## 实际证据

迁移20261030073728及affiliate Edge仅应用/部署Staging，未写CLI migration history。数据库/前端分工实现并由独立Agent审查，主Agent实际运行：

- affiliate_reports.test.sql通过：实时角色撤销、own/cross/ordinary、literal转义/20条限制、持久组成、失败后重占用、高精度字符串、缺失/币种失配/异属关联、终止历史和service/浏览器权限。
- test-affiliate-reports-staging.cjs实际HTTP六组通过：匿名/普通/跨达人拒绝，管理员及owner详情，失败后历史不变，缺失/foreign不泄漏，仅admin搜索及已有token立即角色撤销。
- test-affiliate-batch-csv.cjs通过：大整数、负数冲回、真实BOM/CRLF、引号/逗号、公式和控制字符、不完整/币种/合计异常拒绝。CSV文件本身保留整数原文；在有15位数值精度限制的表格软件中，应按文本导入大整数。
- init.sh、TypeScript和Staging生产构建25页通过。Advisor仍13项既有WARN，无分销发现。
- 浏览器虚构管理员搜索、选择后用户ID匹配，未保存/改变资格；展开失败批次见USD36.00及原40%首单规则。该批次已释放后重占用，组成仍正确。
- 点击CSV下载后下载观察器超时且浏览器连接消失；随后按已知文件名核验实际下载文件，存在真实BOM、1条数据、failed/true/USD/3600及原rate_bps=4000。下载后SQL确认批次仍failed、simulation=true、amount_minor=3600。实际文件：本机Downloads/affiliate-batch-42fa2da4-0227-46fd-b107-0e3e03d5f56e-simulation.csv。

## 尚待验收

新批次界面的390/320px、中英文手机复核、组成不完整时禁用按钮的浏览器交互、达人工作区新明细交互仍待浏览器连接恢复。其服务端隔离、完整性和CSV拒绝已通过SQL/HTTP/纯函数验证，不能冒充上述浏览器验收。已向用户异步请求恢复Chrome连接；不因连接中断放宽完成标准。

仍需私有回执、人工事实补证、实际费用对账与合作资金条款，以及真实Dodo/邮件/OAuth联调。真实付款关闭，affiliate-001保持in_progress。

标准启动 ./init.sh；本地Staging预览 node scripts/run-affiliate-staging.cjs --production，端口3110。默认生产.env.local未修改，不可把Staging构建当生产产物。

## 2026-10-31 浏览器复验

Chrome 控制恢复。独立 Staging 管理员展开异常批次 78be3cb8：显示组成不完整提示，下载 CSV 禁用；正常失败批次 42fa2da4 显示 USD 36.00 与历史首单 40%。虚构纯达人账号展开自己的模拟批次 994cf66a，显示 USD 36.00 及原 40% 规则。中文 320、英文 390 的管理明细和中文 320 达人明细目视可读，页面无整体横向溢出；视口已复位。中文 390 和英文 320 待单独确认，切换标签后视口覆盖未按预期生效。未操作生产或真实付款。

补验：英文 320×640 与中文 390×844 的管理明细目视可读，innerWidth 分别为 320、390，页面 scrollWidth 等于 clientWidth。视口已复位。至此批次明细的中英 320/390、异常批次禁用导出及达人侧明细已完成浏览器复核。
