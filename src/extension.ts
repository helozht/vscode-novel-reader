import * as vscode from 'vscode';
import { NovelReaderPanel } from './novelReaderPanel';

class RecentNovel {
    constructor(
        public readonly name: string,
        public readonly uri: vscode.Uri,
        public lastOpened: Date
    ) {}
}

class RecentNovelProvider implements vscode.TreeDataProvider<RecentNovel> {
    private _onDidChangeTreeData: vscode.EventEmitter<RecentNovel | undefined | null | void> = new vscode.EventEmitter<RecentNovel | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<RecentNovel | undefined | null | void> = this._onDidChangeTreeData.event;

    private recentNovels: RecentNovel[] = [];
    private readonly maxRecentCount = 10;
    private readonly storageKey = 'recentNovels';
    private context: vscode.ExtensionContext;

    constructor(context: vscode.ExtensionContext) {
        this.context = context;
        // 异步加载历史记录，但不等待完成（避免阻塞初始化）
        this.loadRecentNovels().catch(err => {
            console.error('加载历史记录失败:', err);
        });
    }

    getTreeItem(element: RecentNovel): vscode.TreeItem {
        const treeItem = new vscode.TreeItem(
            element.name,
            vscode.TreeItemCollapsibleState.None
        );
        treeItem.command = {
            command: 'novel-reader.openRecent',
            title: '打开小说',
            arguments: [element.uri]
        };
        treeItem.tooltip = `${element.name}\n最后打开: ${element.lastOpened.toLocaleString()}\n路径: ${element.uri.fsPath}`;
        treeItem.contextValue = 'recentNovel';
        treeItem.iconPath = new vscode.ThemeIcon('book');
        return treeItem;
    }

    getChildren(element?: RecentNovel): Thenable<RecentNovel[]> {
        if (!element) {
            return Promise.resolve(this.recentNovels);
        }
        return Promise.resolve([]);
    }

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    addRecentNovel(uri: vscode.Uri): void {
        const fileName = uri.fsPath.split(/[\\/]/).pop() || uri.fsPath;
        const now = new Date();

        // 检查是否已存在，如果存在则更新时间
        const existingIndex = this.recentNovels.findIndex(novel => novel.uri.fsPath === uri.fsPath);
        if (existingIndex >= 0) {
            this.recentNovels[existingIndex].lastOpened = now;
            // 移动到顶部
            const novel = this.recentNovels.splice(existingIndex, 1)[0];
            this.recentNovels.unshift(novel);
        } else {
            // 添加新的最近小说
            const recentNovel = new RecentNovel(fileName, uri, now);
            this.recentNovels.unshift(recentNovel);

            // 保持最多10个
            if (this.recentNovels.length > this.maxRecentCount) {
                this.recentNovels = this.recentNovels.slice(0, this.maxRecentCount);
            }
        }

        this.saveRecentNovels();
        this.refresh();
    }

    private async loadRecentNovels(): Promise<void> {
        // 从 globalState 读取序列化的数据（使用 fsPath 字符串）
        const stored = this.context.globalState.get<Array<{
            name: string;
            fsPath: string;  // 使用绝对路径字符串而不是 URI 对象
            lastOpened: string | number;
        }>>(this.storageKey);

        if (stored) {
            const validNovels: RecentNovel[] = [];

            // 验证每个文件是否存在，只保留存在的文件
            for (const item of stored) {
                try {
                    // 从绝对路径字符串重新创建 URI
                    const uri = vscode.Uri.file(item.fsPath);
                    // 检查文件是否存在
                    try {
                        await vscode.workspace.fs.stat(uri);
                        const lastOpened = typeof item.lastOpened === 'string'
                            ? new Date(item.lastOpened)
                            : new Date(item.lastOpened);
                        validNovels.push(new RecentNovel(item.name, uri, lastOpened));
                    } catch {
                        // 文件不存在，跳过
                        continue;
                    }
                } catch (error) {
                    // URI 创建失败，跳过
                    continue;
                }
            }

            this.recentNovels = validNovels;

            // 如果有文件被删除，更新存储
            if (validNovels.length !== stored.length) {
                this.saveRecentNovels();
            }
        }
    }

    private saveRecentNovels(): void {
        // 将 URI 转换为绝对路径字符串保存，确保工作区无关
        const serialized = this.recentNovels.map(novel => ({
            name: novel.name,
            fsPath: novel.uri.fsPath,  // 使用绝对路径字符串
            lastOpened: novel.lastOpened.getTime()  // 保存时间戳
        }));
        this.context.globalState.update(this.storageKey, serialized);
    }

    clearRecentNovels(): void {
        this.recentNovels = [];
        this.saveRecentNovels();
        this.refresh();
    }
}

let recentNovelProvider: RecentNovelProvider;

export function activate(context: vscode.ExtensionContext) {
    console.log('小说阅读器插件已激活');

    // 创建最近小说提供者
    recentNovelProvider = new RecentNovelProvider(context);
    vscode.window.registerTreeDataProvider('novelExplorer', recentNovelProvider);

    // 注册打开文件命令
    const openFileCommand = vscode.commands.registerCommand('novel-reader.openFile', async () => {
        // 使用用户主目录作为默认路径，确保不受工作区限制
        const homeDir = process.platform === 'win32'
            ? process.env.USERPROFILE || process.env.HOME || 'C:\\'
            : process.env.HOME || '/';

        const fileUri = await vscode.window.showOpenDialog({
            canSelectMany: false,
            openLabel: '选择小说文件',
            defaultUri: vscode.Uri.file(homeDir),  // 设置默认路径为用户主目录
            filters: {
                '小说文件': ['txt', 'md'],
                '文本文件': ['txt'],
                'Markdown文件': ['md'],
                '所有文件': ['*']
            }
        });

        if (fileUri && fileUri[0]) {
            recentNovelProvider.addRecentNovel(fileUri[0]);
            NovelReaderPanel.createOrShow(context.extensionUri, fileUri[0]);
        }
    });

    // 注册打开最近文件命令
    const openRecentCommand = vscode.commands.registerCommand('novel-reader.openRecent', async (uri: vscode.Uri) => {
        // 验证文件是否存在
        try {
            await vscode.workspace.fs.stat(uri);
            recentNovelProvider.addRecentNovel(uri);
            NovelReaderPanel.createOrShow(context.extensionUri, uri);
        } catch (error) {
            // 文件不存在，从历史记录中移除
            vscode.window.showErrorMessage(`文件不存在: ${uri.fsPath}`);
            // 刷新历史记录列表（会自动过滤掉不存在的文件）
            recentNovelProvider.refresh();
        }
    });

    // 注册清除历史命令
    const clearRecentCommand = vscode.commands.registerCommand('novel-reader.clearRecent', () => {
        vscode.window.showInformationMessage('确定要清除所有最近打开的小说记录吗？', '确定', '取消').then(selection => {
            if (selection === '确定') {
                recentNovelProvider.clearRecentNovels();
                vscode.window.showInformationMessage('已清除所有记录');
            }
        });
    });

    context.subscriptions.push(openFileCommand, openRecentCommand, clearRecentCommand);
}

export function deactivate() {}