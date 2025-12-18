import * as vscode from 'vscode';
import * as path from 'path';

export class NovelProvider implements vscode.TreeDataProvider<NovelItem> {
    private _onDidChangeTreeData: vscode.EventEmitter<NovelItem | undefined | null | void> = new vscode.EventEmitter<NovelItem | undefined | null | void>();
    readonly onDidChangeTreeData: vscode.Event<NovelItem | undefined | null | void> = this._onDidChangeTreeData.event;

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: NovelItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: NovelItem): Thenable<NovelItem[]> {
        if (!element) {
            // 返回工作区中的小说文件
            return this.getNovelFiles();
        }
        return Promise.resolve([]);
    }

    private async getNovelFiles(): Promise<NovelItem[]> {
        const files = await vscode.workspace.findFiles('**/*.{txt,md}', '**/node_modules/**');
        const items: NovelItem[] = [];

        for (const file of files) {
            const stat = await vscode.workspace.fs.stat(file);
            const fileName = path.basename(file.path);

            // 只显示大于1KB的文件（可能是小说文件）
            if (stat.size > 1024) {
                items.push(new NovelItem(
                    fileName,
                    file,
                    stat.size
                ));
            }
        }

        // 按文件名排序
        items.sort((a, b) => a.label.localeCompare(b.label));

        return items;
    }
}

export class NovelItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly resource: vscode.Uri,
        public readonly fileSize: number
    ) {
        super(label, vscode.TreeItemCollapsibleState.None);
        this.tooltip = `${this.label} (${this.formatFileSize(this.fileSize)})`;
        this.description = this.formatFileSize(this.fileSize);
        this.command = {
            command: 'novel-reader.openFile',
            title: '打开',
            arguments: [this]
        };
        this.contextValue = 'novel';
        this.iconPath = new vscode.ThemeIcon('file-text');
    }

    private formatFileSize(bytes: number): string {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }
}