(function() {
    const vscode = acquireVsCodeApi();

    let chapters = [];
    let currentChapter = 0;
    let fontSize = 16;
    let theme = 'dark';
    let currentFilePath = '';
    let isDropdownOpen = false;

    // 初始化
    document.addEventListener('DOMContentLoaded', () => {
        setupEventListeners();
        vscode.postMessage({ type: 'ready' });

        // 添加双击关闭功能
        document.addEventListener('dblclick', () => {
            vscode.postMessage({ type: 'closePanel' });
        });

        // 从配置中恢复设置
        loadSettings();

        // 监听页面卸载事件，保存进度
        window.addEventListener('beforeunload', () => {
            if (currentFilePath) {
                const scrollPosition = document.getElementById('content')?.scrollTop || 0;
                saveProgressToStorage(currentFilePath, currentChapter, scrollPosition);
            }
        });

        // 点击页面其他地方关闭下拉菜单
        document.addEventListener('click', (e) => {
            const dropdown = document.getElementById('chapterDropdown');
            const button = document.getElementById('chapterDropdownButton');

            if (!button.contains(e.target) && !dropdown.contains(e.target)) {
                closeDropdown();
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
        // 下拉菜单按钮
        document.getElementById('chapterDropdownButton').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleDropdown();
        });

        // 搜索框
        document.getElementById('chapterSearch').addEventListener('input', (e) => {
            const searchTerm = e.target.value.toLowerCase();
            filterChapters(searchTerm);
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

    function toggleDropdown() {
        const dropdown = document.getElementById('chapterDropdown');
        isDropdownOpen = !isDropdownOpen;

        if (isDropdownOpen) {
            dropdown.classList.add('show');
            // 滚动到当前章节
            setTimeout(() => {
                const currentItem = document.querySelector(`#chapterListDropdown li[data-index="${currentChapter}"]`);
                if (currentItem) {
                    const container = document.querySelector('.chapter-list-container');
                    const containerHeight = container.clientHeight;
                    const itemTop = currentItem.offsetTop;
                    const itemHeight = currentItem.offsetHeight;
                    const targetScroll = itemTop - (containerHeight / 2) + (itemHeight / 2);

                    container.scrollTop = Math.max(0, targetScroll);
                }
            }, 100);
        } else {
            dropdown.classList.remove('show');
        }
    }

    function closeDropdown() {
        const dropdown = document.getElementById('chapterDropdown');
        dropdown.classList.remove('show');
        isDropdownOpen = false;
    }

    function filterChapters(searchTerm) {
        const items = document.querySelectorAll('#chapterListDropdown li');

        items.forEach(item => {
            const title = item.textContent.toLowerCase();
            if (title.includes(searchTerm)) {
                item.style.display = 'block';
            } else {
                item.style.display = 'none';
            }
        });
    }

    function loadContent(content, chapterList, title) {
        chapters = chapterList;

        // 生成章节列表
        const chapterListEl = document.getElementById('chapterListDropdown');
        chapterListEl.innerHTML = '';

        chapters.forEach((chapter, index) => {
            const li = document.createElement('li');
            li.textContent = chapter.title;
            li.setAttribute('data-index', index);
            li.addEventListener('click', () => {
                // 保存当前进度
                saveProgressToStorage(currentFilePath, currentChapter, document.getElementById('content').scrollTop);
                currentChapter = index;
                loadChapter(index);
                closeDropdown();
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

        // 更新顶部下拉菜单显示的章节标题
        document.getElementById('currentChapterTitle').textContent = chapter.title;

        // 更新内容
        const contentEl = document.getElementById('content');
        contentEl.innerHTML = `
            <div class="chapter-content">${formatChapterContent(chapter.content)}</div>
        `;

        // 更新章节信息
        updateChapterInfo();

        // 更新章节列表中的高亮状态
        updateChapterHighlight();

        // 滚动到顶部
        contentEl.scrollTop = 0;
    }

    function updateChapterHighlight() {
        // 移除所有高亮
        document.querySelectorAll('#chapterListDropdown li').forEach(li => {
            li.classList.remove('current-chapter');
        });

        // 为当前章节添加高亮
        const currentChapterItem = document.querySelector(`#chapterListDropdown li[data-index="${currentChapter}"]`);
        if (currentChapterItem) {
            currentChapterItem.classList.add('current-chapter');
        }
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
        // 更新按钮状态
        document.getElementById('prevChapter').disabled = currentChapter === 0;
        document.getElementById('nextChapter').disabled = currentChapter === chapters.length - 1;
    }

    function applyTheme() {
        document.body.className = `theme-${theme}`;
    }

    function applyFontSize() {
        document.getElementById('content').style.fontSize = `${fontSize}px`;
        document.getElementById('content').style.lineHeight = fontSize > 20 ? '1.8' : '1.6';
        // 保存字体大小设置
        saveSettings();
    }

    function saveSettings() {
        const settings = {
            fontSize: fontSize,
            theme: theme
        };
        localStorage.setItem('novel_reader_settings', JSON.stringify(settings));
    }

    function scrollToPosition(position) {
        const content = document.getElementById('content');
        content.scrollTop = position;
    }

    function loadSettings() {
        // 从 localStorage 读取保存的设置
        const savedSettings = localStorage.getItem('novel_reader_settings');
        if (savedSettings) {
            try {
                const settings = JSON.parse(savedSettings);
                fontSize = settings.fontSize || 16;
                theme = settings.theme || 'dark';
            } catch (e) {
                console.error('解析设置失败:', e);
            }
        }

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