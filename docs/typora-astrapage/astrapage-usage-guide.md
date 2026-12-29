# AstraPage Typora主题开放使用指南

AstraPage是一套面向Typora 1.8–1.10+的开源浅色与深色双模式主题套件，源于当前Astro技术博客的排版与阅读体系，致力于在本地写作、超文本标记语言（HyperText Markup Language, HTML）导出与便携式文档格式（Portable Document Format, PDF）打印场景中提供克制、清晰、与网页端高度一致的视觉及交互体验。

本文档面向所有使用或希望定制AstraPage的用户编写，既涵盖零门槛开箱安装，也开放完整的设计令牌、模块结构与二次扩展方法，你可以按自己的写作流程自由裁剪或改造。

> 若需查阅本地主题源码与文档导出规则的历史变更日志，请参见[`theme-export-change-log.md`](./theme-export-change-log.md)。

---

## 1. 设计理念与能力分层

AstraPage采用**“纯层叠样式表（Cascading Style Sheets, CSS）主题 + Typora原生偏好设置 + 可选JavaScript交互增强”**三层渐进架构。你可以只安装第一层获得极简稳定的静态排版，也可以按需开启后续两层获得完整网页级交互能力：

| 层次 | 依赖要求 | 涵盖的核心体验 |
| --- | --- | --- |
| **第1层：纯CSS主题**（必选） | 仅解压2个CSS文件，零外部依赖、零网络字体请求 | 浅/深双色板（`#fdfdfd`/`#006cac`与`#18181b`/`#67e8f9`）、`736px`正文版心、标志性斜体`H3`、虚线下划线链接、`Min Light`/`Night Owl`语法高亮、纯CSS智能多列表格卡片、五类GitHub提示框、无边框基线对齐数学公式、圆角阴影图片、深色无闪白侧边栏与打印/PDF排版优化 |
| **第2层：Typora偏好设置**（推荐） | 仅勾选Typora自带开关 | 启用行内公式、GitHub风格提示框、Mermaid图表、上下标/高亮、代码块不自动折行与大纲侧边栏 |
| **第3层：JavaScript增强器**（按需可选） | 粘贴HTML导出片段，或挂载`typora_plugin` | 4行以上代码块折叠与一键复制、`file="path"`绿点文件名徽章、Shiki增删与词高亮标注、长引用与`> [!note] 行内副标题`提示框折叠桥接、图片全屏灯箱（`1x–4x`缩放/拖拽）、宽表放大预览弹窗（`80%–200%`缩放/吸顶表头）、HTML导出顶部阅读进度条与宽屏侧边目录（Table of Contents, TOC）、中英文用户界面（User Interface, UI）自动适配 |

---

## 2. 安装方式

### 方式一：压缩包直接解压安装（最推荐，零环境依赖）

直接使用仓库中的预打包归档文件[`typora-astrapage/astrapage-typora-theme.zip`](../../typora-astrapage/astrapage-typora-theme.zip)。该压缩包**不包含外层冗余目录**，且内置的浅色与深色样式均已内联打包为单文件CSS，可避免部分Typora版本导出HTML/PDF时复制主题到`/tmp`导致相对`@import`失效的问题。

1. 打开Typora，进入**偏好设置 → 外观 → 打开主题文件夹**（英文界面为`Preferences → Appearance → Open Theme Folder`）。
2. 将`astrapage-typora-theme.zip`直接解压到主题文件夹根目录，解压后顶层结构如下：

```text
<Typora主题目录>/
├── astrapage.css                   # 独立单文件浅色主题（菜单显示为 Astrapage）
├── astrapage-dark.css              # 独立单文件深色主题（菜单显示为 Astrapage Dark）
└── astrapage/                      # Typora自动忽略子目录，不会污染主题菜单
    ├── astrapage-enhance.js        # 可选交互增强脚本（兼容导出与实时编辑）
    ├── typora-plugin-adapter.js    # obgnail/typora_plugin插件适配器
    ├── export-append-body.html     # HTML导出注入片段（直接粘贴到导出设置）
    ├── demo.md                     # 全特性验收与示例文档
    └── README.md                   # 包内速查手册
```

