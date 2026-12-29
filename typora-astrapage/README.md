# AstraPage for Typora

AstraPage是专为Typora 1.8–1.10+打造的浅色与深色双主题套件，完整复刻AstraPage博客的视觉排版与交互体验：包含精准的色彩令牌、`736px`正文版心、标志性斜体三级标题、`Min Light`与`Night Owl`代码语法高亮、智能表格卡片、五类提示框，以及可选的零依赖JavaScript交互增强器（代码折叠与复制、引用与提示框折叠、图片灯箱、宽表放大弹窗、导出阅读进度条与侧边目录）。

## 目录架构

```text
typora-astrapage/
├── astrapage-typora-theme.zip      # 一键解压安装包（无外层冗余目录，直接解压至Typora主题目录）
├── astrapage.css                   # 浅色主题入口（Typora菜单显示为 Astrapage）
├── astrapage-dark.css              # 深色主题入口（Typora菜单显示为 Astrapage Dark）
├── astrapage/                      # 模块化样式分片（单层 @import，无相对资源引用）
│   ├── tokens-light.css
│   ├── tokens-dark.css
│   ├── typography.css
│   ├── code.css
│   ├── syntax-light.css
│   ├── syntax-dark.css
│   ├── tables-math.css
│   ├── chrome.css
│   ├── widgets.css
│   └── export.css
├── enhance/
│   ├── astrapage-enhance.js        # 独立交互增强脚本（同时支持HTML导出与实时编辑）
│   └── typora-plugin-adapter.js    # obgnail/typora_plugin自定义插件适配器
├── standalone/                     # 由打包脚本生成的单文件产物（规避/tmp导出缺陷）
│   ├── astrapage.css
│   ├── astrapage-dark.css
│   └── export-append-body.html
├── scripts/
│   └── bundle.mjs                  # 零依赖Node.js打包、校验与安装命令行工具
├── demo.md                         # 全特性演示文档
└── README.md
```

## 快速安装

### 方式一：压缩包一键解压安装（最推荐）

直接获取仓库中的预打包归档文件`typora-astrapage/astrapage-typora-theme.zip`，无需任何构建步骤。压缩包内**没有外层冗余根目录**，且两个主题文件均为已内联全部模块的独立单文件层叠样式表（Cascading Style Sheets, CSS），彻底规避部分Typora版本导出超文本标记语言（HyperText Markup Language, HTML）或便携式文档格式（Portable Document Format, PDF）时复制到`/tmp`导致`@import`失效的问题。

1. 打开Typora，进入`偏好设置 → 外观 → 打开主题文件夹`（英文界面为`Preferences → Appearance → Open Theme Folder`）。
2. 将`astrapage-typora-theme.zip`直接解压到该主题目录，顶层仅生成以下3个条目：

```text
<Typora主题目录>/
├── astrapage.css                   # 单文件浅色主题（Typora菜单显示为 Astrapage）
├── astrapage-dark.css              # 单文件深色主题（Typora菜单显示为 Astrapage Dark）
└── astrapage/                      # Typora自动忽略子目录，不污染Themes菜单
    ├── astrapage-enhance.js        # 可选交互增强脚本（同时支持HTML导出与实时编辑）
    ├── typora-plugin-adapter.js    # obgnail/typora_plugin自定义插件适配器
    ├── export-append-body.html     # HTML导出增强片段（直接粘贴至Typora导出设置）
    ├── demo.md                     # 全特性演示文档（可直接在Typora打开体验）
    └── README.md                   # 本地安装与配置参考
```

3. **各操作系统（Operating System, OS）解压提示**：
   - **Windows**：将压缩包复制到主题目录后右键选择“解压到当前文件夹”，或在PowerShell中执行：
     ```powershell
     Expand-Archive -Path .\astrapage-typora-theme.zip -DestinationPath "$env:APPDATA\Typora\themes" -Force
     ```
   - **Linux**：右键选择“解压到当前文件夹”至主题目录，或在终端执行：
     ```bash
     unzip -o astrapage-typora-theme.zip -d ~/.config/Typora/themes
     ```
   - **macOS**：访达（Finder）直接双击压缩包会自动新建一层同名目录（如`astrapage-typora-theme/`），导致Typora无法在主题根目录扫描到`.css`文件。建议在终端直接解压至主题目录：
     ```bash
     unzip -o astrapage-typora-theme.zip -d "$HOME/Library/Application Support/abnerworks.Typora/themes"
     ```
     或者双击解压后，将内层的3个条目（`astrapage.css`、`astrapage-dark.css`、`astrapage/`）手动移动至Typora主题目录顶层。
