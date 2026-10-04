# 项目进度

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
