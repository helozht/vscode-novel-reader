import * as vscode from 'vscode';
import { NovelProvider } from './novelProvider';
import { NovelReaderPanel } from './novelReaderPanel';

export function activate(context: vscode.ExtensionContext) {
    console.log('小说阅读器插件已激活');

    // 创建小说资源管理器
    const novelProvider = new NovelProvider();
    vscode.window.registerTreeDataProvider('novelExplorer', novelProvider);

    // 注册命令
    const openReaderCommand = vscode.commands.registerCommand('novel-reader.openReader', (resource: vscode.Uri) => {
        if (resource) {
            NovelReaderPanel.createOrShow(context.extensionUri, resource);
        } else {
            vscode.window.showInformationMessage('请先选择一个小说文件');
        }
    });

    const refreshCommand = vscode.commands.registerCommand('novel-reader.refresh', () => {
        novelProvider.refresh();
    });

    const openFileCommand = vscode.commands.registerCommand('novel-reader.openFile', (item: any) => {
        if (item && item.resource) {
            NovelReaderPanel.createOrShow(context.extensionUri, item.resource);
        }
    });

    // 监听文件变化
    const watcher = vscode.workspace.createFileSystemWatcher('**/*.{txt,md}');
    watcher.onDidCreate(() => novelProvider.refresh());
    watcher.onDidDelete(() => novelProvider.refresh());
    watcher.onDidChange(() => novelProvider.refresh());

    // 注册所有命令和监听器
    context.subscriptions.push(
        openReaderCommand,
        refreshCommand,
        openFileCommand,
        watcher
    );
}

export function deactivate() {}