4. 重启Typora，在菜单栏`Themes`中选择**Astrapage**（浅色）或**Astrapage Dark**（深色）即可使用。

> **随包工具与本地重打包说明**：解压后的`<主题目录>/astrapage/`已随包附带可选交互增强器所需的`export-append-body.html`、`astrapage-enhance.js`、`typora-plugin-adapter.js`以及全特性演示文档`demo.md`，可直接按后文“交互增强配置”启用或打开预览。若在本地修改了主题源码并需同步更新压缩包与单文件产物，只需在仓库根目录执行`node typora-astrapage/scripts/bundle.mjs`。

### 方式二：单命令打包并安装

内置的命令行接口（Command-Line Interface, CLI）脚本会自动将CSS模块内联为单文件产物、生成可复现的`astrapage-typora-theme.zip`，并支持一键复制到当前OS对应的Typora主题目录：

```bash
# 生成 standalone/ 与 astrapage-typora-theme.zip，并安装到本机Typora主题目录
node typora-astrapage/scripts/bundle.mjs --install

# 仅生成 standalone/ 与 astrapage-typora-theme.zip（不安装）
node typora-astrapage/scripts/bundle.mjs

# 将压缩包输出到自定义路径
node typora-astrapage/scripts/bundle.mjs --zip-out /path/to/astrapage-typora-theme.zip

# 校验 standalone/ 与 astrapage-typora-theme.zip 是否与源码同步、条目完整且无残留 @import
node typora-astrapage/scripts/bundle.mjs --check

# 安装到自定义目录，或改为复制模块化多文件结构
node typora-astrapage/scripts/bundle.mjs --install --target /path/to/themes
node typora-astrapage/scripts/bundle.mjs --install --modular
```

### 方式三：手动复制安装

若只需手动安装主题文件，推荐优先复制单文件产物`standalone/astrapage.css`与`standalone/astrapage-dark.css`（规避上述`/tmp`导出`@import`丢失问题）。如需方便二次开发，也可以手动复制根目录的`astrapage.css`、`astrapage-dark.css`及整个`astrapage/`子目录。

各平台默认Typora主题目录路径如下：

| 平台 | 默认Typora主题目录 |
| --- | --- |
| macOS | `~/Library/Application Support/abnerworks.Typora/themes` |
| Windows | `%APPDATA%\Typora\themes` |
| Linux | `~/.config/Typora/themes` |

安装完成后重启Typora，在菜单栏`Themes`中选择**Astrapage**（浅色）或**Astrapage Dark**（深色）。

> **关于菜单名称与浅/深色配对说明**：Typora 1.x强制要求主题文件名仅使用小写字母、数字和连字符（`-`），并自动按连字符拆分为标题大小写，因此`astrapage.css`与`astrapage-dark.css`在菜单中分别显示为**Astrapage**和**Astrapage Dark**。在macOS下可前往`Preferences → Appearance → Use separate theme in dark mode`，将浅色主题设为`Astrapage`、深色主题设为`Astrapage Dark`以跟随系统自动切换；Windows与Linux用户可直接在`Themes`菜单手动切换。

## Typora偏好设置检查清单

为获得与AstraPage博客一致的渲染效果，建议在Typora偏好设置中开启以下选项：

- **Markdown → Syntax Support（语法支持）**：
  - 勾选**Inline Math**（支持`$...$`行内公式）
  - 勾选**GitHub Style Alerts**（支持`[!NOTE]`等五类提示框）
  - 勾选**Diagrams**（支持Mermaid流程图与图表）
  - 勾选**Subscript**、**Superscript**与**Highlight**（支持`~下标~`、`^上标^`、`==高亮==`）
- **Markdown → Code Fences（代码块）**：
  - 取消勾选**Auto Wrap Long Lines**（与博客`wrap: false`横向滚动一致）
  - 可按需勾选**Show Line Numbers**（已同步适配`Min Light`与`Night Owl`行号槽配色）
