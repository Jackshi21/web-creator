const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(__dirname)); // 服务静态文件

// 工作目录（默认为用户主目录）
const WORK_DIR = process.cwd();

// 文件类型检测
function getLanguage(filename) {
    const ext = path.extname(filename).toLowerCase();
    const langMap = {
        '.js': 'javascript',
        '.jsx': 'javascript',
        '.ts': 'typescript',
        '.tsx': 'typescript',
        '.html': 'html',
        '.htm': 'html',
        '.css': 'css',
        '.scss': 'scss',
        '.json': 'json',
        '.md': 'markdown',
        '.py': 'python',
        '.java': 'java',
        '.c': 'c',
        '.cpp': 'cpp',
        '.go': 'go',
        '.rs': 'rust',
        '.php': 'php',
        '.rb': 'ruby',
        '.sh': 'shell',
        '.bat': 'batch',
        '.xml': 'xml',
        '.yaml': 'yaml',
        '.yml': 'yaml',
        '.sql': 'sql'
    };
    return langMap[ext] || 'plaintext';
}

// API: 获取文件树
app.get('/api/files', async (req, res) => {
    try {
        const dirPath = req.query.path || WORK_DIR;
        await readDirectory(dirPath, res);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

async function readDirectory(dirPath, res, isSub = false) {
    try {
        const items = await fs.readdir(dirPath, { withFileTypes: true });
        const result = {};

        for (const item of items) {
            const fullPath = path.join(dirPath, item.name);

            // 跳过隐藏文件和 node_modules
            if (item.name.startsWith('.') || item.name === 'node_modules' || item.name === 'claude-ide-backend') {
                continue;
            }

            if (item.isDirectory()) {
                result[item.name] = {
                    type: 'folder',
                    children: {}
                };
                // 递归读取子目录（最多两层）
                const subPath = path.join(dirPath, item.name);
                try {
                    const subItems = await fs.readdir(subPath, { withFileTypes: true });
                    for (const subItem of subItems) {
                        if (subItem.name.startsWith('.') || subItem.name === 'node_modules') continue;
                        const subFullPath = path.join(subPath, subItem.name);
                        if (subItem.isDirectory()) {
                            result[item.name].children[subItem.name] = {
                                type: 'folder',
                                children: {}
                            };
                        } else {
                            result[item.name].children[subItem.name] = {
                                type: 'file',
                                language: getLanguage(subItem.name)
                            };
                        }
                    }
                } catch (err) {
                    // 忽略无法访问的子目录
                }
            } else {
                result[item.name] = {
                    type: 'file',
                    language: getLanguage(item.name)
                };
            }
        }

        if (isSub) {
            return result;
        } else {
            res.json(result);
        }
    } catch (error) {
        if (!isSub) {
            res.status(500).json({ error: error.message });
        } else {
            throw error;
        }
    }
}

// API: 获取文件内容
app.get('/api/file/content', async (req, res) => {
    try {
        const filePath = req.query.path;
        if (!filePath) {
            return res.status(400).json({ error: '文件路径不能为空' });
        }

        // 安全检查：确保路径在工作目录内
        const resolvedPath = path.resolve(filePath);
        if (!resolvedPath.startsWith(path.resolve(WORK_DIR)) && !resolvedPath.startsWith('C:\\Users\\Administrator')) {
            return res.status(403).json({ error: '无权访问该路径' });
        }

        const content = await fs.readFile(filePath, 'utf-8');
        const language = getLanguage(filePath);

        res.json({
            content,
            language,
            path: filePath
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API: 保存文件
app.post('/api/file/save', async (req, res) => {
    try {
        const { path: filePath, content } = req.body;

        if (!filePath || content === undefined) {
            return res.status(400).json({ error: '文件路径和内容不能为空' });
        }

        // 安全检查
        const resolvedPath = path.resolve(filePath);
        if (!resolvedPath.startsWith(path.resolve(WORK_DIR)) && !resolvedPath.startsWith('C:\\Users\\Administrator')) {
            return res.status(403).json({ error: '无权访问该路径' });
        }

        // 确保目录存在
        const dir = path.dirname(filePath);
        await fs.mkdir(dir, { recursive: true });

        // 写入文件
        await fs.writeFile(filePath, content, 'utf-8');

        res.json({ success: true, message: '文件保存成功' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API: 创建新文件
app.post('/api/file/create', async (req, res) => {
    try {
        const { path: filePath, content = '' } = req.body;

        if (!filePath) {
            return res.status(400).json({ error: '文件路径不能为空' });
        }

        // 安全检查
        const resolvedPath = path.resolve(filePath);
        if (!resolvedPath.startsWith(path.resolve(WORK_DIR)) && !resolvedPath.startsWith('C:\\Users\\Administrator')) {
            return res.status(403).json({ error: '无权访问该路径' });
        }

        // 确保目录存在
        const dir = path.dirname(filePath);
        await fs.mkdir(dir, { recursive: true });

        // 检查文件是否已存在
        try {
            await fs.access(filePath);
            return res.status(400).json({ error: '文件已存在' });
        } catch {
            // 文件不存在，可以创建
        }

        // 创建文件
        await fs.writeFile(filePath, content, 'utf-8');

        res.json({ success: true, message: '文件创建成功' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API: 创建文件夹
app.post('/api/folder/create', async (req, res) => {
    try {
        const { path: folderPath } = req.body;

        if (!folderPath) {
            return res.status(400).json({ error: '文件夹路径不能为空' });
        }

        // 安全检查
        const resolvedPath = path.resolve(folderPath);
        if (!resolvedPath.startsWith(path.resolve(WORK_DIR)) && !resolvedPath.startsWith('C:\\Users\\Administrator')) {
            return res.status(403).json({ error: '无权访问该路径' });
        }

        // 创建文件夹
        await fs.mkdir(folderPath, { recursive: true });

        res.json({ success: true, message: '文件夹创建成功' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API: 删除文件
app.delete('/api/file/delete', async (req, res) => {
    try {
        const filePath = req.query.path;

        if (!filePath) {
            return res.status(400).json({ error: '文件路径不能为空' });
        }

        // 安全检查
        const resolvedPath = path.resolve(filePath);
        if (!resolvedPath.startsWith(path.resolve(WORK_DIR)) && !resolvedPath.startsWith('C:\\Users\\Administrator')) {
            return res.status(403).json({ error: '无权访问该路径' });
        }

        // 删除文件
        await fs.unlink(filePath);

        res.json({ success: true, message: '文件删除成功' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API: 执行命令
app.post('/api/command/execute', (req, res) => {
    try {
        const { command, cwd = WORK_DIR } = req.body;

        if (!command) {
            return res.status(400).json({ error: '命令不能为空' });
        }

        // 安全检查：只允许安全的命令
        const dangerousCommands = ['rm -rf', 'del /', 'format', 'shutdown'];
        const isDangerous = dangerousCommands.some(dc => command.toLowerCase().includes(dc));
        if (isDangerous) {
            return res.status(403).json({ error: '危险命令，拒绝执行' });
        }

        // 执行命令
        exec(command, { cwd, timeout: 30000 }, (error, stdout, stderr) => {
            if (error) {
                res.json({
                    success: false,
                    output: stderr || error.message,
                    error: error.message
                });
            } else {
                res.json({
                    success: true,
                    output: stdout || stderr || '命令执行成功'
                });
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API: Claude 聊天
app.post('/api/chat', async (req, res) => {
    try {
        const { message, history = [] } = req.body;

        if (!message) {
            return res.status(400).json({ error: '消息不能为空' });
        }

        // 检查是否配置了 API 密钥
        const apiKey = process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN;
        if (!apiKey || apiKey === 'your_api_key_here') {
            // 没有配置 API 密钥，返回演示响应
            let response = '';
            if (message.includes('你好') || message.includes('hi')) {
                response = '你好！很高兴见到你。要启用完整的 AI 功能，请在后端配置 Claude API 密钥。\n\n请参考：https://console.anthropic.com/settings/keys';
            } else {
                response = '我收到了你的消息。要启用完整的 AI 功能，请在后端配置 Claude API 密钥。\n\n这是一个演示响应。';
            }
            return res.json({ response, isDemo: true });
        }

        // 配置 Anthropic 客户端
        const anthropic = new Anthropic({
            apiKey: apiKey,
            baseURL: process.env.ANTHROPIC_BASE_URL || undefined,
        });

        // 转换历史记录格式
        const messages = history.map(item => ({
            role: item.role === 'user' ? 'user' : 'assistant',
            content: item.content
        }));

        // 添加当前消息
        messages.push({
            role: 'user',
            content: message
        });

        // 添加系统提示
        const systemPrompt = `你是一个帮助程序员开发代码的AI助手。你精通多种编程语言，可以帮助用户编写代码、调试问题、解释概念等。
请用简洁、专业的方式回答问题。如果用户提供代码，请仔细分析并给出建议。`;

        // 调用 Claude API
        const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514';

        const startTime = Date.now();
        const stream = await anthropic.messages.create({
            model: model,
            max_tokens: 4096,
            system: systemPrompt,
            messages: messages,
        });
        const endTime = Date.now();

        // 提取响应文本
        let response = '';
        if (stream.content && stream.content.length > 0) {
            response = stream.content
                .filter(block => block.type === 'text')
                .map(block => block.text)
                .join('\n');
        }

        res.json({
            response,
            model: model,
            usage: stream.usage,
            responseTime: endTime - startTime
        });

    } catch (error) {
        console.error('Claude API 调用失败:', error);
        res.status(500).json({
            error: 'AI 助手调用失败',
            details: error.message
        });
    }
});

// 静态文件服务：提供前端页面
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'claude-ide.html'));
});

// ========== Git API ==========

// 获取 Git 状态
app.get('/api/git/status', async (req, res) => {
    try {
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);

        // 检查是否是 Git 仓库
        try {
            await execAsync('git rev-parse --git-dir', { cwd: WORK_DIR });
        } catch (error) {
            return res.json({
                isRepo: false,
                error: 'Not a git repository'
            });
        }

        // 获取当前分支
        const branchResult = await execAsync('git rev-parse --abbrev-ref HEAD', { cwd: WORK_DIR });
        const currentBranch = branchResult.stdout.trim();

        // 获取文件状态
        const statusResult = await execAsync('git status --porcelain', { cwd: WORK_DIR });
        const statusLines = statusResult.stdout.trim().split('\n').filter(line => line);

        const changes = statusLines.map(line => {
            const statusCode = line.substring(0, 2);
            const filePath = line.substring(3);
            return {
                path: filePath,
                status: statusCode,
                staged: statusCode[0] !== ' ' && statusCode[0] !== '?',
                modified: statusCode[1] !== ' '
            };
        });

        res.json({
            isRepo: true,
            currentBranch,
            changes,
            totalChanges: changes.length
        });
    } catch (error) {
        console.error('Git status error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Git 暂存文件
app.post('/api/git/stage', async (req, res) => {
    try {
        const { files } = req.body;

        if (!Array.isArray(files) || files.length === 0) {
            return res.status(400).json({ error: '请提供要暂存的文件列表' });
        }

        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);

        // 暂存文件
        const filesStr = files.map(f => `"${f}"`).join(' ');
        await execAsync(`git add ${filesStr}`, { cwd: WORK_DIR });

        res.json({ success: true, message: '文件已暂存' });
    } catch (error) {
        console.error('Git stage error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Git 取消暂存文件
app.post('/api/git/unstage', async (req, res) => {
    try {
        const { files } = req.body;

        if (!Array.isArray(files) || files.length === 0) {
            return res.status(400).json({ error: '请提供要取消暂存的文件列表' });
        }

        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);

        // 取消暂存文件
        const filesStr = files.map(f => `"${f}"`).join(' ');
        await execAsync(`git reset ${filesStr}`, { cwd: WORK_DIR });

        res.json({ success: true, message: '文件已取消暂存' });
    } catch (error) {
        console.error('Git unstage error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Git 提交
app.post('/api/git/commit', async (req, res) => {
    try {
        const { message } = req.body;

        if (!message || !message.trim()) {
            return res.status(400).json({ error: '请提供提交信息' });
        }

        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);

        // 提交暂存的更改
        const escapedMessage = message.replace(/"/g, '\\"');
        await execAsync(`git commit -m "${escapedMessage}"`, { cwd: WORK_DIR });

        res.json({ success: true, message: '提交成功' });
    } catch (error) {
        console.error('Git commit error:', error);
        res.status(500).json({ error: error.message || '提交失败' });
    }
});

// Git 推送
app.post('/api/git/push', async (req, res) => {
    try {
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);

        // 推送到远程仓库
        await execAsync('git push', { cwd: WORK_DIR, timeout: 30000 });

        res.json({ success: true, message: '推送成功' });
    } catch (error) {
        console.error('Git push error:', error);
        res.status(500).json({ error: error.message || '推送失败' });
    }
});

// Git 获取分支列表
app.get('/api/git/branches', async (req, res) => {
    try {
        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);

        // 获取当前分支
        const currentResult = await execAsync('git rev-parse --abbrev-ref HEAD', { cwd: WORK_DIR });
        const currentBranch = currentResult.stdout.trim();

        // 获取所有分支
        const branchesResult = await execAsync('git branch -a', { cwd: WORK_DIR });
        const branchLines = branchesResult.stdout.trim().split('\n');

        const branches = branchLines.map(line => {
            const isCurrent = line.startsWith('*');
            const name = line.replace(/^\*\s*/, '').trim();
            const isLocal = !name.startsWith('remotes/');
            const shortName = name.replace('remotes/', '').replace(/\/.*$/, '');

            return {
                name: shortName,
                fullName: name,
                isCurrent,
                isLocal
            };
        });

        res.json({ currentBranch, branches });
    } catch (error) {
        console.error('Git branches error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Git 切换分支
app.post('/api/git/checkout', async (req, res) => {
    try {
        const { branch } = req.body;

        if (!branch) {
            return res.status(400).json({ error: '请提供分支名称' });
        }

        const { exec } = require('child_process');
        const { promisify } = require('util');
        const execAsync = promisify(exec);

        // 切换分支
        await execAsync(`git checkout "${branch}"`, { cwd: WORK_DIR });

        res.json({ success: true, message: `已切换到分支 ${branch}` });
    } catch (error) {
        console.error('Git checkout error:', error);
        res.status(500).json({ error: error.message || '切换分支失败' });
    }
});

// 启动服务器
app.listen(PORT, () => {
    console.log(`\n🚀 Claude IDE 服务器已启动！`);
    console.log(`📁 工作目录: ${WORK_DIR}`);
    console.log(`🌐 服务器地址: http://localhost:${PORT}`);
    console.log(`🔑 API Key: ${process.env.ANTHROPIC_API_KEY ? '已设置' : '未设置'}`);
    console.log(`🔗 Base URL: ${process.env.ANTHROPIC_BASE_URL || '默认'}`);
    console.log(`\n按 Ctrl+C 停止服务器\n`);
});

// 优雅关闭
process.on('SIGINT', () => {
    console.log('\n👋 服务器已停止');
    process.exit(0);
});
