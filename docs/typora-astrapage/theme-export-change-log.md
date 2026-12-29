# AstraPage本地主题与文档导出修改记录

本文档由作者人工持续维护，用于记录对AstraPage本地Typora主题源码、超文本标记语言（HyperText Markup Language, HTML）与便携式文档格式（Portable Document Format, PDF）导出规则、交互增强脚本、打包分发产物，以及为保证双端一致而同步修改的Astro站点样式的所有变更。

> 相关开放使用说明见[`astrapage-usage-guide.md`](./astrapage-usage-guide.md)；主题包内参考手册见[`typora-astrapage/README.md`](../../typora-astrapage/README.md)。

---

## 1. 维护约定与更新流程

### 1.1 记录范围

只要对以下任一环节做出修改，均应在本文件顶部（时间倒序）追加一条记录：

- 本地主题层叠样式表（Cascading Style Sheets, CSS）模块：`typora-astrapage/astrapage/*.css`、`typora-astrapage/astrapage.css`、`typora-astrapage/astrapage-dark.css`
- HTML与PDF导出及打印规则：`typora-astrapage/astrapage/export.css`、`typora-astrapage/standalone/export-append-body.html`
- 交互增强脚本与插件适配：`typora-astrapage/enhance/astrapage-enhance.js`、`typora-astrapage/enhance/typora-plugin-adapter.js`
- 打包与分发产物：`typora-astrapage/scripts/bundle.mjs`、`typora-astrapage/standalone/*`、`typora-astrapage/astrapage-typora-theme.zip`
- 为保持与本地导出1:1对齐而同步调整的博客站点样式或渲染插件：`src/styles/global.css`、`src/styles/typography.css`、`src/utils/rehype/*`

### 1.2 每次修改后的标准操作清单

1. **修改源码**：优先修改`typora-astrapage/astrapage/*.css`或`typora-astrapage/enhance/*.js`，不要直接手改`standalone/`生成物。
2. **重建单文件与压缩包**：在仓库根目录执行打包命令，同步更新`standalone/`与`astrapage-typora-theme.zip`：
   ```bash
   node typora-astrapage/scripts/bundle.mjs
   node typora-astrapage/scripts/bundle.mjs --check
   ```
3. **同步到本机Typora**：重新解压`typora-astrapage/astrapage-typora-theme.zip`至本机Typora主题目录，或直接运行`node typora-astrapage/scripts/bundle.mjs --install`。若本次改动涉及`astrapage-enhance.js`，还需将新生成的`export-append-body.html`重新粘贴到Typora的`Preferences → Export → HTML → Append in <body />`。
4. **本地实测导出样稿**：在Typora中打开`typora-astrapage/demo.md`（及1–2篇真实长文），分别检查浅色/深色实时编辑、纯CSS HTML导出、增强HTML导出与PDF打印效果。
5. **仓库持续集成（Continuous Integration, CI）校验**：运行`pnpm run lint`、`pnpm run format:check`、`pnpm run test`、`pnpm run build`与`pnpm run verify:site`（修改站点样式时必跑）。
6. **追加维护记录**：按下方模板在本文件“修改历史”顶部新增一条记录。

---

## 2. 人工追加记录模板

复制以下Markdown模板，粘贴到“3. 修改历史”最上方并填写：

```markdown
## YYYY-MM-DD <变更标题>

- **影响范围**：[ ] 本地实时主题  [ ] 纯CSS HTML导出  [ ] 增强HTML导出  [ ] PDF打印  [ ] 压缩包分发  [ ] Astro站点同步
- **关联构建产物**：`astrapage-typora-theme.zip`（大小：`<bytes>`，SHA-256：`<hash>`）

### 背景与现象

- 描述在本地Typora实时预览或导出HTML/PDF时观察到的具体问题或需求。

### 本次修改

- `typora-astrapage/astrapage/<file>.css`：说明具体规则变更与原因。
- `typora-astrapage/enhance/astrapage-enhance.js`：说明交互或导出脚本变更（如有）。
- `src/...`：说明站点侧同步变更（如有）。

### 导出与本机同步动作

- [ ] 已运行`node typora-astrapage/scripts/bundle.mjs`并确认`--check`通过
- [ ] 已重新解压/安装主题到本机Typora主题目录
- [ ] 已重新粘贴`export-append-body.html`到Typora导出设置（若脚本有改动）
- [ ] 已更新`typora_plugin`中的`astrapage-enhance.js`（若启用实时插件）

### 验证记录

- 实时预览（浅色/深色）：
- HTML导出（纯CSS/带增强脚本）：
- PDF打印：
- 仓库校验（`bundle.mjs --check`、`lint`、`build`、`verify:site`）：

### 遗留问题与待跟进

- 记录暂未处理的边界情况、人工待决策项或下阶段计划。
```