3. 各操作系统（Operating System, OS）快捷解压命令：
   - **Windows（PowerShell）**（或右键“解压到当前文件夹”）：
     ```powershell
     Expand-Archive -Path .\astrapage-typora-theme.zip -DestinationPath "$env:APPDATA\Typora\themes" -Force
     ```
   - **Linux**：
     ```bash
     unzip -o astrapage-typora-theme.zip -d ~/.config/Typora/themes
     ```
   - **macOS**（推荐使用终端解压；若用访达双击，访达会自动多建一层同名文件夹，需将内层的`astrapage.css`、`astrapage-dark.css`和`astrapage/`移回`themes`根目录）：
     ```bash
     unzip -o astrapage-typora-theme.zip -d "$HOME/Library/Application Support/abnerworks.Typora/themes"
     ```
4. 完全退出并重启Typora，在菜单栏**主题（Themes）**中选择**Astrapage**（浅色）或**Astrapage Dark**（深色）。

### 方式二：命令行一键构建并安装（适合本地克隆仓库的用户）

仓库提供零依赖Node.js命令行接口（Command-Line Interface, CLI）工具[`typora-astrapage/scripts/bundle.mjs`](../../typora-astrapage/scripts/bundle.mjs)：

```bash
# 重新打包 standalone/ 与压缩包，并自动安装到当前OS的Typora主题目录
node typora-astrapage/scripts/bundle.mjs --install

# 安装到指定主题目录
node typora-astrapage/scripts/bundle.mjs --install --target /path/to/Typora/themes

# 安装模块化多文件版（便于在主题目录直接热改单个CSS模块）
node typora-astrapage/scripts/bundle.mjs --install --modular
```

### 方式三：手动复制安装

若希望手工管理文件，可直接复制[`typora-astrapage/standalone/astrapage.css`](../../typora-astrapage/standalone/astrapage.css)与[`typora-astrapage/standalone/astrapage-dark.css`](../../typora-astrapage/standalone/astrapage-dark.css)到各平台默认主题目录：

| 平台 | 默认Typora主题目录 |
| --- | --- |
| macOS | `~/Library/Application Support/abnerworks.Typora/themes` |
| Windows | `%APPDATA%\Typora\themes` |
| Linux | `~/.config/Typora/themes` |

### 关于菜单名称与深浅色自动切换

Typora 1.x要求主题CSS文件名必须全小写且仅使用连字符（`-`），并自动将连字符拆分为标题大小写，因此菜单中会显示为**Astrapage**和**Astrapage Dark**。

- **macOS**：前往`Preferences → Appearance → Use separate theme in dark mode`，浅色选`Astrapage`、深色选`Astrapage Dark`，即可随系统深浅色自动切换。
- **Windows / Linux**：直接在`Themes`菜单手动切换`Astrapage`与`Astrapage Dark`。

---

## 3. 推荐的Typora偏好设置

安装主题后，建议一次性在Typora偏好设置中完成以下勾选：

- **Markdown → 语法支持（Syntax Support）**：
  - 勾选**内联公式（Inline Math）**，启用`$...$`行内公式渲染
  - 勾选**GitHub风格提示（GitHub Style Alerts）**，原生支持五类提示框
  - 勾选**图表（Diagrams）**，支持Mermaid等图表
  - 勾选**下标（Subscript）**、**上标（Superscript）**与**高亮（Highlight）**
- **Markdown → 代码块（Code Fences）**：
  - 取消勾选**代码块自动换行（Auto Wrap Long Lines）**，保留横向滚动以对齐技术文档阅读习惯
  - 可按个人习惯决定是否勾选**显示行号（Show Line Numbers）**，浅/深色行号槽均已适配
- **视图（View）**：
  - 开启**大纲（Outline）**侧边栏（macOS快捷键`Cmd+Ctrl+1`，Windows/Linux快捷键`Ctrl+Shift+1`），层级缩进与当前高亮项已与博客右侧TOC对齐

---

## 4. Markdown写作与排版特性指南

无论是用于写博客、技术设计文档、论文精读笔记还是团队方案，下列语法均已获得AstraPage完整支持。你可以直接在Typora打开压缩包附带的`astrapage/demo.md`（源码位于[`typora-astrapage/demo.md`](../../typora-astrapage/demo.md)）逐项体验。

### 4.1 标题与YAML前置元数据

- 文档开头的YAML标记语言（YAML Ain't Markup Language, YAML）前置元数据块会渲染为低干扰等宽卡片；在HTML增强导出模式下，若前置元数据包含`title:`、`pubDatetime:`、`tags:`且正文未重复写`H1`，会自动生成博客同款强调色顶部标题区。
- 推荐正文标题从`H2`开始向下递增（`H2`粗体、`H3`标志性斜体、`H4`紧凑小节标题），避免跳级。

### 4.2 代码块、文件名徽章与行标注

