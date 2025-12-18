import * as vscode from 'vscode';
import { getNonce } from './util';

export class NovelReaderPanel {
    public static currentPanel: NovelReaderPanel | undefined;
    private readonly _panel: vscode.WebviewPanel;
    private _disposables: vscode.Disposable[] = [];
    private _content: string = '';
    private _chapters: Chapter[] = [];
    private _currentChapter: number = 0;
    private _currentFileUri: vscode.Uri | undefined;

    public static createOrShow(extensionUri: vscode.Uri, fileUri: vscode.Uri) {
        // 始终在最右侧列打开
        const column = vscode.ViewColumn.Two;

        // 如果我们已经有了一个面板，就显示它
        if (NovelReaderPanel.currentPanel) {
            NovelReaderPanel.currentPanel._panel.reveal(column);
            NovelReaderPanel.currentPanel.loadFile(fileUri);
            return;
        }

        // 否则，创建一个新面板
        const panel = vscode.window.createWebviewPanel(
            'novelReader',
            'Novel Reader',
            column,
            {
                enableScripts: true,
                localResourceRoots: [extensionUri],
                retainContextWhenHidden: true
            }
        );

        // 设置面板宽度
        panel.webview.options = panel.webview.options;

        // 通过设置视图列的宽度来控制面板大小
        void vscode.commands.executeCommand('vscode.setEditorLayout', {
            orientation: 0,
            groups: [
                { size: 0.82 }, // 左侧编辑器占75%
                { size: 0.18 }  // 右侧小说阅读器占25%
            ]
        });

        NovelReaderPanel.currentPanel = new NovelReaderPanel(panel, extensionUri, fileUri);
    }

    private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri, fileUri: vscode.Uri) {
        this._panel = panel;
        this._panel.webview.html = this._getHtmlForWebview(panel.webview, extensionUri);

        // 监听面板关闭事件
        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

        // 监听来自 webview 的消息
        this._panel.webview.onDidReceiveMessage(
            async (message) => {
                switch (message.type) {
                    case 'ready':
                        await this.loadFile(fileUri);
                        break;
                    case 'closePanel':
                        this._panel.dispose();
                        break;
                }
            },
            undefined,
            this._disposables
        );
    }

    private async loadFile(fileUri: vscode.Uri) {
        try {
            this._currentFileUri = fileUri;
            const document = await vscode.workspace.openTextDocument(fileUri);
            this._content = document.getText();

            // 解析章节
            this._chapters = this.parseChapters(this._content);

            // 发送内容到 webview
            this._panel.webview.postMessage({
                type: 'loadContent',
                content: this._content,
                chapters: this._chapters,
                title: fileUri.path.split('/').pop() || '未知文件',
                filePath: fileUri.fsPath // 添加完整文件路径作为唯一标识符
            });
        } catch (error) {
            vscode.window.showErrorMessage(`无法读取文件: ${error}`);
        }
    }

    private parseChapters(content: string): Chapter[] {
        const chapters: Chapter[] = [];

        // 常见的章节标题正则表达式
        const chapterPatterns = [
            /第[一二三四五六七八九十百千万零\d]+章\s+.+/g,
            /第[一二三四五六七八九十百千万零\d]+回\s+.+/g,
            /Chapter\s+\d+\s*.+/gi,
            /^\d+\..+$/gm,
            /^【.+】$/gm
        ];

        for (const pattern of chapterPatterns) {
            const matches = content.match(pattern);
            if (matches && matches.length > 2) { // 至少有3个章节才认为是有效的
                matches.forEach((match, index) => {
                    const startPos = content.indexOf(match);
                    const endPos = index < matches.length - 1
                        ? content.indexOf(matches[index + 1])
                        : content.length;

                    chapters.push({
                        title: match.trim(),
                        content: content.substring(startPos, endPos).trim(),
                        index: index
                    });
                });
                break;
            }
        }

        // 如果没有找到章节，创建一个虚拟章节
        if (chapters.length === 0) {
            chapters.push({
                title: '全文',
                content: content,
                index: 0
            });
        }

        return chapters;
    }


    private _getHtmlForWebview(webview: vscode.Webview, extensionUri: vscode.Uri) {
        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'out', 'reader.js'));
        const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'out', 'reader.css'));

        const nonce = getNonce();

        return `<!DOCTYPE html>
            <html lang="zh-CN">
            <head>
                <meta charset="UTF-8">
                <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Novel Reader</title>
                <link rel="stylesheet" href="${styleUri}">
            </head>
            <body>
                <!-- 顶部下拉菜单 -->
                <div class="top-dropdown">
                    <button class="dropdown-button" id="chapterDropdownButton">
                        <span id="currentChapterTitle">选择章节</span>
                        <span class="arrow">▼</span>
                    </button>
                    <div class="dropdown-content" id="chapterDropdown">
                        <!-- 搜索框 -->
                        <div class="search-container">
                            <input type="text" class="search-input" id="chapterSearch" placeholder="搜索章节...">
                        </div>
                        <!-- 章节列表 -->
                        <div class="chapter-list-container">
                            <ul id="chapterListDropdown"></ul>
                        </div>
                    </div>
                </div>

                <!-- 主内容区域 -->
                <main id="content">
                    <div class="loading">加载中...</div>
                </main>

                <!-- 底部导航 -->
                <div class="bottom-nav">
                    <button id="prevChapter" title="上一章">⬅</button>
                    <button id="nextChapter" title="下一章">➡</button>
                </div>

                <script nonce="${nonce}" src="${scriptUri}"></script>
            </body>
            </html>`;
    }

    public dispose() {
        NovelReaderPanel.currentPanel = undefined;
        this._panel.dispose();
        while (this._disposables.length) {
            const x = this._disposables.pop();
            if (x) {
                x.dispose();
            }
        }
    }
}

interface Chapter {
    title: string;
    content: string;
    index: number;
}