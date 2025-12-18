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
        const column = vscode.window.activeTextEditor
            ? vscode.window.activeTextEditor.viewColumn
            : undefined;

        // 如果我们已经有了一个面板，就显示它
        if (NovelReaderPanel.currentPanel) {
            NovelReaderPanel.currentPanel._panel.reveal(column);
            NovelReaderPanel.currentPanel.loadFile(fileUri);
            return;
        }

        // 否则，创建一个新面板
        const panel = vscode.window.createWebviewPanel(
            'novelReader',
            '小说阅读器',
            column || vscode.ViewColumn.One,
            {
                enableScripts: true,
                localResourceRoots: [extensionUri]
            }
        );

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
                <title>小说阅读器</title>
                <link rel="stylesheet" href="${styleUri}">
            </head>
            <body>
                <div class="container">
                    <header>
                        <div class="header-left">
                            <button id="toggleSidebar" class="icon-button">☰</button>
                            <h1 id="bookTitle">小说阅读器</h1>
                        </div>
                        <div class="header-right">
                            <button id="themeToggle" class="icon-button">🌙</button>
                            <button id="fontSizeDecrease" class="icon-button">A-</button>
                            <button id="fontSizeIncrease" class="icon-button">A+</button>
                        </div>
                    </header>

                    <div class="main-content">
                        <aside id="sidebar">
                            <h3>章节目录</h3>
                            <ul id="chapterList"></ul>
                        </aside>

                        <main id="content">
                            <div class="loading">加载中...</div>
                        </main>
                    </div>

                    <div class="footer">
                        <button id="prevChapter">⬅ 上一章</button>
                        <span id="chapterInfo"></span>
                        <button id="nextChapter">下一章 ➡</button>
                    </div>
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