# 登录接口和配置详解

## 📚 目录
1. [系统架构概述](#系统架构概述)
2. [Supabase 配置](#supabase-配置)
3. [登录接口详解](#登录接口详解)
4. [认证流程](#认证流程)
5. [权限管理](#权限管理)
6. [API 端点说明](#api-端点说明)
7. [客户端集成](#客户端集成)
8. [常见问题](#常见问题)

---

## 系统架构概述

### 技术栈
- **前端**: React + TypeScript
- **后端**: Supabase Edge Functions (Deno + Hono)
- **认证**: Supabase Auth (支持邮箱密码、OAuth 社交登录)
- **存储**: Supabase KV Store (键值对存储)

### 认证架构图
```
用户 → 前端 AuthForm → Supabase Auth → 后端验证 → 用户资料 (KV Store)
                            ↓
                        Access Token
                            ↓
                    存储到 localStorage
                            ↓
                    后续请求带上 Token
```

---

## Supabase 配置

### 配置文件位置
📁 `/utils/supabase/info.tsx`

```typescript
export const projectId = "tltblvklpoacqdhvzldi"
export const publicAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

### 配置说明
| 配置项 | 说明 | 用途 |
|--------|------|------|
| `projectId` | Supabase 项目 ID | 构建 API URL |
| `publicAnonKey` | 公开匿名密钥 | 前端调用 Supabase Auth |

### Supabase 客户端初始化
```typescript
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  `https://${projectId}.supabase.co`,
  publicAnonKey
);
```

---

## 登录接口详解

### 1. 注册接口 (Signup)

#### 端点
```
POST https://{projectId}.supabase.co/functions/v1/make-server-e7cf20d0/signup
```

#### 请求头
```json
{
  "Content-Type": "application/json",
  "Authorization": "Bearer {publicAnonKey}"
}
```

#### 请求体
```json
{
  "email": "user@example.com",
  "password": "password123",
  "name": "User Name"
}
```

#### 响应 (成功)
```json
{
  "success": true,
  "user": {
    "id": "uuid-here",
    "email": "user@example.com"
  }
}
```

#### 后端逻辑
```typescript
app.post('/make-server-e7cf20d0/signup', async (c) => {
  // 1. 验证输入
  const { email, password, name } = await c.req.json();
  
  // 2. 使用 Supabase Admin API 创建用户
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    user_metadata: { name },
    email_confirm: true  // 自动确认邮箱
  });
  
  // 3. 在 KV Store 初始化用户资料
  await kv.set(`user:${data.user.id}:profile`, {
    id: data.user.id,
    email,
    name,
    points: 100,  // 初始积分
    createdAt: new Date().toISOString()
  });
  
  return c.json({ success: true, user: { id: data.user.id, email } });
});
```

---

### 2. 登录接口 (Login)

#### 使用 Supabase Auth SDK
```typescript
const { data, error } = await supabase.auth.signInWithPassword({
  email: 'user@example.com',
  password: 'password123'
});

if (data.session) {
  // 保存 Access Token
  localStorage.setItem('access_token', data.session.access_token);
}
```

#### 返回数据结构
```json
{
  "session": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refresh_token": "...",
    "expires_in": 3600,
    "user": {
      "id": "uuid-here",
      "email": "user@example.com",
      "user_metadata": {
        "name": "User Name"
      }
    }
  }
}
```

---

### 3. 社交登录 (OAuth)

#### 支持的平台
- Google
- Apple
- Facebook

#### 前端调用
```typescript
const { data, error } = await supabase.auth.signInWithOAuth({
  provider: 'google',
  options: {
    redirectTo: window.location.origin
  }
});
```

#### 配置要求
需要在 Supabase 控制台配置 OAuth 应用:
1. 登录 Supabase Dashboard
2. 进入 Authentication → Providers
3. 启用并配置 Google/Apple/Facebook
4. 填写 Client ID 和 Secret

---

### 4. 获取用户资料接口

#### 端点
```
GET https://{projectId}.supabase.co/functions/v1/make-server-e7cf20d0/user/profile
```

#### 请求头
```json
{
  "Authorization": "Bearer {access_token}"
}
```

#### 响应
```json
{
  "id": "uuid-here",
  "email": "user@example.com",
  "name": "User Name",
  "points": 100,
  "createdAt": "2024-01-01T00:00:00.000Z"
}
```

#### 后端逻辑
```typescript
app.get('/make-server-e7cf20d0/user/profile', async (c) => {
  // 1. 从请求头提取 Token
  const accessToken = c.req.header('Authorization')?.split(' ')[1];
  
  // 2. 验证 Token 并获取用户信息
  const { data: { user }, error } = await supabase.auth.getUser(accessToken);
  
  if (!user?.id || error) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  
  // 3. 从 KV Store 读取用户资料
  let profile = await kv.get(`user:${user.id}:profile`);
  
  // 4. 如果不存在则初始化
  if (!profile) {
    profile = {
      id: user.id,
      email: user.email,
      name: user.user_metadata?.name || '',
      points: 100,
      createdAt: new Date().toISOString()
    };
    await kv.set(`user:${user.id}:profile`, profile);
  }
  
  return c.json(profile);
});
```

---

## 认证流程

### 完整流程图
```
┌─────────────┐
│   用户访问   │
└──────┬──────┘
       │
       ▼
┌─────────────────┐
│ 检查 localStorage│
│  access_token    │
└────────┬────────┘
         │
    有 Token? 
    ┌────┴────┐
    │         │
   是        否
    │         │
    │         ▼
    │   ┌──────────┐
    │   │ 显示登录页│
    │   └─────┬────┘
    │         │
    │         ▼
    │   ┌──────────────┐
    │   │ 用户输入凭证  │
    │   └──────┬───────┘
    │          │
    │          ▼
    │   ┌─────────────────┐
    │   │ Supabase Auth   │
    │   │ signInWithPassword│
    │   └──────┬──────────┘
    │          │
    │          ▼
    │   ┌─────────────┐
    │   │ 保存 Token   │
    │   └──────┬──────┘
    │          │
    └──────────┘
           │
           ▼
    ┌─────────────────┐
    │ getUser(token)  │
    │ 验证 Token 有效性│
    └────────┬────────┘
             │
        有效? 
      ┌─────┴─────┐
      │           │
     是          否
      │           │
      ▼           ▼
┌──────────┐  ┌────────┐
│ 获取资料  │  │ 重新登录│
│ 进入应用  │  └────────┘
└──────────┘
```

### 关键代码 (useAuth Hook)

📁 `/hooks/useAuth.ts`

```typescript
export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);

  useEffect(() => {
    checkSession();
  }, []);

  const checkSession = async () => {
    // 获取当前 Session
    const { data: { session } } = await supabase.auth.getSession();
    
    if (session?.access_token) {
      setAccessToken(session.access_token);
      await fetchUserProfile(session.access_token);
    }
  };

  const fetchUserProfile = async (token: string) => {
    const response = await fetch(`${API_URL}/profile`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    if (response.ok) {
      const userData = await response.json();
      setUser(userData);
    }
  };

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (data.session?.access_token) {
      setAccessToken(data.session.access_token);
      await fetchUserProfile(data.session.access_token);
      return { success: true };
    }
  };

  return { user, accessToken, signIn, ... };
}
```

---

## 权限管理

### 用户角色
系统支持两种角色：
1. **普通用户**: 可以使用占卜功能、查看历史记录、充值积分
2. **管理员**: 拥有所有普通用户权限 + 后台管理权限

### 管理员判断逻辑

📁 `/supabase/functions/server/admin.tsx`

```typescript
export async function checkAdminAccess(c: Context) {
  const accessToken = c.req.header('Authorization')?.split(' ')[1];
  const { data: { user }, error } = await supabase.auth.getUser(accessToken);

  if (!user?.id || error) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  // 检查邮箱是否包含 'admin'
  if (!user.email?.includes('admin')) {
    return c.json({ error: 'Admin access required' }, 403);
  }

  return { user };
}
```

### 前端权限控制

📁 `/App.tsx` 或组件中

```typescript
const isAdmin = user?.email?.includes('admin');

{isAdmin && (
  <Button onClick={() => navigate('/admin')}>
    ⚙️ Admin
  </Button>
)}
```

---

## API 端点说明

### 认证相关
| 端点 | 方法 | 认证 | 说明 |
|------|------|------|------|
| `/signup` | POST | 否 | 用户注册 |
| `/user/profile` | GET | 是 | 获取用户资料 |

### 占卜相关
| 端点 | 方法 | 认证 | 说明 |
|------|------|------|------|
| `/divination/draw` | POST | 是 | 抽卡占卜 (扣 10 积分) |
| `/divination/history` | GET | 是 | 查看占卜历史 |

### 每日功能
| 端点 | 方法 | 认证 | 说明 |
|------|------|------|------|
| `/daily/fortune` | GET | 否 | 获取今日运势 |
| `/daily/draw` | POST | 是 | 抽取每日寄语 (每日一次) |

### 案例展示
| 端点 | 方法 | 认证 | 说明 |
|------|------|------|------|
| `/cases` | GET | 否 | 获取案例列表 |

### 支付相关
| 端点 | 方法 | 认证 | 说明 |
|------|------|------|------|
| `/payment/charge` | POST | 是 | 充值积分 |

### 管理员接口
| 端点 | 方法 | 认证 | 说明 |
|------|------|------|------|
| `/admin/cases` | GET/POST/PUT/DELETE | Admin | 管理案例 |
| `/admin/fortunes` | GET/POST | Admin | 管理每日运势 |
| `/admin/users` | GET | Admin | 查看用户列表 |
| `/admin/users/:id/points` | POST | Admin | 调整用户积分 |
| `/admin/card-knowledge` | GET/POST/PUT | Admin | 管理卡牌知识库 |
| `/admin/prompts` | GET/POST/PUT | Admin | 管理占卜提示词 |

---

## 客户端集成

### AuthForm 组件使用

📁 `/components/AuthForm.tsx`

```tsx
import { AuthForm } from './components/AuthForm';

function LoginPage() {
  const handleSuccess = () => {
    // 登录成功后的操作
    navigate('/home');
  };

  return (
    <AuthForm 
      language="zh" 
      onSuccess={handleSuccess} 
    />
  );
}
```

### 携带 Token 发起请求

```typescript
const response = await fetch(`${API_URL}/divination/draw`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${accessToken}`
  },
  body: JSON.stringify({ 
    question: '今年运势如何？',
    language: 'zh'
  })
});
```

### 退出登录

```typescript
const signOut = async () => {
  await supabase.auth.signOut();
  setUser(null);
  setAccessToken(null);
  localStorage.removeItem('access_token');
};
```

---

## 常见问题

### Q1: Token 存储在哪里？
**A**: `localStorage.setItem('access_token', token)`

客户端存储方案：
- ✅ **localStorage**: 持久化存储，刷新页面不丢失
- ❌ **sessionStorage**: 仅在当前标签页有效
- ❌ **Cookie**: 需要额外配置 CORS

### Q2: Token 什么时候过期？
**A**: 默认 3600 秒 (1 小时)

过期后需要：
1. 使用 `refresh_token` 刷新 (推荐)
2. 或重新登录

Supabase 会自动管理 Token 刷新：
```typescript
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'TOKEN_REFRESHED') {
    setAccessToken(session.access_token);
  }
});
```

### Q3: 如何判断用户是否登录？
**A**: 检查 `user` 状态

```typescript
const { user, isAuthenticated } = useAuth();

if (!isAuthenticated) {
  return <LoginPage />;
}

return <HomePage user={user} />;
```

### Q4: 社交登录需要什么配置？
**A**: 需要在 Supabase Dashboard 配置 OAuth

**Google 示例**:
1. 前往 [Google Cloud Console](https://console.cloud.google.com/)
2. 创建 OAuth 2.0 客户端 ID
3. 在 Supabase → Authentication → Providers → Google
4. 填入 Client ID 和 Client Secret
5. 添加回调 URL: `https://{projectId}.supabase.co/auth/v1/callback`

### Q5: 如何创建管理员账号？
**A**: 邮箱包含 "admin" 即可

```typescript
// 注册时使用 admin 邮箱
email: "admin@test.com"
password: "admin123456"

// 系统会自动识别为管理员
if (user.email?.includes('admin')) {
  // 显示管理面板
}
```

### Q6: API 请求报 401 Unauthorized 怎么办？
**A**: 检查以下项目：

1. ✅ Token 是否存在？
   ```typescript
   console.log('Token:', accessToken);
   ```

2. ✅ Token 是否有效？
   ```typescript
   const { data, error } = await supabase.auth.getUser(accessToken);
   console.log('User:', data.user);
   ```

3. ✅ 请求头格式是否正确？
   ```typescript
   // 正确格式
   'Authorization': `Bearer ${accessToken}`
   
   // 错误格式
   'Authorization': accessToken  // ❌ 缺少 'Bearer '
   ```

### Q7: 如何重置用户密码？
**A**: 使用 Supabase Auth 的密码重置功能

```typescript
const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
  redirectTo: `${window.location.origin}/reset-password`,
});
```

需要在 Supabase Dashboard 配置：
- Email Templates → Reset Password
- 自定义邮件模板

### Q8: KV Store 的数据结构是什么？
**A**: 键值对存储，使用前缀区分不同类型

```typescript
// 用户资料
user:{userId}:profile
// 示例: user:abc123:profile

// 占卜历史
user:{userId}:history:{timestamp}
// 示例: user:abc123:history:1704067200000

// 充值记录
user:{userId}:transaction:{timestamp}

// 每日抽卡
user:{userId}:daily:{date}
// 示例: user:abc123:daily:2024-01-01

// 管理员数据
admin:case:{timestamp}
admin:knowledge:{cardId}:{r/u}:{timestamp}
admin:prompt:{timestamp}
```

### Q9: 如何增加用户初始积分？
**A**: 修改注册接口的初始值

📁 `/supabase/functions/server/index.tsx`

```typescript
await kv.set(`user:${data.user.id}:profile`, {
  id: data.user.id,
  email,
  name,
  points: 100,  // 👈 修改这里
  createdAt: new Date().toISOString()
});
```

### Q10: 积分消耗规则是什么？
**A**: 
- 注册赠送: **100 积分**
- 占卜消耗: **10 积分/次**
- 每日抽卡: **免费** (每日限一次)
- 充值套餐: 
  - Basic: 100 积分 ($9.99)
  - Standard: 300 积分 ($24.99)
  - Premium: 600+50 积分 ($49.99)
  - Ultimate: 1200+200 积分 ($89.99)

---

## 安全建议

### 生产环境清单

#### 1. Token 管理
- ✅ 使用 HTTPS (防止中间人攻击)
- ✅ 实现 Token 自动刷新
- ✅ 敏感操作要求重新验证
- ❌ 不要在 URL 中传递 Token
- ❌ 不要在控制台打印完整 Token

#### 2. 密码策略
- ✅ 最小 8 位字符
- ✅ 至少包含一个数字和字母
- ✅ 限制登录尝试次数 (防暴力破解)
- ✅ 使用密码强度提示

#### 3. API 安全
- ✅ 添加请求频率限制 (Rate Limiting)
- ✅ 启用 CORS 白名单
- ✅ 记录可疑请求日志
- ✅ 实现 IP 黑名单

#### 4. 数据保护
- ✅ 敏感数据加密存储
- ✅ 定期备份用户数据
- ✅ 实现 GDPR 合规 (欧洲用户)
- ✅ 提供数据导出功能

#### 5. 管理员权限
- ✅ 使用更安全的管理员验证 (不仅是邮箱判断)
- ✅ 记录管理员操作日志
- ✅ 实现多因素认证 (MFA)
- ✅ 定期审计权限

---

## 开发调试技巧

### 查看当前 Session
```typescript
const { data } = await supabase.auth.getSession();
console.log('Current Session:', data.session);
```

### 监听认证状态变化
```typescript
supabase.auth.onAuthStateChange((event, session) => {
  console.log('Auth Event:', event);
  console.log('Session:', session);
});
```

### 强制刷新 Token
```typescript
const { data, error } = await supabase.auth.refreshSession();
console.log('New Token:', data.session?.access_token);
```

### 清除所有认证数据
```typescript
await supabase.auth.signOut();
localStorage.clear();
window.location.reload();
```

---

## 总结

### 核心流程
1. **注册**: 邮箱密码 → Supabase Auth → KV Store 初始化
2. **登录**: 验证凭证 → 获取 Token → 保存到 localStorage
3. **认证**: 请求携带 Token → 后端验证 → 返回数据
4. **权限**: 邮箱判断 → 显示管理面板 → Admin API 访问

### 技术亮点
- ✅ 使用 Supabase Auth 简化认证流程
- ✅ 支持邮箱密码 + OAuth 社交登录
- ✅ KV Store 灵活存储用户数据
- ✅ Token-based 无状态认证
- ✅ 前后端分离架构

### 下一步优化
1. 接入真实支付网关 (Stripe/PayPal)
2. 实现邮箱验证流程
3. 添加密码重置功能
4. 集成 AI API (OpenAI/Anthropic) 优化占卜结果
5. 实现更安全的管理员验证机制
6. 添加请求日志和监控
7. 实现多语言邮件模板

---

**文档版本**: v1.0  
**最后更新**: 2024-12-17  
**维护者**: Zi Wei Divination Team
