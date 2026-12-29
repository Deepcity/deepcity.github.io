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
│   ├── astrapage-enhance.js        # 独立交互增强脚本（纯浏览器DOM脚本，支持HTML导出与实时编辑）
│   ├── pifont-map.json             # 46个标准\ding{...}（pifont）带圈数字与符号映射表（与博客KaTeX共用）
│   └── typora-plugin-adapter.js    # obgnail/typora_plugin自定义插件适配器（仅Windows/Linux Electron版）
├── standalone/                     # 由打包脚本生成的单文件产物（规避/tmp导出缺陷）
│   ├── astrapage.css
│   ├── astrapage-dark.css
│   └── export-append-body.html
├── scripts/
│   ├── bundle.mjs                  # 零依赖Node.js打包、校验与安装命令行工具
│   ├── patch-typora.mjs            # 零依赖跨平台Typora应用补丁管理器（\ding{...}与实时增强）
│   └── patch-typora.test.mjs       # patch-typora.mjs单元测试套件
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
    ├── pifont-map.json             # 46个标准\ding{...}（pifont）带圈数字与符号映射表
    ├── patch-typora.mjs            # 零依赖跨平台Typora应用补丁管理器（无需克隆仓库即可直接运行）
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

> **随包工具与本地重打包说明**：解压后的`<Typora主题目录>/astrapage/`已100%自包含可选交互增强与应用补丁所需的全部文件——包括`patch-typora.mjs`、`pifont-map.json`、`astrapage-enhance.js`、`export-append-body.html`、`typora-plugin-adapter.js`以及全特性演示文档`demo.md`。即使**只下载了`astrapage-typora-theme.zip`而未克隆仓库**，也可直接运行`node "<Typora主题目录>/astrapage/patch-typora.mjs" apply --pifont`（或`--all`）启用`\ding{...}`与实时增强，详见后文“交互增强与应用级补丁配置”。若在本地修改了主题源码并需同步更新压缩包与单文件产物，只需在仓库根目录执行`node typora-astrapage/scripts/bundle.mjs`。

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

## 交互增强与应用级补丁配置

在Typora中扩展功能分为两个完全不同的层次：

- **零侵入层（Typora升级不失效）**：纯CSS主题（`astrapage.css`、`astrapage-dark.css`）、用户覆盖样式（`*.user.css`）、Typora偏好设置，以及下文的**方案A（HTML导出自动注入`export-append-body.html`）**。
- **应用内资源注入层（Typora版本升级后会重置）**：任何在实时编辑界面运行额外JavaScript或向Typora内置MathJax添加自定义宏（如`\ding{182}`）的方案——包括`patch-typora.mjs`、`obgnail/typora_plugin`或手动编辑入口HTML——本质上都会修改Typora应用包内的入口HTML文件，因此Typora软件更新覆盖安装包后需要重新应用。

纯CSS主题已完整覆盖排版、配色、语法高亮、表格与数学公式；若希望获得博客同款的代码折叠与复制、引用与提示框折叠、行内副标题提示框桥接、图片灯箱、宽表放大弹窗、导出页阅读进度条与悬浮目录，或在实时编辑与导出中原生渲染LaTeX的`pifont`宏`\ding{...}`，可按需选择以下方案。`astrapage-enhance.js`是100%纯浏览器文档对象模型（Document Object Model, DOM）脚本（零Node.js/Electron依赖），会自动识别HTML导出模式与实时编辑模式，并暴露`window.__astraPageEnhance = { init, refresh, destroy }`控制接口。

### 方案A：HTML导出自动注入（零侵入，升级不失效）

1. 直接打开已解压的`<主题目录>/astrapage/export-append-body.html`（若从源码仓操作，可先运行`node typora-astrapage/scripts/bundle.mjs`生成`typora-astrapage/standalone/export-append-body.html`）。
2. 打开Typora的`Preferences → Export → HTML`。
3. 将`export-append-body.html`的完整内容粘贴到**Append in `<body />`**输入框中。
4. 之后每次导出HTML都会自动附带全部交互组件，且不受Typora版本升级影响。

### 方案B：使用`patch-typora.mjs`统一管理实时增强与`\ding{...}`补丁（全平台推荐）

`patch-typora.mjs`是零依赖Node.js命令行工具，**已随`astrapage-typora-theme.zip`直接打包在`<Typora主题目录>/astrapage/`内**（同时也保留在源码仓`typora-astrapage/scripts/patch-typora.mjs`）。仅下载压缩包而未克隆仓库的用户，解压后即可直接运行`node "<Typora主题目录>/astrapage/patch-typora.mjs" apply --pifont`（或`--all`）——脚本会自动优先读取同目录的`./pifont-map.json`与`./astrapage-enhance.js`，在源码仓中运行时则自动回退到`../enhance/`。该工具可跨平台（macOS、Windows、Linux）安全、幂等地管理Typora应用级补丁，既支持实时编辑与导出中的`\ding{...}`（`pifont`）公式，也支持在实时编辑界面原生加载`astrapage-enhance.js`（macOS的`WKWebView`可直接运行，完全无需`obgnail/typora_plugin`）。

