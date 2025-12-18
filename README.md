## VSCode Novel Reader 扩展

一个在 VSCode 中**专门用来舒适阅读小说文本（.txt / .md）**的扩展，支持最近阅读记录、章节导航和阅读进度保存，并且设计为**工作区无关、远程无关**。

---

## 功能特性

- **本地文件阅读**：通过命令面板选择本机任意路径下的 `.txt` / `.md` 小说文件（不依赖当前工作区）。
- **最近小说列表**：
  - 侧边栏 `最近小说` 视图展示最近打开的小说（最多 10 个）。
  - 记录使用绝对路径 + 时间戳，保存在 `globalState` 中，**切换工作区 / 关闭重开 VSCode 仍然存在**。
  - 提供“清除历史记录”命令，一键清空。
- **阅读进度保存**：
  - 基于每个文件的唯一绝对路径保存当前章节索引和滚动位置。
  - 使用 `localStorage` 持久化，自动恢复到上次阅读的章节和位置。
- **章节导航**：
  - 顶部下拉菜单列出所有章节，可搜索章节标题。
  - 高亮当前章节，并在下拉打开时自动滚动到当前章节位置。
  - 底部悬浮“上一章 / 下一章”按钮快速切章。
- **阅读体验优化**：
  - 深色默认主题 + 额外的 light / sepia 主题样式（基于 `body` class）。
  - 字体大小可通过 Ctrl+滚轮动态调整，并持久化到本地设置。
  - 正文自动分段、首行缩进、两端对齐，更接近真实阅读体验。
- **远程无关**：
  - 在 `package.json` 中通过 `"extensionKind": ["ui"]` 强制扩展运行在 **本机 UI 进程**。
  - 无论是本地项目还是 Remote-SSH / WSL / Dev Container，只要 VSCode 在本机打开，此扩展的历史记录和文件选择都以本机为准。

---

## 使用方式

### 打开小说

- **方式一：命令面板**
  - 按 `Ctrl+Shift+P`（Windows / Linux）或 `Cmd+Shift+P`（macOS）。
  - 输入并执行：`Novel Reader: Open Novel File`。
  - 在弹出的系统文件选择对话框中，选中你本机任意路径下的 `.txt` / `.md` 小说。

- **方式二：最近小说视图**
  - 在侧边栏 `Explorer` 中找到 `RECENTNOVELS` 视图。
  - 点击列表中的某条记录即可重新打开对应小说。
  - 顶部工具栏有“清除历史记录”按钮，可一键清空记录。

> 历史记录和阅读进度都按“绝对路径”区分，同一台机器上无论切换多少工作区、是否连接远程，都共用一份历史记录。

### 阅读操作

- **切换章节**：
  - 点击顶部下拉菜单，选择章节。
  - 或用右下角的 `⬅` / `➡` 按钮切换上一章 / 下一章。
- **搜索章节**：
  - 打开顶部下拉后，在搜索框中输入关键字，列表会实时过滤。
- **滚动阅读**：
  - 鼠标滚轮、触控板或键盘滚动。
- **调整字体**：
  - 在阅读区域按住 `Ctrl`（或 `Cmd`）+ 鼠标滚轮上下滚动即可缩放字体。
  - 字体大小会持久保存到本地设置（`localStorage`）。
- **关闭阅读面板**：
  - 在 Webview 内双击任意位置，会通过 `closePanel` 消息关闭阅读面板。

---

## 设置项（配置）

虽然当前前端主要通过 `localStorage` 管理主题与字体，但仍保留 VSCode 配置项，便于后续扩展或统一管理：

```json
{
  "novelReader.fontSize": 16,           // 默认字体大小 (12-32)
  "novelReader.lineHeight": 1.8,        // 默认行高 (1.2-3.0)
  "novelReader.theme": "light",         // 默认主题: "light" | "dark" | "sepia"
  "novelReader.autoSave": true          // 是否自动保存阅读进度（当前逻辑始终会保存）
}
```

---

## 章节识别规则