所有代码块建议标注语言标识（如`ts`、`python`、`bash`、`json`）。若启用了第3层增强脚本，还可直接使用以下扩展语法：

````markdown
```ts file="src/demo.ts"
export function greet(name: string) {
  const oldMsg = "hi"; // [!code --]
  const newMsg = `hello, ${name}`; // [!code ++]
  return newMsg; // [!code highlight]
}
```
````

- `file="path/to/file"`：顶部悬浮显示带绿点的文件名徽章，并保持基础语言语法高亮正常。
- `// [!code ++]`、`// [!code --]`、`// [!code highlight]`、`// [!code word:关键字]`：支持行级增删、整行高亮与词级高亮（Python/Shell中可用`# [!code ...]`）。
- 4行及以上代码块支持一键折叠与复制；实时编辑模式下光标移入会自动展开，不改动原始文本。

### 4.3 五类GitHub提示框与行内副标题

原生支持`NOTE`、`TIP`、`IMPORTANT`、`WARNING`、`CAUTION`五类提示框（默认隐藏可缩放矢量图形（Scalable Vector Graphics, SVG）图标以保持克制，可通过`user.css`开启）：

```markdown
> [!NOTE]
> 标准提示框内容。

> [!TIP]
> 最佳实践或效率建议。
```

若启用了增强脚本，还支持博客中常见的**行内副标题写法**（如`> [!note] 运行输出说明`）以及提示框内嵌美国信息交换标准代码（American Standard Code for Information Interchange, ASCII）框线表，同时对超过3行或包含代码/表格/图片的长引用提供折叠能力。

### 4.4 表格与对齐

- 表格自动以圆角卡片呈现，支持Markdown列对齐语法（`:---`左对齐、`:---:`居中、`---:`右对齐）。
- 即使在**纯CSS（无脚本）模式**下，2列表与3列及以上多列表也会自动应用合理最小列宽与中日韩文字（Chinese, Japanese, and Korean, CJK）表头防断词策略，宽表自动横向滚动，不会挤压成单字竖排。
- 启用增强脚本后，会自动识别键值（Key-Value, KV）表、双列表与网格多列表，并在悬停时提供`放大表格`弹窗（支持`80%–200%`滚轮缩放与吸顶表头）。

### 4.5 数学公式（兼顾Typora与Astro/KaTeX）

行内公式与块级公式均采用无边框透明渲染、严格保持基线对齐并在行内公式两侧提供适度留白。为了保证同一篇Markdown文档在Typora（MathJax）与网页博客（`remark-math` + KaTeX）中零差异渲染，请遵守三条约定：

1. **紧贴`$`定界符**：行内公式首尾不要留空格，写作`$x_i = 0$`，不要写作`$ x_i = 0 $`。
2. **段内使用单`$`**：段落中嵌入的公式一律使用单`$...$`；`$$...$$`仅用于独立成段的块级公式。
3. **使用标准LaTeX命令**：避免在公式中直接粘贴原始Unicode数学斜体字符（如`𝜃`、`𝑤`、`𝜕`），统一使用`\theta`、`w`、`\partial`；中文说明写在`\text{...}`内。

### 4.6 图片修饰符与灯箱

普通Markdown图片自动居中并带细边框与轻阴影。纯CSS支持以下统一资源定位符（Uniform Resource Locator, URL）哈希修饰符微调单张图片外观（不影响外部图床地址解析）：

```markdown
![左对齐无阴影示例](https://example.com/demo.png#left)
![去除边框](https://example.com/demo.png#no-border)
![去除阴影](https://example.com/demo.png#no-shadow)
![禁用灯箱放大](https://example.com/demo.png#no-zoom)
```

启用增强脚本后，在HTML导出页点击图片（实时编辑模式下悬停点击放大按钮或`Alt+Click`）即可打开全屏灯箱，支持`1x–4x`滚轮光标缩放、拖拽平移、`1:1`原尺寸切换与`Esc`/`+`/`-`/`0`快捷键。

---

## 5. 文档导出与交互增强配置

### 5.1 导出为交互式单页HTML（零侵入，最推荐）

纯CSS已确保直接导出的HTML具备完整排版与卡片表格。若想让导出的HTML同时具备代码折叠/复制、引用折叠、图片灯箱、宽表弹窗、顶部阅读进度条与宽屏右侧TOC：