#### 1. 精确修改机制与文件作用域

运行`--help`、`status`或`--dry-run`均会显式打印以下修改范围与机制。本工具**严格限定文件作用域**，仅触碰下表所列入口HTML、可选同目录伴生脚本及独立版本化备份目录，**绝不修改Typora应用内其他文件、主题目录或仓库文档**：

| 平台 | 自动探测入口HTML（可用`--app`或`--target`覆盖） | 默认版本化备份与清单目录（可用`--backup-dir`覆盖） |
| --- | --- | --- |
| macOS | `/Applications/Typora.app/Contents/Resources/TypeMark/index.html`（从`Contents/Info.plist`读取版本） | `~/Library/Application Support/abnerworks.Typora/astrapage-patches/` |
| Windows | `%ProgramFiles%\Typora\resources\window.html`或`%LOCALAPPDATA%\Programs\Typora\resources\window.html`（兼容旧版`resources/app/window.html`） | `%APPDATA%\Typora\astrapage-patches\` |
| Linux | `/usr/share/typora/resources/window.html`或`/opt/typora/resources/window.html`（兼容旧版`resources/app/window.html`） | `~/.config/Typora/astrapage-patches/` |

两个可独立开关的哨兵标记补丁机制如下：

- **补丁1（`--pifont`）**：在入口HTML的`MathJax.startup.defaultReady();`前插入单个哨兵块`/* astrapage-patch:pifont:start v1 */`…`/* astrapage-patch:pifont:end */`。脚本优先从同目录`./pifont-map.json`（源码仓中回退至共享单一数据源`typora-astrapage/enhance/pifont-map.json`）读取全部46个标准Adobe ZapfDingbats / `pifont`符号（`51–56`：`✓✔✕✖✗✘`；`172–181`：`①–⑩`；`182–191`：`❶–❿`；`192–201`：`➀–➉`；`202–211`：`➊–➓`），动态向`MathJax.config.tex.packages`追加`'pifont'`（同时兼容数组与`{'[+]': [...]}`对象形式，不脆弱替换`var mathPackages`），防御性兼容`TokenMap || SymbolMap`，并对实时输入过程中的空格、空参数（`\ding{}`）、未闭合输入（`\ding{18`）与未知编号（`\ding{999}`）安全回退为红色`mtext`而不抛错。由于Typora导出HTML/PDF直接序列化当前MathJax的可缩放矢量图形（Scalable Vector Graphics, SVG），启用后在实时预览、HTML导出与PDF导出中均可正常显示`\ding{...}`；同时`tables-math.css`已内置`mjx-container[jax="SVG"] > svg { overflow: visible; }`防止macOS带圈符号被SVG `viewBox`裁剪。
- **补丁2（`--enhance`）**：优先将同目录`./astrapage-enhance.js`（源码仓中回退至`typora-astrapage/enhance/astrapage-enhance.js`）作为伴生文件直接复制到入口HTML同目录（macOS为`TypeMark/astrapage-enhance.js`，Windows/Linux为`resources/astrapage-enhance.js`），并在最后一个`</body>`前插入`<!-- astrapage-patch:enhance:start v1 --><script src="./astrapage-enhance.js" defer></script><!-- astrapage-patch:enhance:end -->`。将脚本置于同目录并以相对路径`./astrapage-enhance.js`引入，可彻底规避macOS `WKWebView`对`TypeMark/`目录外`file:///`路径的跨目录沙盒拦截，且可通过安全哈希算法256位（Secure Hash Algorithm 256-bit, SHA-256）校验伴生脚本是否与源码同步。
- **版本化哈希备份**：首次应用时按`backups/<版本>-<原始SHA256前8位>/<文件名>`原子写入原始入口HTML并记录`manifest.json`，永不覆盖已有版本备份；重复执行`apply`完全幂等，不会重复注入。

#### 2. 常用命令与旧版手动Python补丁迁移

仅下载`astrapage-typora-theme.zip`的用户（**无需克隆仓库**）可直接执行已解压到Typora主题目录的`patch-typora.mjs`：

```bash
# 直接运行已解压压缩包中的脚本（无需克隆仓库）
# macOS示例：
node "$HOME/Library/Application Support/abnerworks.Typora/themes/astrapage/patch-typora.mjs" apply --pifont
node "$HOME/Library/Application Support/abnerworks.Typora/themes/astrapage/patch-typora.mjs" apply --all

# 跨平台通用形式（将 <Typora主题目录> 替换为本机路径，如 %APPDATA%\Typora\themes 或 ~/.config/Typora/themes）：
node "<Typora主题目录>/astrapage/patch-typora.mjs" status
node "<Typora主题目录>/astrapage/patch-typora.mjs" apply --all --dry-run
node "<Typora主题目录>/astrapage/patch-typora.mjs" apply --pifont
node "<Typora主题目录>/astrapage/patch-typora.mjs" apply --enhance
node "<Typora主题目录>/astrapage/patch-typora.mjs" apply --all
node "<Typora主题目录>/astrapage/patch-typora.mjs" restore --all
```

若已克隆本源码仓，也可在仓库根目录直接执行相同子命令：

```bash
# 查看精确修改范围与完整帮助
node typora-astrapage/scripts/patch-typora.mjs --help

# 检查当前Typora版本、补丁状态、伴生脚本SHA-256、备份完整性与macOS codesign状态
node typora-astrapage/scripts/patch-typora.mjs status

# 干跑预览（打印计划操作与差异，绝不写入磁盘）
node typora-astrapage/scripts/patch-typora.mjs apply --all --dry-run

# 仅启用\ding{...}（pifont）、仅启用实时增强，或同时启用两项
node typora-astrapage/scripts/patch-typora.mjs apply --pifont
node typora-astrapage/scripts/patch-typora.mjs apply --enhance
node typora-astrapage/scripts/patch-typora.mjs apply --all

# 单独移除某一补丁，或完整还原字节级原始入口HTML并删除伴生脚本
node typora-astrapage/scripts/patch-typora.mjs restore --enhance
node typora-astrapage/scripts/patch-typora.mjs restore --pifont
node typora-astrapage/scripts/patch-typora.mjs restore --all

# 自定义Typora安装目录、入口HTML或备份目录
node typora-astrapage/scripts/patch-typora.mjs status --app "/Applications/Typora.app" --backup-dir "/path/to/backup"
```

> **从旧版手动Python `pifont`脚本平滑迁移**：若此前已通过本地Python脚本修改过`TypeMark/index.html`（哨兵标记外存在未受管的`Configuration.create('pifont'`或`mathPackages`中的`'pifont'`），`status`会明确报告`pifont: legacy-unmanaged`，且`apply --pifont`会拒绝重复注入。您可任选其一：
> 1. 若保留有**同一Typora版本**的原始备份，先还原备份（如`cp ~/Downloads/typora-index.html.bak /Applications/Typora.app/Contents/Resources/TypeMark/index.html`）再执行`apply`；
> 2. 或直接传入`--migrate-legacy`（如`node "<Typora主题目录>/astrapage/patch-typora.mjs" apply --all --migrate-legacy`或源码仓中执行`node typora-astrapage/scripts/patch-typora.mjs apply --all --migrate-legacy`），工具会自动剥离旧版`mathPackages`追加项与旧版`pifont`代码块，将洁净原始HTML存入版本化备份后应用受管哨兵补丁（可先加`--dry-run`预览）。

#### 3. Typora升级与macOS代码签名标准工作流

修改`/Applications/Typora.app/Contents/Resources/TypeMark/index.html`或新增同目录伴生文件会破坏macOS应用包的`codesign`封签（本地已安装应用仍可启动，但Sparkle增量更新可能因封签校验回退为全量覆盖更新）。**切勿对Typora应用包盲目执行`codesign --force --deep --sign -`**，否则会覆写嵌套Sparkle辅助组件的权限配置。

推荐的标准升级工作流为**`restore` → 升级Typora → `apply`**（以下示例以解压后的`<Typora主题目录>/astrapage/patch-typora.mjs`为例，源码仓用户可替换为`typora-astrapage/scripts/patch-typora.mjs`）：

1. **升级前还原**：执行`node "<Typora主题目录>/astrapage/patch-typora.mjs" restore --all`，字节级还原原始入口HTML并删除`astrapage-enhance.js`伴生文件，使macOS恢复完整原始`codesign`状态。
2. **正常升级Typora**：通过Sparkle或官方安装包完成升级。
3. **升级后重新应用**：执行`node "<Typora主题目录>/astrapage/patch-typora.mjs" apply --all`，工具会自动为新版本创建独立的版本化备份并注入补丁。

若在未先`restore`的情况下直接升级了Typora，`status`会自动识别并报告`wiped-by-upgrade`；此时`restore`会默认拒绝跨版本回滚（防止旧版HTML覆盖新版资源，仅在显式指定`--force`时才允许强制回滚），直接重新运行`apply --all`即可为新版本建立备份并恢复全部补丁。

### 方案C：通过`obgnail/typora_plugin`接入实时增强（仅限Windows/Linux Electron版）

> **平台限制与侵入性说明**：社区插件框架[obgnail/typora_plugin](https://github.com/obgnail/typora_plugin)面向**Windows/Linux Electron版Typora**（依赖渲染进程内Node.js `reqnode()`接口），**官方不支持macOS**（macOS版Typora为原生Cocoa + `WKWebView`，无内置Node.js运行时，`typora-plugin-adapter.js`在macOS上无法原生运行）。同时，**`obgnail/typora_plugin`本身也是应用内资源注入层**——其安装器会向`resources/window.html`注入`<script src="./plugin/index.js" defer="defer"></script>`并在Typora升级时被覆盖，并非零侵入或升级免疫。macOS用户请直接使用上文**方案B（`patch-typora.mjs`）**或**方案A（HTML导出注入）**。

如果你已在Windows或Linux环境安装`obgnail/typora_plugin`，并希望通过其插件体系加载AstraPage交互增强（避免额外修改`window.html`）：

1. 将`<主题目录>/astrapage/typora-plugin-adapter.js`（或源码仓`enhance/typora-plugin-adapter.js`）复制为`<typora_plugin>/plugin/custom/plugins/astrapageEnhance.js`。
2. 将`<主题目录>/astrapage/astrapage-enhance.js`（或源码仓`enhance/astrapage-enhance.js`）复制到同一目录`<typora_plugin>/plugin/custom/plugins/astrapage-enhance.js`。
3. 在`<typora_plugin>/plugin/global/settings/custom_plugin.user.toml`中追加以下Tom的显式最小化语言（Tom's Obvious Minimal Language, TOML）配置，并建议禁用`typora_plugin`自带的`fence_enhance`以免与AstraPage代码块工具栏冲突：

```toml
[astrapageEnhance]
name = "AstraPage 交互增强"
enable = true
hide = false
order = 1
script_path = ""
```

4. 重启Typora即可生效。在实时编辑模式下，代码块与引用折叠均采用非破坏性覆层（绝不改动编辑器原始文本，光标移入时自动展开），图片灯箱支持悬停`放大`按钮或`Alt+Click`触发，避免与Typora原生图片语法编辑冲突。

### 方案D：手动引入同目录伴生脚本（不推荐，优先用方案B）

若不使用`patch-typora.mjs`或`typora_plugin`，也可手动将`astrapage-enhance.js`复制到对应平台的入口HTML**同一目录**（macOS为`/Applications/Typora.app/Contents/Resources/TypeMark/astrapage-enhance.js`，Windows/Linux为`<Typora>/resources/astrapage-enhance.js`），并在入口HTML（macOS为`TypeMark/index.html`，Windows/Linux为`resources/window.html`）末尾`</body>`前插入相对路径脚本标签（切勿在macOS使用指向外部目录的绝对`file:///`路径，否则会被`WKWebView`沙盒拦截；且Typora升级后会覆盖入口HTML）：

```html
<script src="./astrapage-enhance.js" defer></script>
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
| 引用块、嵌套引用与五类提示框 | 完整对齐（默认隐藏SVG图标） | 启用GitHub Style Alerts | 自动折叠长引用/含富媒体引用；桥接`> [!note] 行内副标题`与美国信息交换标准代码（American Standard Code for Information Interchange, ASCII）框线表 |
| 智能表格分类与宽表预览弹窗 | 完整提供圆角卡片、分栏线及`kv`/`two-col`/`grid`样式 | 原生表格编辑栏防裁剪 | 复刻`classifyTable()`设置`data-table-kind`与`data-cols`；悬停`放大表格`弹窗（`80%–200%`缩放、吸顶表头） |
| 图片边框阴影与灯箱缩放预览 | 居中圆角阴影、悬停发光及`#left`/`#no-border`/`#no-zoom`修饰符 | 配置图片路径规则 | 全屏灯箱（`1x–4x`滚轮光标缩放、拖拽平移、`1:1 放大`/`复位`、噪声标题过滤、键盘焦点陷阱） |
| 行内与块级数学公式（含`\ding{...}`） | 对齐`--ap-math-fg`配色、横向滚动容器与`svg { overflow: visible; }`防带圈符号裁剪 | 启用Inline Math | 可选`patch-typora.mjs --pifont`注入46个`pifont`符号（实时预览、HTML与PDF导出均与博客KaTeX一致） |
| 大纲、行内目录与阅读进度条 | 侧边栏大纲与`[TOC]`卡片样式对齐 | 打开View → Outline | HTML导出模式注入顶部阅读进度条与`>= 1340px`右侧悬浮目录（滚动高亮追踪） |
| 任务列表、脚注、`<details>`与Mermaid | GitHub风格Markdown（GitHub Flavored Markdown, GFM）任务复选框、脚注区、折叠详情与图表容器全适配 | 启用Diagrams | 打印/PDF导出自动强制展开折叠内容并隐藏浮层用户界面（User Interface, UI） |
