// 快速打开文件功能

// 存储最近打开的文件
let recentFiles = [];
const MAX_RECENT_FILES = 10;

// 记录文件打开
function recordRecentFile(path) {
    // 移除已存在的记录
    recentFiles = recentFiles.filter(f => f !== path);
    // 添加到开头
    recentFiles.unshift(path);
    // 限制数量
    if (recentFiles.length > MAX_RECENT_FILES) {
        recentFiles = recentFiles.slice(0, MAX_RECENT_FILES);
    }
    // 保存到 localStorage
    localStorage.setItem('claude-ide-recent-files', JSON.stringify(recentFiles));
}

// 加载最近打开的文件
function loadRecentFiles() {
    try {
        const saved = localStorage.getItem('claude-ide-recent-files');
        if (saved) {
            recentFiles = JSON.parse(saved);
        }
    } catch (error) {
        console.error('加载最近文件失败:', error);
        recentFiles = [];
    }
}

// 初始化快速打开功能
function initQuickOpen() {
    loadRecentFiles();

    // 快捷键 Ctrl+P
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
            e.preventDefault();
            showQuickOpenPanel();
        }
    });
}

// 显示快速打开面板
function showQuickOpenPanel() {
    // 创建面板
    const panel = document.createElement('div');
    panel.id = 'quickOpenPanel';
    panel.className = 'quick-open-panel';
    panel.innerHTML = `
        <div class="quick-open-overlay" onclick="closeQuickOpenPanel()"></div>
        <div class="quick-open-container">
            <div class="quick-open-header">
                <i class="fa fa-search"></i>
                <input
                    type="text"
                    id="quickOpenInput"
                    class="quick-open-input"
                    placeholder="输入文件名搜索... (↑↓ 选择, Enter 打开, Esc 关闭)"
                    autofocus
                    oninput="filterQuickOpenFiles(this.value)"
                    onkeydown="handleQuickOpenKeydown(event)"
                >
                <button onclick="closeQuickOpenPanel()" class="quick-open-close">
                    <i class="fa fa-times"></i>
                </button>
            </div>
            <div class="quick-open-results" id="quickOpenResults">
                <!-- 文件列表将在这里渲染 -->
            </div>
            <div class="quick-open-footer">
                <span class="text-xs text-gray-400">
                    <span class="mr-3"><kbd class="bg-gray-700 px-1 rounded">↑↓</kbd> 导航</span>
                <span class="mr-3"><kbd class="bg-gray-700 px-1 rounded">Enter</kbd> 打开</span>
                    <span><kbd class="bg-gray-700 px-1 rounded">Esc</kbd> 关闭</span>
                </span>
            </div>
        </div>
    `;

    document.body.appendChild(panel);

    // 加载文件列表
    loadFileListForQuickOpen();
    filterQuickOpenFiles('');

    // 聚焦输入框
    setTimeout(() => {
        document.getElementById('quickOpenInput').focus();
    }, 100);
}

// 关闭快速打开面板
function closeQuickOpenPanel() {
    const panel = document.getElementById('quickOpenPanel');
    if (panel) {
        panel.remove();
    }
}

// 加载文件列表
async function loadFileListForQuickOpen() {
    try {
        // 从服务器获取文件列表
        const response = await fetch(`${API_BASE}/files`);
        const data = await response.json();

        if (data.error) {
            throw new Error(data.error);
        }

        // 扁平化文件树
        window.quickOpenFileList = flattenFileTree(data);
    } catch (error) {
        console.error('加载文件列表失败:', error);
        window.quickOpenFileList = [];
    }
}