1. 打开压缩包解压出的`<Typora主题目录>/astrapage/export-append-body.html`（源码路径：[`typora-astrapage/standalone/export-append-body.html`](../../typora-astrapage/standalone/export-append-body.html)），全选复制全部内容。
2. 在Typora中进入**偏好设置 → 导出 → HTML**（`Preferences → Export → HTML`）。
3. 将内容粘贴到**在`<body />`中附加（Append in `<body />`）**文本框中保存。
4. 此后所有HTML导出都会自动携带交互能力，且升级Typora不会覆盖该配置。

### 5.2 导出为PDF或直接打印

AstraPage在`export.css`中内置完整的`@media print`规则，无需额外配置即可实现：

- 自动强制展开所有已折叠的代码块与引用块，避免导出残缺内容；
- 自动隐藏交互按钮、浮层弹窗、顶部进度条与侧边目录；
- 宽表与宽公式取消滚动裁剪，长表格跨页自动重复表头，标题后避免孤立换页。

### 5.3 在Typora实时编辑中启用交互增强（可选）

- **方案A：通过`obgnail/typora_plugin`挂载（推荐，不修改Typora安装包）**
  1. 将`<主题目录>/astrapage/typora-plugin-adapter.js`复制为`<typora_plugin>/plugin/custom/plugins/astrapageEnhance.js`。
  2. 将`<主题目录>/astrapage/astrapage-enhance.js`复制到同一目录`<typora_plugin>/plugin/custom/plugins/astrapage-enhance.js`。
  3. 在`<typora_plugin>/plugin/global/settings/custom_plugin.user.toml`中追加以下Tom的显式最小化语言（Tom's Obvious Minimal Language, TOML）配置并重启Typora：
     ```toml
     [astrapageEnhance]
     name = "AstraPage 交互增强"
     enable = true
     hide = false
     order = 1
     script_path = ""
     ```
- **方案B：直接注入`window.html`（无第三方插件时备选）**
  在Typora应用目录的`window.html`末尾`</body>`前添加一行脚本引用（注意：Typora软件升级后会覆盖`window.html`，升级后需重新补加）：
  ```html
  <script src="file:///ABSOLUTE/PATH/TO/astrapage-enhance.js" defer></script>
  ```

---

## 6. 开放式自定义与二次扩展

AstraPage将所有可调样式抽离为统一的`--ap-*`设计令牌，你可以**在不触碰核心主题文件的前提下**安全覆盖，也可以基于模块化源码进行深度二次开发。

### 6.1 通过`user.css`零侵入定制

在Typora主题目录新建以下任意文件（Typora会自动加载并叠加在主题之后）：

- `astrapage.user.css`：仅作用于浅色主题`Astrapage`
- `astrapage-dark.user.css`：仅作用于深色主题`Astrapage Dark`
- `base.user.css`：对所有主题全局生效

常用可覆盖令牌速查表：

| CSS变量 | 浅色默认值 | 深色默认值 | 作用说明 |
| --- | --- | --- | --- |
| `--ap-content-max-width` | `48rem` | `48rem` | 正文栏最大宽度（含左右`1rem`内边距，对应`736px`净宽） |
| `--ap-bg` | `#fdfdfd` | `#18181b` | 页面画布主背景色 |
| `--ap-fg` | `#282728` | `#f4f4f5` | 正文与标题主文字色 |
| `--ap-accent` | `#006cac` | `#67e8f9` | 标题、链接悬停、引用竖条、列表标记与大纲激活强调色 |
| `--ap-muted` | `#e6e6e6` | `#27272a` | 行内代码底色、表头与折叠条混合色 |
| `--ap-border` | `#ece9e9` | `#3f3f46` | 边框、分割线、图片与表格外框色 |
| `--ap-math-fg` | `#171717` | `#ffffff` | 数学公式前景色 |
| `--ap-font-body` | 系统无衬线栈 | 系统无衬线栈 | 正文字体栈 |
| `--ap-font-mono` | 系统等宽栈 | 系统等宽栈 | 代码块与行内代码字体栈 |
| `--ap-alert-icon-display` | `none` | `none` | 提示框SVG图标显示开关（改为`inline-flex`即可恢复图标） |
| `--ap-code-italic` | `normal` | `normal` | 代码注释/关键字斜体开关（改为`italic`启用Night Owl斜体） |
| `--ap-alert-note`等5项 | `#0969da`等 | `#58a6ff`等 | 分别定制`note`/`tip`/`important`/`warning`/`caution`主题色 |

**实用定制配方示例**（直接粘贴到`base.user.css`或`astrapage.user.css`按需删改）：

