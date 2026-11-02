# 私有模拟回执进度（2026-10-31）

仅隔离 Staging `nxugldclbeeuhkwoyewg`；无生产部署、真实付款或真实凭据。此子项仍未完成验收。

## 实现

- 新增私有模拟附件：管理员上传，管理员和批次所属达人可列表/下载。每次请求重新根据服务端验证身份及当前角色/归属授权；暂停或终止后保留历史访问，与现有历史批次策略一致。仅 simulation 批次，上传不改变状态或占用。
- 文件限 PDF/PNG/JPEG、5 MiB，服务端验证签名与大小，生成随机对象键、计算 SHA-256；下载代理重新核对大小与哈希，使用附件响应、no-store 和 nosniff，不发签名链接或在 CSV 返回文件内容。访问及登记有审计。现有 receipt_reference 为模拟文本，不是私有附件。
- 数据库表/RPC 仅 service_role，pending 未完成不可读取；管理员身份撤销后不能完成。1 小时后不可完成。私有桶 `affiliate-simulation-receipts` 由 `NODE_EXTRA_CA_CERTS=/etc/ssl/cert.pem node scripts/setup-affiliate-receipts-staging.cjs` 在固定 Staging 创建或核验。

## 实际验收

- migration `20261031131000` 已直接应用独立 Staging，未写 CLI migration history；独立 `affiliate-receipts` Edge 仅部署 Staging，私有桶大小/MIME/非公开核验通过。主项目原链接仍指生产，CLI 使用 `/tmp/ziwei-receipts-stage` 独立链接，禁止全量 db push。
- SQL 事务回滚测试通过：跨达人、匿名/普通、管理员撤权、原上传者限制、过期 pending、终止历史、直接表/RPC 权限、审计与批次状态。
- 固定 Staging HTTP 测试通过：匿名/普通及非 owner、达人上传拒绝、伪造文件头拒绝、管理员上传、达人下载原始字节、直接私有 Storage/public URL 拒绝、撤权旧令牌、篡改对象时完整性拒绝，批次及账本占用不变。PDF、PNG、JPEG 均经 SDK 二进制下载检查；刻意篡改的虚构测试文件已恢复。测试产生虚构用户和附件，不含真实数据。
- 独立审查发现 SDK 对图片 MIME 会按文本解析，已改为 octet-stream 并重新部署；TypeScript、Deno check、`./init.sh`、25 页 Staging 构建及 CSV 回归通过。
- Chrome 达人页面可读附件列表并实际下载 JPEG（下载文件核验存在），中文 320px 页面无整体横向溢出。管理员页面显示上传控件。Chrome 文件选择器仍报扩展未启用文件网址访问；用户表示已启用后重试仍报同样错误，应用内浏览器会话无法接管。故网页上传尚未实测。

## 未完成和风险

- 浏览器端上传和中英文桌面/手机完整验收、文件读取错误及并发/失败注入仍待补；不能将接口通过视为完整 UI 验收。
- 存储与数据库跨系统非原子；上传或完成响应中断可能留下不可读的 pending/私有孤儿，尚无运维诊断、幂等重试和清理工具。不得标记本子项完成或用于真实凭据；真实付款始终关闭。
- 还需实际交易、费用与合作条款、私有凭据生命周期/恢复及生产安全审查。`affiliate-001` 保持 in_progress。

## 2026-11-02 恢复进展

迁移20261102010000及Edge仅应用独立Staging。管理员+请求UUID绑定批次和文件指纹，重试不覆盖对象；重新读取并验证后幂等完成。SQL事务及test-affiliate-receipt-retry-staging.cjs实际通过响应丢失、并发、冲突、篡改、撤权及批次账本不变；原HTTP回归通过。5MiB成功、超1字节拒绝。Chrome文件访问恢复，管理员虚构PDF上传成功。前端选择竞态已修复，最终UI复核和旧记录诊断清理仍未完成。

最终界面复验：标准Staging25页构建通过；管理员中英320/390页面无整体溢出，英文浏览器PDF上传成功、上传中input禁用、成功后input.value为空已核验。视口复位。旧记录诊断恢复及达人完整手机组合仍待完成。
