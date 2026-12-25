# 达人分销票据 07 验证

- 付款事实同步、演练场景、签名模拟事件与模拟到期均经 operations module。管理员 UI 删除剩余直连写入封装，affiliate Edge 拒绝旧平铺写入。原 SQL/RPC 仍用于独立服务端回归。
- 独立 CLI 目录确认 Staging 项目为 nxugldclbeeuhkwoyewg。增量应用 20261225120006，仅更新 affiliate 和独立 affiliate-pilot-events Edge。签名事件仍使用独立入口与既有名单、目标限制。
- Staging 命令 HTTP 验证旧写入拒绝、同步并发重放及单审计、支付与积分未改变、未核实净额保持未知、非灰度环境拒绝场景创建和到期。受控 SQL 验证演练创建重放、未核实订单到期拒绝、模拟成功、退款及争议、归属和撤权，零积分变化。
- 本地类型检查、29 项 operations、归因、批次 CSV、管理入口、分享归因、支付事实解析、时间解析及连接隔离 Staging 的 25 页构建通过。旧 HTTP/API 9 项、Auth OTP 11 项、报告 6 项、财务 6 项、争议 10 项、支付事实 10 组和签名 webhook 8 项通过；私有回执三格式与 409 重试回归通过。
- 既有 pilot 场景 SQL 仍在 private.assert_affiliate_pilot_dataset() 返回 42501。独立 pilot 签名正向 HTTP 未执行，因为既有脚本会持久启用共享 restricted 配置并增加名单。未调整灰度数据、配置或断言。
- 最终命令 HTTP 22 项通过。分销 SQL 18 个脚本通过 17 个，唯一失败为上述 42501 前置条件。隔离配置启动后的登录及注册 SSR 回退检查通过。
