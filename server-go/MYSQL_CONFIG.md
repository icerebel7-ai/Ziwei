# MySQL 数据库配置说明

## MySQL 连接字符串格式

```
用户名:密码@tcp(主机:端口)/数据库名?参数
```

## 详细说明

### 完整示例
```env
DATABASE_URL=root:mypassword@tcp(localhost:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

### 参数解释

1. **用户名** (`root`)
   - MySQL 数据库用户名
   - 默认用户：`root`
   - 可以是你创建的其他用户

2. **密码** (`mypassword`)
   - 对应用户的密码
   - ⚠️ 必须替换成你的实际密码

3. **主机** (`localhost`)
   - 数据库服务器地址
   - `localhost` 或 `127.0.0.1` - 本地
   - 远程服务器使用 IP 或域名

4. **端口** (`3306`)
   - MySQL 默认端口
   - 通常不需要修改

5. **数据库名** (`ziwei_db`)
   - 要连接的数据库名称
   - 需要提前创建

6. **参数**
   - `charset=utf8mb4` - 使用 UTF-8 字符集（支持 emoji）
   - `parseTime=True` - 自动解析时间类型
   - `loc=Local` - 使用本地时区

## 配置步骤

### 1. 安装 MySQL

**Windows:**
- 下载：https://dev.mysql.com/downloads/mysql/
- 或使用 XAMPP/WAMP

**Mac:**
```bash
brew install mysql
brew services start mysql
```

**Linux (Ubuntu):**
```bash
sudo apt update
sudo apt install mysql-server
sudo systemctl start mysql
```

### 2. 登录 MySQL

```bash
mysql -u root -p
```

### 3. 创建数据库

```sql
CREATE DATABASE ziwei_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 4. 创建用户（可选，推荐）

```sql
-- 创建新用户
CREATE USER 'ziwei_user'@'localhost' IDENTIFIED BY 'your_password';

-- 授予权限
GRANT ALL PRIVILEGES ON ziwei_db.* TO 'ziwei_user'@'localhost';

-- 刷新权限
FLUSH PRIVILEGES;
```

### 5. 配置 .env 文件

**使用 root 用户：**
```env
DATABASE_URL=root:你的root密码@tcp(localhost:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

**使用自定义用户：**
```env
DATABASE_URL=ziwei_user:your_password@tcp(localhost:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

## 常见配置示例

### 本地开发（默认端口）
```env
DATABASE_URL=root:123456@tcp(localhost:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

### 本地开发（自定义端口）
```env
DATABASE_URL=root:123456@tcp(localhost:3307)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

### 远程服务器
```env
DATABASE_URL=admin:password123@tcp(192.168.1.100:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

### 使用域名
```env
DATABASE_URL=user:pass@tcp(db.example.com:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

### 云数据库（如阿里云 RDS）
```env
DATABASE_URL=username:password@tcp(rm-xxxxx.mysql.rds.aliyuncs.com:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

## 测试连接

创建 `.env` 文件后，运行服务器测试连接：

```bash
cd server-go
go run main.go
```

如果连接成功，你会看到：
```
Database connection established successfully
Database migration completed successfully
Server starting on http://localhost:8080
```

## 常见问题

### 问题 1：密码中包含特殊字符

如果密码包含 `@`, `:`, `/` 等特殊字符，需要 URL 编码：

| 字符 | 编码 |
|------|------|
| @    | %40  |
| :    | %3A  |
| /    | %2F  |
| ?    | %3F  |
| #    | %23  |
| &    | %26  |

例如密码是 `pass@123`，应写成：
```env
DATABASE_URL=root:pass%40123@tcp(localhost:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

### 问题 2：连接被拒绝

检查 MySQL 服务是否运行：

**Windows:**
```bash
# 检查服务状态
net start | findstr MySQL

# 启动服务
net start MySQL
```

**Mac/Linux:**
```bash
# 检查状态
sudo systemctl status mysql

# 启动服务
sudo systemctl start mysql
```

### 问题 3：Access denied

- 检查用户名和密码是否正确
- 确认用户有访问该数据库的权限
- 尝试在命令行登录测试：
  ```bash
  mysql -u root -p ziwei_db
  ```

### 问题 4：数据库不存在

确保先创建数据库：
```sql
CREATE DATABASE ziwei_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## 安全建议

### 开发环境
```env
DATABASE_URL=root:simple_password@tcp(localhost:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

### 生产环境
1. **不要使用 root 用户**
2. **创建专用用户**
3. **使用强密码**
4. **限制访问权限**
5. **使用环境变量，不要提交 .env 到 Git**

```sql
-- 生产环境用户配置示例
CREATE USER 'ziwei_prod'@'%' IDENTIFIED BY 'ComplexPassword123!@#';
GRANT SELECT, INSERT, UPDATE, DELETE ON ziwei_db.* TO 'ziwei_prod'@'%';
FLUSH PRIVILEGES;
```

```env
DATABASE_URL=ziwei_prod:ComplexPassword123!@#@tcp(your-server.com:3306)/ziwei_db?charset=utf8mb4&parseTime=True&loc=Local
```

## 从 PostgreSQL 迁移

如果你之前使用 PostgreSQL，主要区别：

| PostgreSQL | MySQL |
|------------|-------|
| `postgres://user:pass@host:5432/db` | `user:pass@tcp(host:3306)/db` |
| 默认端口 5432 | 默认端口 3306 |
| `?sslmode=disable` | `?charset=utf8mb4&parseTime=True` |

数据迁移：
1. 从 PostgreSQL 导出数据
2. 转换 SQL 语法（如需要）
3. 导入到 MySQL

## 更多帮助

- MySQL 官方文档：https://dev.mysql.com/doc/
- GORM MySQL 驱动：https://gorm.io/docs/connecting_to_the_database.html#MySQL
