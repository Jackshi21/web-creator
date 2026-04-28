# Claude API 配置指南

## 📝 获取 API 密钥

1. 访问 Anthropic 控制台：https://console.anthropic.com/
2. 注册或登录账号
3. 进入 Settings -> API Keys
4. 点击 "Create Key" 创建新的 API 密钥
5. 复制密钥（只会显示一次，请妥善保管）

## ⚙️ 配置步骤

### 方法 1：使用 .env 文件（推荐）

1. 在 `claude-ide-backend` 目录下，复制 `.env.example` 为 `.env`
2. 编辑 `.env` 文件，将你的 API 密钥填入：

```bash
ANTHROPIC_API_KEY=sk-ant-api03-你的密钥
ANTHROPIC_MODEL=claude-sonnet-4-20250514
PORT=3000
```

### 方法 2：直接设置环境变量

**Windows (CMD):**
```cmd
set ANTHROPIC_API_KEY=sk-ant-api03-你的密钥
```

**Windows (PowerShell):**
```powershell
$env:ANTHROPIC_API_KEY="sk-ant-api03-你的密钥"
```

**Linux/Mac:**
```bash
export ANTHROPIC_API_KEY=sk-ant-api03-你的密钥
```

## 🤖 可用模型

- `claude-opus-4-20250514` - 最强大，适合复杂任务
- `claude-sonnet-4-20250514` - 平衡性能和速度（推荐）
- `claude-haiku-4-20250514` - 最快速，适合简单任务

## 🚀 启动服务器

配置完成后，重启服务器：

```bash
cd claude-ide-backend
npm start
```

## ✅ 验证配置

1. 打开浏览器访问 `http://localhost:3000`
2. 在右侧聊天窗口发送消息
3. 如果看到真实的 AI 回复，说明配置成功！

## 💰 费用说明

- Claude API 按使用量计费
- 查看 pricing：https://www.anthropic.com/pricing
- 建议设置使用限制避免意外扣费

## 🔒 安全提示

- **不要**将 `.env` 文件提交到 Git
- **不要**在代码中硬编码 API 密钥
- **定期**轮换 API 密钥

## ❓ 常见问题

**Q: 提示 "API 密钥未配置"**
A: 检查 `.env` 文件是否在正确的目录，并且密钥已正确填写

**Q: 提示 "401 Unauthorized"**
A: API 密钥无效或已过期，请重新生成

**Q: 响应很慢**
A: Claude API 需要一定时间处理，属于正常现象。可以尝试切换到 Haiku 模型获得更快响应
