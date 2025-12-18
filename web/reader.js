(function() {
    const vscode = acquireVsCodeApi();

    let chapters = [];
    let currentChapter = 0;
    let fontSize = 16;
    let theme = 'dark';
    let currentFilePath = '';

    // 初始化
    document.addEventListener('DOMContentLoaded', () => {
        setupEventListeners();
        vscode.postMessage({ type: 'ready' });

        // 从配置中恢复设置
        loadSettings();

        // 监听页面卸载事件，保存进度
        window.addEventListener('beforeunload', () => {
            if (currentFilePath) {
                const scrollPosition = document.getElementById('content')?.scrollTop || 0;
                saveProgressToStorage(currentFilePath, currentChapter, scrollPosition);
            }
        });
    });

    // 监听来自扩展的消息
    window.addEventListener('message', event => {
        const message = event.data;

        switch (message.type) {
            case 'loadContent':
                // 使用文件路径作为唯一标识符，如果没有则使用标题作为后备
                currentFilePath = message.filePath || message.title;
                loadContent(message.content, message.chapters, message.title);
                // 自动从 localStorage 加载进度
                const savedProgress = loadProgressFromStorage(currentFilePath);
                if (savedProgress) {
                    // 确保章节索引在有效范围内
                    const savedChapterIndex = savedProgress.chapterIndex || 0;
                    currentChapter = Math.max(0, Math.min(savedChapterIndex, message.chapters.length - 1));
                    // 加载对应的章节内容
                    loadChapter(currentChapter);
                    setTimeout(() => {
                        scrollToPosition(savedProgress.scrollPosition || 0);
                    }, 500);
                } else {
                    // 如果没有保存的进度，从第一章开始
                    currentChapter = 0;
                    loadChapter(0);
                }
                break;
            case 'loadProgress':
                if (message.data) {
                    currentChapter = message.data.chapterIndex || 0;
                    setTimeout(() => {
                        scrollToPosition(message.data.scrollPosition || 0);
                    }, 100);
                }
                break;
        }
    });

    function setupEventListeners() {
        // 侧边栏切换
        document.getElementById('toggleSidebar').addEventListener('click', () => {
            const sidebar = document.getElementById('sidebar');
            const wasCollapsed = sidebar.classList.contains('collapsed');
            sidebar.classList.toggle('collapsed');

            // 如果是展开目录，滚动到当前章节
            if (wasCollapsed && chapters.length > 0) {
                setTimeout(() => {
                    const currentChapterItem = document.querySelectorAll('#chapterList li')[currentChapter];
                    if (currentChapterItem) {
                        // 计算目标滚动位置，让当前章节显示在目录中间
                        const sidebarHeight = sidebar.clientHeight;
                        const itemTop = currentChapterItem.offsetTop;
                        const itemHeight = currentChapterItem.offsetHeight;
                        const targetScroll = itemTop - (sidebarHeight / 2) + (itemHeight / 2);

                        sidebar.scrollTop = Math.max(0, targetScroll);
                    }
                }, 100); // 等待目录展开动画完成
            }
        });

        // 主题切换
        document.getElementById('themeToggle').addEventListener('click', () => {
            theme = theme === 'light' ? 'dark' : theme === 'dark' ? 'sepia' : 'light';
            applyTheme();
        });

        // 字体大小调整
        document.getElementById('fontSizeIncrease').addEventListener('click', () => {
            fontSize = Math.min(fontSize + 2, 32);
            applyFontSize();
        });

        document.getElementById('fontSizeDecrease').addEventListener('click', () => {
            fontSize = Math.max(fontSize - 2, 12);
            applyFontSize();
        });

        // 章节导航
        document.getElementById('prevChapter').addEventListener('click', () => {
            if (currentChapter > 0) {
                // 保存当前进度
                saveProgressToStorage(currentFilePath, currentChapter, document.getElementById('content').scrollTop);
                currentChapter--;
                loadChapter(currentChapter);
            }
        });

        document.getElementById('nextChapter').addEventListener('click', () => {
            if (currentChapter < chapters.length - 1) {
                // 保存当前进度
                saveProgressToStorage(currentFilePath, currentChapter, document.getElementById('content').scrollTop);
                currentChapter++;
                loadChapter(currentChapter);
            }
        });

        // 监听滚动事件以保存进度
        document.getElementById('content').addEventListener('scroll', debounce(() => {
            const scrollPosition = document.getElementById('content').scrollTop;
            // 保存到 localStorage
            saveProgressToStorage(currentFilePath, currentChapter, scrollPosition);
        }, 1000));

        // 添加 Ctrl+滚轮调整字体大小
        document.getElementById('content').addEventListener('wheel', (e) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault(); // 阻止默认缩放行为

                if (e.deltaY < 0) {
                    // 向上滚动，增大字体
                    fontSize = Math.min(fontSize + 1, 32);
                } else {
                    // 向下滚动，减小字体
                    fontSize = Math.max(fontSize - 1, 12);
                }

                applyFontSize();
            }
        }, { passive: false }); // 使用 passive: false 以便能够 preventDefault
    }

    function loadContent(content, chapterList, title) {
        chapters = chapterList;
        document.getElementById('bookTitle').textContent = title;

        // 默认隐藏侧边栏
        const sidebar = document.getElementById('sidebar');
        sidebar.classList.add('collapsed');

        // 生成章节列表
        const chapterListEl = document.getElementById('chapterList');
        chapterListEl.innerHTML = '';

        chapters.forEach((chapter, index) => {
            const li = document.createElement('li');
            li.textContent = chapter.title;
            li.addEventListener('click', () => {
                // 保存当前进度
                saveProgressToStorage(currentFilePath, currentChapter, document.getElementById('content').scrollTop);
                currentChapter = index;
                loadChapter(index);
            });
            chapterListEl.appendChild(li);
        });

        // 加载当前章节
        loadChapter(currentChapter);
    }

    function loadChapter(index) {
        if (index < 0 || index >= chapters.length) return;

        currentChapter = index;
        const chapter = chapters[index];

        // 更新内容
        const contentEl = document.getElementById('content');
        contentEl.innerHTML = `
            <h2 class="chapter-title">${chapter.title}</h2>
            <div class="chapter-content">${formatChapterContent(chapter.content)}</div>
        `;

        // 更新章节信息
        updateChapterInfo();

        // 高亮当前章节
        document.querySelectorAll('#chapterList li').forEach((li, i) => {
            li.classList.toggle('active', i === index);
        });

        // 滚动到顶部
        contentEl.scrollTop = 0;
    }

    function formatChapterContent(content) {
        // 将文本内容格式化为段落
        return content
            .split('\n')
            .filter(line => line.trim().length > 0)
            .map(line => `<p>${line.trim()}</p>`)
            .join('');
    }

    function updateChapterInfo() {
        const infoEl = document.getElementById('chapterInfo');
        infoEl.textContent = `${currentChapter + 1} / ${chapters.length} - ${chapters[currentChapter].title}`;

        // 更新按钮状态
        document.getElementById('prevChapter').disabled = currentChapter === 0;
        document.getElementById('nextChapter').disabled = currentChapter === chapters.length - 1;
    }

    function applyTheme() {
        document.body.className = `theme-${theme}`;
        document.getElementById('themeToggle').textContent = theme === 'light' ? '🌙' : theme === 'dark' ? '☀️' : '📖';
    }

    function applyFontSize() {
        document.getElementById('content').style.fontSize = `${fontSize}px`;
        document.getElementById('content').style.lineHeight = fontSize > 20 ? '1.8' : '1.6';
    }

    function scrollToPosition(position) {
        const content = document.getElementById('content');
        content.scrollTop = position;
    }

    function loadSettings() {
        // 这里可以从 VSCode 配置中读取设置
        // 为了简化，暂时使用默认值
        applyTheme();
        applyFontSize();
    }

    // 使用 localStorage 保存进度
    function saveProgressToStorage(fileIdentifier, chapterIndex, scrollPosition) {
        if (!fileIdentifier) return;

        const key = `novel_progress_${fileIdentifier.replace(/[^a-zA-Z0-9]/g, '_')}`;
        const progressData = {
            chapterIndex,
            scrollPosition,
            fileIdentifier,
            timestamp: Date.now()
        };

        localStorage.setItem(key, JSON.stringify(progressData));
        console.log(`进度已保存: 章节 ${chapterIndex + 1}, 位置 ${scrollPosition}`);
    }

    // 从 localStorage 加载进度
    function loadProgressFromStorage(fileIdentifier) {
        if (!fileIdentifier) return null;

        const key = `novel_progress_${fileIdentifier.replace(/[^a-zA-Z0-9]/g, '_')}`;
        const savedData = localStorage.getItem(key);

        if (savedData) {
            try {
                const progress = JSON.parse(savedData);
                console.log(`进度已加载: 章节 ${progress.chapterIndex + 1}, 位置 ${progress.scrollPosition}`);
                return progress;
            } catch (e) {
                console.error('解析进度数据失败:', e);
                return null;
            }
        }

        console.log('没有找到保存的进度');
        return null;
    }

    // 防抖函数
    function debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }
})();