// 扁平化文件树
function flattenFileTree(tree, prefix = '') {
    let files = [];

    for (const [name, item] of Object.entries(tree)) {
        if (item.type === 'folder') {
            const folderPrefix = prefix ? `${prefix}/${name}` : name;
            files = files.concat(flattenFileTree(item.children, folderPrefix));
        } else {
            const fullPath = prefix ? `${prefix}/${name}` : name;
            files.push({
                name: name,
                path: fullPath,
                displayName: fullPath.replace(/\//g, '\\')
            });
        }
    }

    return files;
}

// 过滤文件
function filterQuickOpenFiles(query) {
    const resultsContainer = document.getElementById('quickOpenResults');
    if (!resultsContainer) return;

    const queryLower = query.toLowerCase();
    let filteredFiles = [];

    if (!query) {
        // 没有查询时，显示最近打开的文件 + 常用文件
        filteredFiles = [
            ...recentFiles.map(path => ({
                name: path.split(/[/\\]/).pop(),
                path: path,
                displayName: path.replace(/\//g, '\\'),
                isRecent: true
            }))
        ];

        // 添加其他文件（排除已在最近文件中的）
        if (window.quickOpenFileList) {
            const recentSet = new Set(recentFiles);
            window.quickOpenFileList.forEach(file => {
                if (!recentSet.has(file.path)) {
                    filteredFiles.push(file);
                }
            });
        }
    } else {
        // 模糊搜索
        if (window.quickOpenFileList) {
            filteredFiles = window.quickOpenFileList.filter(file => {
                return file.name.toLowerCase().includes(queryLower) ||
                       file.displayName.toLowerCase().includes(queryLower);
            }).map(file => ({ ...file, isRecent: recentFiles.includes(file.path) }));
        }
    }

    // 限制显示数量
    const maxResults = 10;
    filteredFiles = filteredFiles.slice(0, maxResults);

    // 渲染结果
    renderQuickOpenResults(filteredFiles);
}

// 渲染快速打开结果
function renderQuickOpenResults(files) {
    const resultsContainer = document.getElementById('quickOpenResults');
    if (!resultsContainer) return;

    if (files.length === 0) {
        resultsContainer.innerHTML = `
            <div class="quick-open-empty">
                <i class="fa fa-file-o text-gray-500 text-2xl mb-2"></i>
                <p class="text-sm text-gray-400">未找到匹配的文件</p>
            </div>
        `;
        return;
    }

    resultsContainer.innerHTML = files.map((file, index) => `
        <div
            class="quick-open-item ${index === 0 ? 'selected' : ''}"
            onclick="openQuickOpenFile('${file.path.replace(/\\/g, '\\\\')}')"
            data-index="${index}"
            onmouseenter="selectQuickOpenItem(${index})"
        >
            <i class="fa ${getFileIconForQuickOpen(file.name)} mr-2"></i>
            <span class="quick-open-name">${escapeHtml(file.name)}</span>
            <span class="quick-open-path text-gray-400 text-xs ml-2">${escapeHtml(file.displayName)}</span>
            ${file.isRecent ? '<span class="quick-open-recent">最近</span>' : ''}
        </div>
    `).join('');

    // 保存当前选中的索引
    window.currentQuickOpenIndex = 0;
}

// 处理快速打开的键盘事件
function handleQuickOpenKeydown(event) {
    const items = document.querySelectorAll('.quick-open-item');

    switch (event.key) {
        case 'ArrowDown':
            event.preventDefault();
            window.currentQuickOpenIndex = Math.min(window.currentQuickOpenIndex + 1, items.length - 1);
            updateQuickOpenSelection();
            break;

        case 'ArrowUp':
            event.preventDefault();
            window.currentQuickOpenIndex = Math.max(window.currentQuickOpenIndex - 1, 0);
            updateQuickOpenSelection();
            break;

        case 'Enter':
            event.preventDefault();
            const selectedItem = items[window.currentQuickOpenIndex];
            if (selectedItem) {
                selectedItem.click();
            }
            break;

        case 'Escape':
            event.preventDefault();
            closeQuickOpenPanel();
            break;
    }
}

// 更新选中状态
function updateQuickOpenSelection() {
    const items = document.querySelectorAll('.quick-open-item');
    items.forEach((item, index) => {
        if (index === window.currentQuickOpenIndex) {
            item.classList.add('selected');
            item.scrollIntoView({ block: 'nearest' });
        } else {
            item.classList.remove('selected');
        }
    });
}

// 选中某个项
function selectQuickOpenItem(index) {
    window.currentQuickOpenIndex = index;
    updateQuickOpenSelection();
}

// 打开快速打开的文件
async function openQuickOpenFile(path) {
    closeQuickOpenPanel();
    await openFile(path);
    recordRecentFile(path);
}

// 获取文件图标
function getFileIconForQuickOpen(filename) {
    const ext = filename.split('.').pop();
    const icons = {
        'js': 'fa-file-text-o text-yellow-400',
        'jsx': 'fa-file-text-o text-yellow-400',
        'ts': 'fa-file-text-o text-blue-400',
        'tsx': 'fa-file-text-o text-blue-400',
        'html': 'fa-file-code-o text-orange-400',
        'css': 'fa-file-code-o text-blue-400',
        'json': 'fa-file-code-o text-green-400',
        'md': 'fa-file-text-o text-gray-400',
        'py': 'fa-file-text-o text-blue-300',
        'default': 'fa-file-o text-gray-400'
    };
    return icons[ext] || icons['default'];
}
