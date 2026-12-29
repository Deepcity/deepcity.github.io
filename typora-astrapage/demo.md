---
title: AstraPage Typora主题全特性演示文档
pubDatetime: 2026-12-24T08:00:00Z
modDatetime: 2026-12-24T10:30:00Z
author: AstraPage
description: 覆盖排版层级、行内元素、提示框、代码块、表格、公式、图片、脚注、折叠块与Mermaid图表的综合测试文档。
slug: typora-astrapage-demo
draft: false
localOnly: false
tags:
  - Typora
  - AstraPage
  - Markdown
  - Design-System
---

[TOC]

## 1. 标题层级与正文排版

本节用于验证AstraPage核心版式：正文宽度`736px`（`48rem`减去左右各`1rem`内边距）、`16px / 1.75`行高、虚线下划线链接，以及相邻标题间距折叠规则。

### 1.1 标志性斜体三级标题（Signature Italic H3）

三级标题采用`20px`半粗斜体（`font-style: italic`），紧跟在二级标题下方时自动消除顶部多余间距，呈现清爽的节奏层次。段落内可包含**加粗强调**、*斜体强调*、***粗斜体组合***、~~删除线文本~~、==荧光高亮文本==（或超文本标记语言（HyperText Markup Language, HTML）的`<mark>高亮标记</mark>`），以及化学式H<sub>2</sub>O与幂次2<sup>10</sup>=1024。

#### 1.1.1 四级标题与行内交互元素