---

## 3. 修改历史

## 2026-12-29 表格渲染与行内公式双端专项修复

- **影响范围**：[x] 本地实时主题  [x] 纯CSS HTML导出  [x] 增强HTML导出  [x] PDF打印  [x] 压缩包分发  [x] Astro站点同步
- **关联构建产物**：`typora-astrapage/astrapage-typora-theme.zip`（109,965字节，安全散列算法256位（Secure Hash Algorithm 256-bit, SHA-256）：`4e57583560adfde81b6ae7301f97acb395289e7a88f9caa8da43671b92908064`）

### 背景与现象

- **输出主题表格渲染缺陷**：
  - Typora导出HTML默认输出`<figure class="table-figure"><table>`而非`figure.md-table-fig`，导致纯CSS导出丢失圆角卡片外框，启用增强脚本后又出现`56px`双倍外边距。
  - 纯CSS（无脚本）直装模式下缺少列宽与换行兜底规则，多列宽表在中日韩文字（Chinese, Japanese, and Korean, CJK）表头和窄列处被挤压为每行1–2字；单元格缺少`box-sizing: border-box`导致每列最小宽度膨胀`+30px`，使原本可放下的7列表溢出裁切。
  - `overflow-x: auto; overflow-y: visible`触发CSS规范回退为`overflow-y: auto`，导致实时编辑时的`.md-table-resize-popover`和工具栏被裁切；未排除Typora自带的`.md-grid-board`尺寸选择网格表，造成网格膨胀、深色斑马纹泛白甚至被宽表弹窗误抓取。
  - `th, td { text-align: left }`覆盖Markdown的居中/右对齐属性；深色宽表放大弹窗挂载于`#write`之外，泄漏Typora内置`#f8f8f8`白色斑马纹且丢失行内代码/链接/公式样式；打印模式下宽表保持裁剪且表头直角溢出圆角外框。
- **行内公式双端缺陷**：
  - 输出主题误给`.md-inline-math-container`与`.md-math-container`加上了边框、阴影和不透明背景，使每个行内/块级公式都被套进矩形卡片并在提示框内打出背景补丁；深色模式实时预览浮层`#math-inline-preview`呈白底白字；实时编辑源码`<script>`仅42%对比度；`vertical-align: middle`导致无降部公式基线下沉约`4.9px`；旧版MathJax块级容器字号叠加至`1.2544em`；折叠引用预览将行内公式重复拼接为`$NN$`。
  - Astro站点侧`katex.min.css`未分层导入而自定义覆盖位于`@layer base`内，且`--font-app`指向被注释的未定义字体变量导致声明在计算值阶段失效，造成`\text{}`回退衬线体、行内公式默认`1.21em`过大且紧贴中文、链接悬停不变色，以及`rehype-table-wrapper.mjs`统计公式单元格长度时把隐藏的数学标记语言（Mathematical Markup Language, MathML）节点重复计入。

### 本次修改

