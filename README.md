# WhatsFate

[WhatsFate](https://whatsfate.net) 是面向海外用户的中英双语紫微斗数 AI 占卜平台。

WhatsFate is a bilingual Chinese and English platform for AI-powered Zi Wei Dou Shu readings.

## 核心功能

- 提问、抽取主星／辅星／十二宫卡牌，获得 AI 解读并查看历史记录。
- 查看基于干支历法的每日运势，分享占卜结果或邀请好友。
- 使用积分进行占卜，通过 Dodo Payments 托管结账充值。
- 在管理后台维护知识库、提示词、AI 配置、用户和展示案例。

## 本地快速开始

1. 准备 Node.js 20.9 或更高版本及 npm，并取得要连接的 Supabase 项目 URL 和公开 anon key。
2. 在 `nextjs/.env.local` 中设置以下两项，将占位值替换为同一项目的实际配置。

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```

3. 在仓库根目录运行以下命令，成功启动后访问 [http://localhost:3000](http://localhost:3000)。

   ```bash
   RUN_START_COMMAND=1 ./init.sh
   ```

单独运行 [`./init.sh`](init.sh) 会进入 `nextjs/`，安装依赖、运行 `npx tsc --noEmit` 并打印启动命令。设置 `RUN_START_COMMAND=1` 会在校验通过后继续执行 `npm run dev`。前端连接上面配置的 Supabase 项目，脚本只负责前端启动和校验。

## 仓库目录

- [`nextjs/`](nextjs/README.md) — Next.js 前端，包含页面、组件和 API 封装。
- [`server/supabase/`](server/supabase/) — Supabase Edge Functions、数据库迁移和配置。
- [`project.config.ts`](project.config.ts) — 品牌、支付、积分与 AI 等业务配置。

## 专题导航

按任务查阅[文档索引](docs/README.md)，涵盖本地环境、发布验收、支付积分、分销演练和设计历史。接手仓库任务时，先查看 [AGENTS.md](AGENTS.md) 中的开工和验证流程。