```css
:root {
  /* 配方1：宽屏写作视野（例如27寸显示器） */
  --ap-content-max-width: 56rem;

  /* 配方2：恢复GitHub提示框图标 + 开启Night Owl代码斜体 */
  --ap-alert-icon-display: inline-flex;
  --ap-code-italic: italic;

  /* 配方3：自定义中英混排字体与编程连字字体 */
  --ap-font-body: "Inter", "PingFang SC", "Noto Sans CJK SC", sans-serif;
  --ap-font-mono: "JetBrains Mono", "Fira Code", monospace;
}
```

### 6.2 基于源码模块化扩展与重新打包

若你希望深度改造排版细节或适配自己的博客体系，源码位于[`typora-astrapage/`](../../typora-astrapage/)，各模块职责清晰、互不耦合：

- `astrapage/tokens-light.css`、`tokens-dark.css`：浅/深色令牌与Typora内置界面变量
- `astrapage/typography.css`：画布、前置元数据、标题、段落、链接、列表、GitHub风格Markdown（GitHub Flavored Markdown, GFM）任务清单、引用、提示框、图片、脚注、行内`[TOC]`与`<details>`
- `astrapage/code.css`、`syntax-light.css`、`syntax-dark.css`：代码块容器、CodeMirror 5完整语法令牌映射与源码模式
- `astrapage/tables-math.css`：表格卡片、纯CSS多列布局、实时编辑弹出层与MathJax公式排版
- `astrapage/chrome.css`：侧边栏、大纲、文件树、快速打开、菜单、弹窗与搜索条
- `astrapage/widgets.css`：交互增强器专属样式
- `astrapage/export.css`：HTML导出与`@media print`分页规则

> **扩展开发约束**：`astrapage/*.css`子模块内不要再写嵌套`@import`或相对路径`url(...)`（图标统一使用内联`data:image/svg+xml`），以保证单文件打包与导出安全。

修改完源码后，运行以下两条命令即可同步重建`standalone/`与`astrapage-typora-theme.zip`并校验产物完整性：

```bash
node typora-astrapage/scripts/bundle.mjs
node typora-astrapage/scripts/bundle.mjs --check
```

---

## 7. 常见问题解答

以下为高频常见问题解答（Frequently Asked Questions, FAQ）：

1. **解压后在Typora主题菜单里看不到Astrapage？**
   - 检查主题文件夹根目录是否直接存在`astrapage.css`与`astrapage-dark.css`（macOS访达双击常会多套一层`astrapage-typora-theme/`文件夹，需把里面的文件移出来），然后完全退出并重启Typora。
   - 切勿手动重命名为包含大写字母的`AstraPage.css`，Typora 1.x会忽略含大写字母的主题文件。
2. **导出HTML或PDF后样式丢失？**
   - 请确认安装的是压缩包内的**单文件版**（或`standalone/`中的文件），而非仅复制了含相对`@import`的模块化入口文件而漏掉`astrapage/`子目录。
3. **行内公式`$...$`没有渲染，直接显示源码？**
   - 检查Typora偏好设置是否勾选`Markdown → Inline Math`（勾选后需重启Typora）。
   - 检查公式首尾是否误加了空格（如`$x + 1 $`），或在段内误写了`$$...$$`。
4. **纯CSS安装后表格、提示框能正常显示吗？必须装增强脚本吗？**
   - 不必须。纯CSS主题已自带完整视觉样式、圆角表格卡片、纯CSS多列防挤压排版与五类提示框；只有当你需要代码/引用折叠、图片灯箱、宽表弹窗、行内副标题提示框或HTML导出悬浮TOC时才需要启用增强脚本。
5. **升级主题后，交互增强脚本需要更新吗？**
   - 若使用了HTML导出注入，更新主题后建议重新复制新版`astrapage/export-append-body.html`覆盖粘贴到`Append in <body />`；若使用了`typora_plugin`，覆盖替换插件目录中的`astrapage-enhance.js`并重启Typora即可。

---

## 8. 维护与开放演进

- **变更追踪**：本地主题与导出规则的每次迭代均记录于[`theme-export-change-log.md`](./theme-export-change-log.md)。
- **验收基准**：每次自定义或升级后，建议用[`typora-astrapage/demo.md`](../../typora-astrapage/demo.md)同时检查实时预览、HTML导出与PDF打印效果。
- **开放定制**：你可以自由基于本主题调整字体、色板与版心宽度，或将其复用到其他基于Astro、Hexo、Hugo与VitePress的Markdown写作工作流中。