- **Typora输出主题（`typora-astrapage/astrapage/`）**：
  - `tables-math.css`：统一`figure.md-table-fig`、`figure.table-figure`、`figure:has(> table)`、`.table-wrapper`与`.ap-table-wrapper`卡片样式并消除嵌套双边距；全表格补齐`box-sizing: border-box`；排除`.md-grid-board`与`.popover table`；新增纯CSS 2列/3+列布局兜底与`th code`断词修复；在`.md-focus`及弹出尺寸框时放开`overflow: visible`；改用`border-collapse: separate`实现实时焦点与打印均不溢出的真实圆角；恢复`align="center"`/`align="right"`对齐。
  - `tables-math.css`（公式部分）：彻底移除`.md-inline-math-container`与`.md-math-container`边框/阴影/不透明背景；补齐深色`#math-inline-preview`及其箭头配色；恢复实时编辑`<script>`高对比度与`.md-expand`轻微底色；移除MathJax可缩放矢量图形（Scalable Vector Graphics, SVG）上的`vertical-align: middle`；行内公式收敛至`1.02em`+`line-height: 0`+`padding-inline: 0.1em`，消除块级叠加；阻断斜体`H3`/粗体`th`样式继承，恢复链接内公式悬停变色，并同步扩展样式至`.ap-table-modal-body`。
  - `typography.css`、`chrome.css`、`code.css`、`export.css`：排除表格容器命中图片`2em`边距；为`.popover`数字输入框、`.code-tooltip`与深色`.md-grid-board`补齐深色适配；打印模式放开`.ap-table-wrapper`、`figure.table-figure`与块级公式溢出裁剪，移除表格外层`break-inside: avoid`（保留行级防断与表头重复），隐藏`#math-inline-preview`。
  - `widgets.css`与`enhance/astrapage-enhance.js`：重置宽表放大弹窗内Typora默认斑马纹并补全行内排版与公式样式；排除`.md-grid-board`与工具栏内部表；复用导出`figure.table-figure`避免双边距并修复单表引用块误加折叠按钮；重写公式纯文本提取消除`$NN$`与3倍计数膨胀；实时模式宽表横向滚动时固定`放大表格`按钮不漂移；新增中英文文档用户界面（User Interface, UI）文案自动识别。
  - `README.md`：在偏好设置章节补充Typora与Astro行内公式定界符兼容约定。
- **Astro博客站点同步（`src/`）**：
  - `src/styles/global.css`：为`--font-app`补全系统无衬线字体回退栈，消除计算值失效问题。
  - `src/styles/typography.css`：将`.app-prose .katex*`覆盖移出`@layer base`以生效；保留原生KaTeX数学字体度量，仅将`.text`/`.textrm`/`.mord.cjk_fallback`切换为正文无衬线栈；行内公式调整为`1.06em`并增加`padding-inline: 0.1em`留白；修复链接内公式继承悬停强调色、移除`ul`横向裁剪，并补全表格`align="center"`/`align="right"`规则。
  - `src/utils/rehype/rehype-table-wrapper.mjs`：`extractText()`跳过隐藏的`.katex-mathml`/`<math>`与零宽空格，避免含公式的2列键值（Key-Value, KV）表被误判为`two-col`。

### 导出与本机同步动作

- [x] 已运行`node typora-astrapage/scripts/bundle.mjs`并确认`--check`通过
- [ ] 待本机Typora重新解压替换`astrapage-typora-theme.zip`
- [ ] 若已开启HTML导出增强，待重新粘贴更新后的`export-append-body.html`

### 验证记录

- 独立Playwright与压缩包验收：`106/106`项断言全部通过（涵盖站点浅/深色、从`astrapage-typora-theme.zip`直接解压后的纯CSS与增强模式、实时编辑/HTML导出/PDF打印），并经人工视觉复核确认无白底泄漏与裁切。
- 仓库CI校验：`bundle.mjs --check`、`pnpm run lint`、`pnpm run format:check`、`pnpm run test`（51/51）、`pnpm run build`（122页）与`pnpm run verify:site`（0死链、0公式错误）全部通过。

### 遗留问题与待跟进

- **既有博客文章中的Typora行内公式定界符兼容问题（未自动改写正文，以免触发已提交Agent sidecar哈希失效）**：
  - 公开文章`src/data/blog/ICCV25-AdaLLaVA.md`：6处行内公式含尾随空格（`$s_i = 0 $`、`$x \mapsto x $`、`$s_j = 0 $`、`$\theta_1 $`、`$z^s $`、`$U(0.5, 1.0) $`），在Typora默认Pandoc解析器下不会渲染。
  - 公开文章`src/data/blog/MLSys26-Charon.md:377`：`{精度格式}`缺少`\text{...}`触发KaTeX告警。
  - 5篇`localOnly`笔记（`Algorithm-number-theory-base.md`、`mindspore-02-try-mindspore.md`、`mindspore-05-construct-network.md`、`algorithm-tree-palindrome-path-query.md`、`mindspore-06-functional-autodiff.md`）存在首尾空格、行内`$$...$$`或原始Unicode数学斜体字符。
  - 后续若决定统一清理上述正文，清理后需运行`./agent --changed`同步刷新对应sidecar。

---

## 2026-12-24 压缩包直装分发模式上线

- **影响范围**：[ ] 本地实时主题  [x] 纯CSS HTML导出  [x] 增强HTML导出  [x] PDF打印  [x] 压缩包分发  [ ] Astro站点同步
- **关联构建产物**：`typora-astrapage/astrapage-typora-theme.zip`（初版97,225字节）