`src/novelReaderPanel.ts` 中会根据多种常见模式自动切分章节，包括但不限于：

- `第X章 标题...`
- `第X回 标题...`
- `Chapter X 标题...`
- `数字. 标题`
- `【标题】`

当检测到不小于 3 个符合规则的标题时，会按这些标题划分章节；否则整个文件会被视为一个“全文”章节。

---

## 项目结构

```text
novel-extension/
├── src/                      # TypeScript 源代码
│   ├── extension.ts          # 插件入口，命令 & 最近小说 TreeDataProvider
│   ├── novelProvider.ts      # （可选）按工作区扫描小说文件的 Provider（当前主要用 Recent 列表）
│   ├── novelReaderPanel.ts   # Webview 面板、章节解析、HTML Shell
│   └── util.ts               # 通用工具（如 getNonce）
├── web/                      # 前端资源（原始 Webview 静态文件）
│   ├── reader.js             # 阅读器脚本（逻辑源文件）
│   └── reader.css            # 阅读器样式
├── out/                      # 编译输出（tsc + build.js 生成）
│   ├── extension.js          # 编译后的插件入口
│   ├── novelReaderPanel.js   # 编译后的阅读器面板逻辑
│   ├── novelProvider.js      # 编译后的 Provider
│   ├── reader.js             # 由 build.js 从 web/ 复制到此
│   └── reader.css            # 由 build.js 从 web/ 复制到此
├── build.js                  # 构建脚本：复制 web/ 下的资源到 out/
├── package.json              # 插件清单（命令、视图、配置、extensionKind 等）
├── tsconfig.json             # TypeScript 编译配置
└── 测试小说.txt              # 示例小说文件
```

---

## 本地开发与调试

1. **安装依赖**

   ```bash
   npm install
   ```

2. **编译 TypeScript**

   ```bash
   npm run compile
   ```

3. **复制前端资源到 out/**

   ```bash
   node build.js
   ```

4. **在 VSCode 中调试扩展**
   - 打开本项目根目录。
   - 按 `F5` 启动“扩展开发主机”窗口。
   - 在新开的 VSCode 窗口中使用命令 `Novel Reader: 打开小说文件` 进行测试。

开发过程中也可以使用：

```bash
npm run watch   # 监听 TS 变化自动编译
```

---

## 如何打包成 VSIX 安装文件

你可以将这个扩展打包成一个 `.vsix` 文件，然后在任何 VSCode 上离线安装。

### 1. 全量构建

在项目根目录执行：

```bash
npm install          # 第一次需要
npm run compile      # 编译 TypeScript 到 out/
node build.js        # 复制 web/ 资源到 out/
```

确保 `out/` 目录下已经有：

- `extension.js`, `novelReaderPanel.js`, `novelProvider.js`, `util.js`
- `reader.js`, `reader.css`

### 2. 安装 vsce（VSCode 官方打包工具）

全局安装一次即可：

```bash
npm install -g @vscode/vsce
```

### 3. 在项目根目录打包

```bash
vsce package
```

执行成功后，当前目录会生成一个类似：

- `novel-reader-0.0.1.vsix`

的文件（文件名取决于 `package.json` 里的 `name` 和 `version`）。

### 4. 在 VSCode 中安装 VSIX

1. 打开 VSCode。
2. 打开扩展视图（侧边栏 Extensions）。
3. 右上角“省略号”按钮（`…`） → 选择 **Install from VSIX...（从 VSIX 安装）**。
4. 选择刚刚生成的 `.vsix` 文件。
5. 安装完成后，重载 VSCode 窗口即可使用。

> 由于 `package.json` 中配置了 `"extensionKind": ["ui"]`，安装后的扩展会始终在本机 UI 进程中运行，  
> 即使你在远程工作区（Remote-SSH / WSL / Containers）中使用 VSCode，也能共享同一套历史记录和设置。

---

## 已知限制

- 超大体积小说文件（>10MB）首次加载会有一定延迟。
- 章节识别依赖于常见格式，对极度自由格式的文本可能无法完美切分。

---

## License

MIT License