- **Appearance（外观）**：
  - macOS建议启用**Use separate theme in dark mode**并配对`Astrapage` / `Astrapage Dark`
- **View（视图）**：
  - 开启**Outline**大纲侧边栏（快捷键`Cmd+Ctrl+1`或`Ctrl+Shift+1`），样式已对齐博客右侧目录（Table of Contents, TOC）

> **Typora与Astro行内公式语法兼容提示**：Typora默认采用Pandoc风格行内公式解析，较博客的`remark-math`+KaTeX更严格。为保证同一篇Markdown文档在Typora与AstraPage博客中均稳定渲染，请遵循以下三条写法：
> 1. **紧贴`$`定界符**：避免在`$...$`首尾留空格（写作`$s_i = 0$`，而非`$ s_i = 0$`或`$s_i = 0 $`）。
> 2. **段内使用单`$`**：段落内的行内公式统一使用单`$...$`，避免将`$$...$$`嵌入正文行内（`$$...$$`仅用于独立成段的块级公式）。
> 3. **使用标准LaTeX命令**：避免直接粘贴Unicode数学斜体字符（如`𝜃`、`𝑤`、`𝜕`），改用标准LaTeX命令（如`\theta`、`w`、`\partial`），防止KaTeX度量告警与基线错位。

## 交互增强配置

纯CSS主题已完整覆盖排版、配色、语法高亮、表格与数学公式；若希望获得博客同款的代码折叠与复制、引用与提示框折叠、行内副标题提示框桥接、图片灯箱、宽表放大弹窗以及导出页阅读进度条与悬浮目录，可按以下任一方式启用`astrapage-enhance.js`。该脚本会自动识别HTML导出模式与实时编辑模式，并暴露`window.__astraPageEnhance = { init, refresh, destroy }`控制接口。若通过方式一压缩包安装，下列所需文件已全部就位于`<主题目录>/astrapage/`。

### 方案A：HTML导出自动注入（零侵入，升级不失效）

1. 直接打开已解压的`<主题目录>/astrapage/export-append-body.html`（若从源码仓操作，可先运行`node typora-astrapage/scripts/bundle.mjs`生成`typora-astrapage/standalone/export-append-body.html`）。
2. 打开Typora的`Preferences → Export → HTML`。
3. 将`export-append-body.html`的完整内容粘贴到**Append in `<body />`**输入框中。
4. 之后每次导出HTML都会自动附带全部交互组件，且不受Typora版本升级影响。

### 方案B：实时编辑模式接入`obgnail/typora_plugin`（推荐）