### 背景与现象

- 需要支持无需运行脚本即可完成安装的极简分发流程：下载单个压缩包并直接解压到Typora主题目录即生效。

### 本次修改

- `typora-astrapage/scripts/bundle.mjs`：新增零依赖纯Node.js确定性ZIP打包与校验能力（固定时间戳、8位元通用字符集转换格式（8-bit Unicode Transformation Format, UTF-8）标记、标准Unix权限、32位循环冗余校验（32-bit Cyclic Redundancy Check, CRC32）），默认输出无外层冗余目录的`typora-astrapage/astrapage-typora-theme.zip`（顶层仅含单文件`astrapage.css`、`astrapage-dark.css`及隐藏配套目录`astrapage/`），并支持`--zip-out`与`--check`一致性校验。
- `typora-astrapage/README.md`：将压缩包直接解压安装置顶为首选方案，补充Windows/Linux/macOS分平台解压提醒。

### 验证记录

- 通过`python3 -m zipfile -t`、`unzip -t`、重复构建字节一致校验、模拟Typora主题目录直接解压的Playwright浅/深色实测及仓库全量CI。

---

## 2026-12-24 AstraPage初版主题与导出增强体系落地

- **影响范围**：[x] 本地实时主题  [x] 纯CSS HTML导出  [x] 增强HTML导出  [x] PDF打印  [ ] 压缩包分发  [ ] Astro站点同步

### 背景与现象

- 需要一套在本地Typora中与Astro博客保持视觉与功能一致的主题套件，并解决部分Typora版本导出HTML/PDF时复制主题到`/tmp`导致相对`@import`丢失的问题。

### 本次修改

- 新建`typora-astrapage/`目录，确立浅色（`astrapage.css`）与深色（`astrapage-dark.css`）双入口及8个无嵌套`@import`的模块化CSS分片（`tokens-*`、`typography`、`code`、`syntax-*`、`tables-math`、`chrome`、`widgets`、`export`）。
- 1:1复刻博客色板、`736px`版心、斜体`H3`、`Min Light`/`Night Owl`语法高亮、五类GitHub提示框、表格与公式样式。
- 新增`enhance/astrapage-enhance.js`（代码复制/折叠/`file="..."`徽章/Shiki标注、引用与行内副标题提示框折叠、图片灯箱、宽表放大弹窗、HTML导出阅读进度条与侧边目录）、`enhance/typora-plugin-adapter.js`、命令行接口（Command-Line Interface, CLI）打包脚本`scripts/bundle.mjs`（生成`standalone/`单文件产物与`export-append-body.html`）以及`demo.md`全特性演示文档。

### 验证记录

- 模块化版与单文件版均通过`341/341`计算样式断言与`68/68`交互断言，修复初版提示框选择器优先级与实时焦点自动展开4处边界缺陷，仓库CI全绿。

---

## 4. 文档导出回归检查速查表

每次手动调整主题CSS或导出脚本后，可按此表快速过一遍导出产物：

- **纯CSS HTML导出（未粘贴脚本）**：
  - [ ] 浅色与深色背景、文字、链接虚线下划线及悬停强调色正常
  - [ ] `<figure class="table-figure">`表格具备圆角卡片边框、表头底色、列对齐与多列横向滚动
  - [ ] 行内公式与块级公式无多余边框/阴影，与正文基线对齐且无字号叠加
  - [ ] 五类提示框色彩分明，代码块语法高亮配色准确
- **增强HTML导出（已粘贴`export-append-body.html`）**：
  - [ ] 顶部阅读进度条与宽屏（`>= 1340px`）右侧吸顶目录正常工作
  - [ ] 4行以上代码块与长引用可正常折叠/展开，折叠摘要不含乱码
  - [ ] 图片点击可打开灯箱缩放/拖拽，宽表悬停可打开放大弹窗且深色无白行泄漏
  - [ ] 表格外边距无双倍叠加，单表引用块不出现多余折叠按钮
- **PDF导出与打印（`@media print`）**：
  - [ ] 所有已折叠的代码块与引用块自动展开，浮层按钮/弹窗/进度条/侧边目录全部隐藏
  - [ ] 宽表与宽公式不被裁切，跨页表格表头自动重复且无表头直角溢出圆角外框
  - [ ] 标题后不孤立分页，提示框与图片尽量整块保留