访问[AstraPage项目主页](https://github.com/deepcity/deepcity.github.io)可观察虚线下划线与悬停强调色过渡；行内代码如`color-mix(in srgb, var(--ap-accent) 75%, transparent)`使用柔和灰底与等宽半粗体；快捷键使用<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>或<kbd>Ctrl</kbd>+<kbd>K</kbd>呈现立体按键样式[^1]。

##### 五级标题示例

###### 六级标题示例

---

## 2. 列表与任务清单

### 2.1 多级嵌套有序与无序列表

1. 第一层有序项：列表标记使用主题强调色`--ap-accent`高亮。
   - 嵌套无序子项A：验证缩进与紧凑垂直间距。
   - 嵌套无序子项B：包含行内代码`pre.md-fences`与链接[Typora文档](https://support.typora.io)。
     1. 第三层有序子项：验证深层嵌套排版不拥挤。
2. 第二层有序项：继续保持清晰对齐。

### 2.2 任务清单（Task Lists）

- [x] 完成浅色（`Astrapage`）与深色（`Astrapage Dark`）双主题令牌定义
- [x] 对齐`Min Light`与`Night Owl`双套CodeMirror 5语法高亮配色
- [x] 实现代码折叠、引用折叠、图片灯箱与宽表放大弹窗
- [ ] 在`astrapage.user.css`中尝试自定义字体或开启提示框图标

## 3. 引用块与五类GitHub提示框

### 3.1 普通引用与嵌套引用

> 这是一段简短的普通引用块，采用左侧`4px`强调色竖线与直立中等字重。

> 外层引用支持多层嵌套，并且内部可以自然承载加粗重点与子引用。
>
> > 内层嵌套引用使用较细的`2px`混合边框与略浅的前景色，层次清晰分明。

### 3.2 长引用自动折叠测试

> 当普通引用块的内容超过三行高度，或包含代码块、表格、图片、嵌套引用等富媒体内容时，交互增强脚本会自动为其挂载右上角悬停`折叠`按钮。
>
> 折叠后，引用块会收起为单行紧凑预览栏，显示圆角`引用`标签、最多45个字符的摘要预览以及`展开`按钮；点击折叠条任意区域即可平滑展开。
>
> 如果读者正在划选文本，点击不会误触展开；当通过页面锚点跳转到折叠块内部元素时，脚本还会自动展开所有祖先折叠容器。
>
> 打印或导出便携式文档格式（Portable Document Format, PDF）时，所有已折叠的引用块都会被强制展开，确保输出内容完整无缺。

### 3.3 五类标准提示框

> [!NOTE]
> 这是一条标准**Note**提示框，用于补充背景说明与设计上下文。

> [!TIP]
> 这是一条**Tip**提示框，推荐使用`node typora-astrapage/scripts/bundle.mjs --install`一键安装单文件主题。

> [!IMPORTANT]
> 这是一条**Important**提示框，提醒用户在使用`file="path"`语法时保持语言标识符位于最前。

> [!WARNING]
> 这是一条**Warning**提示框，直接修改Typora内置`window.html`会在软件升级后被覆盖，建议优先使用`typora_plugin`适配器。

> [!CAUTION]
> 这是一条**Caution**提示框，请勿在`astrapage/*.css`子模块内写入嵌套`@import`或相对路径`url(...)`。

### 3.4 行内副标题提示框与框线表（真实博客高频用法）

> [!note] 运行输出（`gemini-3.1-flash-lite`）
> 该写法在博客真实文章中高频出现：第一行紧跟在`[!note]`后的文本会作为提示框首段副标题保留，同时由增强脚本自动桥接为完整Note卡片样式，并把下方的框线表识别为等宽不折行代码块：
>
> ┌──────────────────┬──────────┬──────────┬──────────┐
> │ 模型阶段         │ 输入耗时 │ 输出吞吐 │ 显存峰值 │
> ├──────────────────┼──────────┼──────────┼──────────┤
> │ Prefill预填充    │ 142 ms   │ 4820 t/s │ 18.4 GB  │
> │ Decode逐词解码   │ 11.8 ms  │ 84.7 t/s │ 19.1 GB  │
> └──────────────────┴──────────┴──────────┴──────────┘
>
> 提示框内同时包含较长文本与框线表，因此也会自动支持折叠与单行预览。

## 4. 代码块、文件名徽章与Shiki行标注

### 4.1 短代码块（不足4行，仅显示复制按钮）

```bash
node typora-astrapage/scripts/bundle.mjs --install
node typora-astrapage/scripts/bundle.mjs --check
```

### 4.2 长代码块（4行及以上，自动支持折叠与复制）

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class ThemePalette:
    name: str
    background: str
    foreground: str
    accent: str


def summarize(palette: ThemePalette) -> str:
    return f"{palette.name}: bg={palette.background}, accent={palette.accent}"


if __name__ == "__main__":
    light = ThemePalette("Astrapage", "#fdfdfd", "#282728", "#006cac")
    dark = ThemePalette("Astrapage Dark", "#18181b", "#f4f4f5", "#67e8f9")
    print(summarize(light))
    print(summarize(dark))
```

### 4.3 文件名徽章与Shiki差异/高亮标注

```ts file="src/demo.ts"
// [!code word:AstraPage]
export interface ThemeConfig {
  mode: "light" | "dark";
  maxWidth: string; // [!code highlight]
  enableItalics: boolean;
}

export function createAstraPageConfig(mode: "light" | "dark"): ThemeConfig {
  const maxWidth = "42rem"; // [!code --]
  const maxWidth = "48rem"; // [!code ++]
  return {
    mode,
    maxWidth,
    enableItalics: false, // [!code word:enableItalics]
  };
}
```

```python file="scripts/check_tokens.py"
def verify_contrast(fg: str, bg: str) -> bool:
    ratio = 4.5  # [!code --]
    ratio = 7.0  # [!code ++]
    assert fg != bg, "foreground and background must differ"  # [!code highlight]
    return ratio >= 4.5
```

```json
{
  "theme": "AstraPage",
  "variants": ["astrapage.css", "astrapage-dark.css"],
  "codeThemes": {
    "light": "min-light",
    "dark": "night-owl"
  },
  "interactive": true
}
```

```cpp
#include <iostream>
#include <vector>

int main() {
  std::vector<int> widths = {736, 768, 1340};
  for (int w : widths) {
    std::cout << "breakpoint=" << w << "px\n";
  }
  return 0;
}
```

```diff
- background: #212737;
- accent: #ff6b01;
+ background: #18181b;
+ accent: #67e8f9;
```

## 5. 智能分类表格与宽表弹窗

### 5.1 键值元数据表（`kv`：2列且首列最宽不超过20字符）

| 项目 | 内容 |
| --- | --- |
| 主题名称 | AstraPage（Light / Dark） |
| 正文版心 | `48rem`（内宽`736px`） |
| 浅色高亮 | `Min Light`（`#ffffff`） |
| 深色高亮 | `Night Owl`（`#011627`） |

### 5.2 双列对比表（`two-col`：2列且首列超过20字符）

| 交互场景与生命周期边界条件说明 | 推荐处理策略与状态回退机制 |
| --- | --- |
| 实时编辑模式点击图片触发Markdown源码展开 | 改用悬停`放大`按钮或`Alt+Click`触发灯箱，避免干扰原生编辑 |
| 实时编辑模式光标进入已折叠代码块或引用块 | 通过`MutationObserver`监听`.md-focus`变化并即时自动展开 |

### 5.3 多列宽表（`grid`：6列对比，悬停右上角点击`放大表格`体验弹窗缩放）

| 评测基准 | 基线模型 | 量化精度 | 首字延迟（ms） | 端到端吞吐（tokens/s） | 显存占用（GB） |
| --- | --- | --- | --- | --- | --- |
| MMLU-Pro | Llama-3.1-8B | FP16 | 42.3 | 118.4 | 16.2 |
| MMLU-Pro | Llama-3.1-8B | INT8 | 31.8 | 164.9 | 9.4 |
| MMLU-Pro | Llama-3.1-8B | INT4-AWQ | 26.5 | 212.7 | 5.8 |
| LongBench-32K | Qwen2.5-14B | FP16 | 198.4 | 74.1 | 31.6 |
| LongBench-32K | Qwen2.5-14B | INT4-GPTQ | 134.2 | 129.6 | 11.2 |

### 5.4 引用块内嵌表格

> 以下为嵌套在引用块中的紧凑指标表，验证字重重置与横向滚动兼容性：
>
> | 指标 | 数值 | 备注 |
> | --- | --- | --- |
> | 首屏渲染 | `12 ms` | 无外部字体请求 |
> | 打包体积 | `< 45 KB` | 零第三方依赖 |

## 6. 数学公式（行内与块级LaTeX）

行内公式示例：给定注意力温度参数$\tau > 0$与隐状态维度$d_k$，缩放点积权重满足$\sum_{j=1}^{n} \alpha_{ij} = 1$且$\nabla_\theta \mathcal{L}(\theta) \approx \frac{1}{B}\sum_{b=1}^{B} g_b$。

多行对齐块级公式（`aligned`）：

$$
\begin{aligned}
\operatorname{Attention}(Q, K, V) &= \operatorname{softmax}\!\left(\frac{QK^\top}{\sqrt{d_k}}\right) V \\
\mathcal{L}_{\text{total}}(\theta) &= \underbrace{\mathcal{L}_{\text{CE}}(\hat{y}, y)}_{\text{主任务损失}} + \lambda \sum_{l=1}^{L} \| W_l \|_F^2
\end{aligned}
$$

矩阵与分段函数（`matrix`与`cases`）：

$$
M = \begin{pmatrix}
\cos\theta & -\sin\theta \\
\sin\theta & \cos\theta
\end{pmatrix}, \qquad
\phi(x) = \begin{cases}
x, & x > 0 \\
\alpha (e^x - 1), & x \le 0
\end{cases}
$$

## 7. 图片展示、修饰符与灯箱预览

下方使用离线内联可缩放矢量图形（Scalable Vector Graphics, SVG）示例图测试居中圆角阴影、悬停抬升发光、有意义标题提取（点击打开灯箱，支持`1x–4x`滚轮缩放、拖拽平移、`1:1 放大`/`复位`）以及噪声文件名过滤[^2]：

![AstraPage浅色与深色双主题视觉分层架构图](data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22720%22%20height%3D%22240%22%20viewBox%3D%220%200%20720%20240%22%3E%3Crect%20width%3D%22720%22%20height%3D%22240%22%20rx%3D%2214%22%20fill%3D%22%23fdfdfd%22%20stroke%3D%22%23ece9e9%22%20stroke-width%3D%222%22%2F%3E%3Crect%20x%3D%2232%22%20y%3D%2236%22%20width%3D%22200%22%20height%3D%22168%22%20rx%3D%2210%22%20fill%3D%22%23e6e6e6%22%20fill-opacity%3D%220.45%22%20stroke%3D%22%23006cac%22%20stroke-width%3D%222%22%2F%3E%3Ctext%20x%3D%22132%22%20y%3D%22112%22%20text-anchor%3D%22middle%22%20font-family%3D%22sans-serif%22%20font-size%3D%2216%22%20font-weight%3D%22700%22%20fill%3D%22%23006cac%22%3ELayer%201%3A%20CSS%20Tokens%3C%2Ftext%3E%3Ctext%20x%3D%22132%22%20y%3D%22138%22%20text-anchor%3D%22middle%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%23282728%22%3E--ap-bg%20%2F%20--ap-accent%3C%2Ftext%3E%3Crect%20x%3D%22260%22%20y%3D%2236%22%20width%3D%22200%22%20height%3D%22168%22%20rx%3D%2210%22%20fill%3D%22%23011627%22%20stroke%3D%22%233f3f46%22%20stroke-width%3D%222%22%2F%3E%3Ctext%20x%3D%22360%22%20y%3D%22112%22%20text-anchor%3D%22middle%22%20font-family%3D%22sans-serif%22%20font-size%3D%2216%22%20font-weight%3D%22700%22%20fill%3D%22%2367e8f9%22%3ELayer%202%3A%20Syntax%20Map%3C%2Ftext%3E%3Ctext%20x%3D%22360%22%20y%3D%22138%22%20text-anchor%3D%22middle%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%23d6deeb%22%3EMin%20Light%20%2F%20Night%20Owl%3C%2Ftext%3E%3Crect%20x%3D%22488%22%20y%3D%2236%22%20width%3D%22200%22%20height%3D%22168%22%20rx%3D%2210%22%20fill%3D%22%23e6e6e6%22%20fill-opacity%3D%220.45%22%20stroke%3D%22%231a7f37%22%20stroke-width%3D%222%22%2F%3E%3Ctext%20x%3D%22588%22%20y%3D%22112%22%20text-anchor%3D%22middle%22%20font-family%3D%22sans-serif%22%20font-size%3D%2216%22%20font-weight%3D%22700%22%20fill%3D%22%231a7f37%22%3ELayer%203%3A%20Enhancer%3C%2Ftext%3E%3Ctext%20x%3D%22588%22%20y%3D%22138%22%20text-anchor%3D%22middle%22%20font-family%3D%22monospace%22%20font-size%3D%2212%22%20fill%3D%22%23282728%22%3EFold%20%2F%20Lightbox%20%2F%20Modal%3C%2Ftext%3E%3C%2Fsvg%3E)

测试噪声`alt`自动过滤与`#no-shadow`修饰符（打开灯箱后底部不显示`screenshot-20261224.png`）：

![screenshot-20261224.png](data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22480%22%20height%3D%22120%22%20viewBox%3D%220%200%20480%20120%22%3E%3Crect%20width%3D%22480%22%20height%3D%22120%22%20rx%3D%2210%22%20fill%3D%22%23f4f4f5%22%2F%3E%3Ctext%20x%3D%22240%22%20y%3D%2266%22%20text-anchor%3D%22middle%22%20font-family%3D%22monospace%22%20font-size%3D%2215%22%20fill%3D%22%23282728%22%3ENoise%20Alt%20Filter%20%2B%20%23no-shadow%20Demo%3C%2Ftext%3E%3C%2Fsvg%3E#no-shadow)

<figure>
  <img src="data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22480%22%20height%3D%22100%22%20viewBox%3D%220%200%20480%20100%22%3E%3Crect%20width%3D%22480%22%20height%3D%22100%22%20rx%3D%2210%22%20fill%3D%22%23e6f4ff%22%2F%3E%3Ctext%20x%3D%22240%22%20y%3D%2256%22%20text-anchor%3D%22middle%22%20font-family%3D%22sans-serif%22%20font-size%3D%2214%22%20fill%3D%22%23006cac%22%3EHTML%20Figure%20%2B%20Figcaption%20%2B%20%23no-zoom%3C%2Ftext%3E%3C%2Fsvg%3E#no-zoom" alt="" />
  <figcaption>图1：带有<code>#no-zoom</code>修饰符与<code>figcaption</code>图注的示例块。</figcaption>
</figure>

## 8. 折叠详情块与Mermaid流程图

<details>
  <summary>点击展开附录检查清单（Details / Summary）</summary>
  <ul>
    <li>支持键盘焦点虚线轮廓（<code>outline: 2px dashed var(--ap-accent)</code>）</li>
    <li>内部列表自动采用紧凑垂直间距</li>
    <li>与AstraPage的<code>remark-collapse</code>目录风格一致</li>
  </ul>
</details>

```mermaid
flowchart LR
  A["Markdown 源码"] --> B["Typora 实时渲染"]
  A --> C["Typora HTML 导出"]
  B --> D["AstraPage CSS 双主题"]
  C --> D
  D --> E["astrapage-enhance.js 交互增强"]
```

[^1]: 键盘按键标签`<kbd>`使用等宽字体与底部`2px`柔和投影，在浅色与深色模式下均保持清晰对比度。
[^2]: 图片灯箱的噪声标题正则与线上`ImageLightbox.astro`完全一致，可过滤`screenshot-*`、`image.png`、`wechatimg*`等自动生成名称。