如果你已安装社区插件框架[obgnail/typora_plugin](https://github.com/obgnail/typora_plugin)，可采用零侵入自定义插件方式在实时编辑界面加载交互增强，无需改动Typora安装包内的`window.html`：

1. 将`<主题目录>/astrapage/typora-plugin-adapter.js`（或源码仓`enhance/typora-plugin-adapter.js`）复制为`<typora_plugin>/plugin/custom/plugins/astrapageEnhance.js`。
2. 将`<主题目录>/astrapage/astrapage-enhance.js`（或源码仓`enhance/astrapage-enhance.js`）复制到同一目录`<typora_plugin>/plugin/custom/plugins/astrapage-enhance.js`。
3. 在`<typora_plugin>/plugin/global/settings/custom_plugin.user.toml`中追加以下Tom的显式最小化语言（Tom's Obvious Minimal Language, TOML）配置：

```toml
[astrapageEnhance]
name = "AstraPage 交互增强"
enable = true
hide = false
order = 1
script_path = ""
```

4. 重启Typora即可生效。在实时编辑模式下，代码块与引用折叠均采用非破坏性覆层（绝不改动编辑器原始文本，光标移入时自动展开），图片灯箱支持悬停`放大`按钮或`Alt+Click`触发，避免与Typora原生图片语法编辑冲突。

### 方案C：实时编辑模式直接引入`window.html`（可选）

若未使用`typora_plugin`，可直接使用解压后的`<主题目录>/astrapage/astrapage-enhance.js`（或从源码仓`enhance/astrapage-enhance.js`复制到Typora主题目录），并在Typora应用资源目录的`window.html`末尾`</body>`前插入一行脚本标签（注意：Typora软件更新后会覆盖`window.html`，更新后需重新添加）：

```html
<script src="file:///ABSOLUTE/PATH/TO/astrapage-enhance.js" defer></script>
```

## 自定义覆盖（`user.css`）

所有浅色与深色差异均集中在`--ap-*`自定义属性中。可在Typora主题目录新建`astrapage.user.css`（仅作用于浅色）、`astrapage-dark.user.css`（仅作用于深色）或`base.user.css`（全局生效），无需修改主题源文件即可按需定制：

```css
:root {
  /* 1. 显示GitHub提示框的可缩放矢量图形（SVG）图标（默认隐藏以1:1对齐博客） */
  --ap-alert-icon-display: inline-flex;

  /* 2. 开启Night Owl深色代码斜体（默认直立以对齐线上Shiki渲染） */
  --ap-code-italic: italic;

  /* 3. 调整正文栏最大宽度（博客默认为 48rem / 768px） */
  --ap-content-max-width: 56rem;

  /* 4. 指定自定义正文与等宽字体栈 */
  --ap-font-body: "Inter", "PingFang SC", "Noto Sans CJK SC", sans-serif;
  --ap-font-mono: "JetBrains Mono", "Fira Code", monospace;
}
```

## 特性对齐矩阵

下表汇总AstraPage博客各项特性在Typora中的实现分层（纯CSS主题、Typora偏好设置、JavaScript交互增强器）：

| 博客特性 | 纯CSS原生支持 | Typora偏好设置 | JavaScript增强器（`astrapage-enhance.js`） |
| --- | --- | --- | --- |
| 浅/深色核心令牌与`736px`版心 | 完整对齐（`#fdfdfd`/`#006cac`与`#18181b`/`#67e8f9`） | macOS配对浅/深色主题 | — |
| 标题层级（含斜体H3、悬停`#`） | 完整对齐 | — | HTML导出模式按YAML标记语言（YAML Ain't Markup Language, YAML）前置元数据渲染顶部强调色文章头 |
| 代码块语法高亮（`Min Light` / `Night Owl`） | 完整映射CodeMirror 5全部语法令牌 | 取消自动折行、可选行号 | 解析`file="path"`恢复CodeMirror语言模式并渲染绿点文件名徽章 |
| 代码复制、折叠（`>= 4`行）与Shiki行标注 | 完整提供折叠栏、徽章与增删高亮样式 | — | 一键复制、4行自动折叠预览、`[!code ++/--/highlight/word]`增删与词高亮 |
| 引用块、嵌套引用与五类提示框 | 完整对齐（默认隐藏可缩放矢量图形（Scalable Vector Graphics, SVG）图标） | 启用GitHub Style Alerts | 自动折叠长引用/含富媒体引用；桥接`> [!note] 行内副标题`与美国信息交换标准代码（American Standard Code for Information Interchange, ASCII）框线表 |
| 智能表格分类与宽表预览弹窗 | 完整提供圆角卡片、分栏线及`kv`/`two-col`/`grid`样式 | 原生表格编辑栏防裁剪 | 复刻`classifyTable()`设置`data-table-kind`与`data-cols`；悬停`放大表格`弹窗（`80%–200%`缩放、吸顶表头） |
| 图片边框阴影与灯箱缩放预览 | 居中圆角阴影、悬停发光及`#left`/`#no-border`/`#no-zoom`修饰符 | 配置图片路径规则 | 全屏灯箱（`1x–4x`滚轮光标缩放、拖拽平移、`1:1 放大`/`复位`、噪声标题过滤、键盘焦点陷阱） |
| 行内与块级数学公式 | 对齐`--ap-math-fg`配色与横向滚动容器 | 启用Inline Math | — |
| 大纲、行内目录与阅读进度条 | 侧边栏大纲与`[TOC]`卡片样式对齐 | 打开View → Outline | HTML导出模式注入顶部阅读进度条与`>= 1340px`右侧悬浮目录（滚动高亮追踪） |
| 任务列表、脚注、`<details>`与Mermaid | GitHub风格Markdown（GitHub Flavored Markdown, GFM）任务复选框、脚注区、折叠详情与图表容器全适配 | 启用Diagrams | 打印/PDF导出自动强制展开折叠内容并隐藏浮层用户界面（User Interface, UI） |
