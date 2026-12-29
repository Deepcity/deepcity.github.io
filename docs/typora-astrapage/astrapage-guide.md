# AstraPage Typora主题

AstraPage是一套面向Typora 1.8–1.10+的开源浅色与深色双模式主题套件，源于当前Astro技术博客的排版与阅读体系，致力于在本地提供与网页端高度一致的视觉及交互体验。

> 相关安装使用说明见[`theme-export-install-guide.md`](./theme-export-install-guide.md)；主题包内参考手册见[`typora-astrapage/README.md`](../../typora-astrapage/README.md)。

---

## 推荐的Typora偏好设置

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

## 涉及对Typora本身的修改

为达到与网站一致的效果，需要对 typora 的一些文件进行修改。由于对 typora 原有文件进行了修改，可能会影响 typora 原有功能，若发现有相关问题，请联系我或在仓库中提出 issue（包括对其他主题产生影响）。

会受脚本影响的文件如，标注 New 的为新增文件：

- `/Applications/Typora.app/Contents/Resources/TypeMark/index.html`
- `Applications/Typora.app/Contents/Resources/TypeMark/astrapage-enhance.js`（New）
- `~/Library/Application Support/abnerworks.Typora/astrapage-patches/manifest.json`（New）

目前实现了以下功能

1. 对 $/ding{}$ 等命令的适配
2. 对图片、表格的放缩显示
3. 对引用的折叠

### 关于菜单名称与深浅色自动切换

Typora 1.x要求主题CSS文件名必须全小写且仅使用连字符（`-`），并自动将连字符拆分为标题大小写，因此菜单中会显示为**Astrapage**和**Astrapage Dark**。

- **macOS**：前往`Preferences → Appearance → Use separate theme in dark mode`，浅色选`Astrapage`、深色选`Astrapage Dark`，即可随系统深浅色自动切换。
- **Windows / Linux**：直接在`Themes`菜单手动切换`Astrapage`与`Astrapage Dark`。
