# 紫微斗数卡牌占卜网站 (Ziwei Divination Website)

一个面向海外用户的中英双语占卜网站，结合千年紫微斗数智慧与现代AI技术。

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-green.svg)
![TypeScript](https://img.shields.io/badge/typescript-5.3-blue.svg)

## 🎯 项目介绍

紫微斗数卡牌占卜是一个创新的在线占卜平台，用户可以通过抽取星曜卡牌获得AI智能解读。平台融合了：

- **传统紫微斗数**：14颗主星 + 6颗辅星的专业星曜体系
- **现代AI技术**：基于DeepSeek V4大模型的智能解读
- **RAG检索增强**：结合知识库的精准解读
- **国际化支持**：中英双语界面

## 🛠️ 技术栈

### 前端
- **框架**: React 18 + Vite + TypeScript
- **样式**: Tailwind CSS + Radix UI
- **动画**: Framer Motion
- **状态管理**: React Context
- **表单**: React Hook Form + Zod
- **路由**: React Router v6
- **后端通信**: Supabase JS

### 后端
- **运行时**: Supabase Edge Functions (Deno)
- **数据库**: PostgreSQL + pgvector
- **AI**: DeepSeek V4 API (OpenAI兼容格式)
- **支付**: Paddle.js

### 其他服务
- **认证**: Supabase Auth (邮箱 + OAuth)
- **数据库**: Supabase (PostgreSQL)
- **向量搜索**: Supabase pgvector

## 📁 项目结构

```
紫微占卜网站代码/
├── web/                    # 前端项目
│   ├── package.json
│   ├── index.html
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── index.css
│   │   ├── lib/
│   │   │   ├── supabase.ts
│   │   │   ├── cards-data.ts
│   │   │   ├── i18n.ts
│   │   │   └── utils.ts
│   │   ├── contexts/
│   │   │   ├── LanguageContext.tsx
│   │   │   └── AuthContext.tsx
│   │   └── components/
│   │       ├── ui/
│   │       ├── Header.tsx
│   │       ├── AuthPage.tsx
│   │       ├── HomePage.tsx
│   │       ├── DivinationPage.tsx
│   │       ├── DailyFortune.tsx
│   │       ├── ProfilePage.tsx
│   │       ├── RechargePage.tsx
│   │       ├── DivinationHistory.tsx
│   │       ├── AdminPage.tsx
│   │       └── Footer.tsx
│   └── public/
├── server/                     # 后端 Edge Functions
│   ├── package.json
│   ├── supabase/
│   │   ├── config.toml
│   │   ├── schema.sql
│   │   └── functions/
│   │       ├── divination-draw/
│   │       ├── divination-history/
│   │       ├── payment-checkout/
│   │       ├── payment-webhook/
│   │       ├── examples/
│   │       └── admin-auth/
└── README.md
```

## 🚀 快速开始

### 前置要求

- Node.js >= 18.0.0
- npm 或 yarn
- Supabase 账号
- DeepSeek API Key
- Paddle 商家账号 (可选，用于支付功能)

### 1. 克隆项目

```bash
git clone <repository-url>
cd 紫微占卜网站代码
```

### 2. 安装前端依赖

```bash
cd web
npm install
```

### 3. 配置环境变量

创建 `.env` 文件：

```bash
cp .env.example .env
```

编辑 `.env`：

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 4. 配置后端

在 Supabase Dashboard 中：

1. 创建新项目
2. 运行 `server/supabase/schema.sql` 创建数据表
3. 配置 Edge Functions 环境变量：
   - `DEEPSEEK_API_KEY`: DeepSeek API密钥
   - `ADMIN_PASSWORD`: 管理后台密码
   - `PADDLE_VENDOR_ID`: Paddle商家ID (可选)
   - `PADDLE_WEBHOOK_SECRET`: Paddle Webhook密钥 (可选)

### 5. 启动开发服务器

```bash
cd web
npm run dev
```

访问 http://localhost:3000

## 📝 功能列表

### 已实现
- ✅ 用户注册/登录 (邮箱 + 社交登录)
- ✅ 首页展示 (Hero + 每日运势 + 案例展示)
- ✅ 占卜流程 (输入问题 → 抽卡动画 → AI解读)
- ✅ 每日运势 (每日免费抽取)
- ✅ 个人中心 (信息管理 + 充值 + 历史记录)
- ✅ 充值系统 (Paddle支付集成)
- ✅ 中英双语切换
- ✅ 管理后台 (知识库 + Prompt管理 + 模型配置)

### 计划中
- 🔜 更多社交登录 (Apple, Facebook)
- 🔜 分享功能
- 🔜 收藏功能
- 🔜 推送通知

## 🎨 UI 风格

设计遵循以下规范：

- **背景**: 紫色渐变 (`from-purple-900 via-indigo-900 to-blue-900`)
- **卡片**: 毛玻璃效果 (`bg-white/95 backdrop-blur-md`)
- **主按钮**: 紫蓝渐变 (`from-purple-600 to-indigo-600`)
- **强调按钮**: 金橙渐变 (`from-yellow-400 to-orange-500`)
- **星曜卡牌**: 各星曜对应独特渐变色

## 🔐 安全说明

- 所有敏感配置通过环境变量管理
- 用户密码由 Supabase Auth 安全处理
- RLS (Row Level Security) 保护数据访问
- Webhook 签名验证确保支付安全

## 📦 部署

### 前端部署 (Vercel为例)

```bash
cd web
npm run build
# 将 dist 目录部署到 Vercel
```

### 后端部署 (Supabase Edge Functions)

```bash
cd server
supabase login
supabase functions deploy
```

## 🐛 常见问题

### Q: 支付功能无法使用？
A: 确保已在 Supabase Secrets 中配置 Paddle 相关环境变量，并在 Paddle Dashboard 中正确配置 Webhook。

### Q: AI解读返回错误？
A: 检查 `DEEPSEEK_API_KEY` 是否正确配置，以及 API 配额是否充足。

### Q: 数据库连接失败？
A: 确认 `SUPABASE_URL` 和 `SUPABASE_ANON_KEY` 配置正确，且项目ID与 Supabase Dashboard 一致。

## 📄 许可证

本项目基于 MIT 许可证开源。

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！

## 📧 联系方式

- 邮箱: support@ziwei-divination.com
- 网站: https://ziwei-divination.com

---

Made with ❤️ and ☯️
