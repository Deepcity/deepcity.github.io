# AstraPage本地主题使用说明

本文档由作者人工持续维护，用于记录对AstraPage本地Typora主题源码、超文本标记语言（HyperText Markup Language, HTML）与便携式文档格式（Portable Document Format, PDF）导出规则、交互增强脚本、打包分发产物，以及为保证双端一致而同步修改的Astro站点样式的所有变更。

> 相关主题介绍与偏好设置见[`astrapage-guide.md`](./astrapage-guide.md)；主题包内参考手册见[`typora-astrapage/README.md`](../../typora-astrapage/README.md)。

---

## 安装方式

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

| 平台    | 默认Typora主题目录                                         |
| ------- | ---------------------------------------------------------- |
| macOS   | `~/Library/Application Support/abnerworks.Typora/themes` |
| Windows | `%APPDATA%\Typora\themes`                                |
| Linux   | `~/.config/Typora/themes`                                |

## 启用交互、渲染部分的修改（⚠️对 Typora 修改）

在完成对主题的安装后可启用进一步与网站一致的修改，这些修改无法在主题中完成，详见[astrapage-guide](./astrapage-guide.md)。安装方法如下：

**前提：已将[astrapage-typora-theme.zip](../../typora-astrapage/astrapage-typora-theme.zip)解压到对应平台的Typora主题目录根目录，且本机已安装Node.js（`>= 18`）。以下所有交互增强均严格只在选中`Astrapage` / `Astrapage Dark`主题时生效**，切换其他主题会自动卸载、无任何残留。

---

### 一、仅在导出HTML中启用（三平台通用，零侵入，升级Typora不失效）

如果不需要改动Typora编辑界面本身，只需让导出的HTML拥有折叠、灯箱、宽表弹窗与目录：

1. 打开已解压的`<Typora主题目录>/astrapage/export-append-body.html`，全选复制全部内容。
2. 在Typora打开**偏好设置 → 导出 → HTML → Append in `<body />`**，粘贴保存即可。

---

### 二、在Typora实时编辑中部署（含可选`\ding{182}`支持）

统一使用随压缩包解压出来的`<Typora主题目录>/astrapage/patch-typora.mjs`（源码位于[patch-typora.mjs](../../typora-astrapage/scripts/patch-typora.mjs)）。常用开关：

- `--enhance`：仅部署实时编辑交互增强（在入口HTML同目录侧挂`astrapage-enhance.js`并在`</body>`前加1行`<script>`）
- `--pifont`：仅部署`\ding{...}`序号扩展（在`MathJax.startup.defaultReady();`前加1段脚本块）
- `--all`：同时部署上述两项（下面示例以`--all`为例，只装交互增强把`--all`换成`--enhance`即可）
- `--dry-run`：只预览修改文件与差异，不写盘
- `--app <目录>` / `--target <入口HTML路径>`：Typora装在非默认目录时手动指定

#### 1. macOS（zsh/bash）

- **改动位置**：`/Applications/Typora.app/Contents/Resources/TypeMark/index.html`及同目录`astrapage-enhance.js`
- **备份位置**：`~/Library/Application Support/abnerworks.Typora/astrapage-patches/`
- **权限说明**：如提示权限不足，在“系统设置 → 隐私与安全性 → App管理”中允许终端，或命令前加`sudo`（加`sudo`时建议同时显式带上`--backup-dir "$HOME/Library/Application Support/abnerworks.Typora/astrapage-patches"`）

```bash
PATCHER="$HOME/Library/Application Support/abnerworks.Typora/themes/astrapage/patch-typora.mjs"

# 1. 查看当前状态（只读）
node "$PATCHER" status

# 2. 预览并部署（若此前跑过旧Python脚本，追加 --migrate-legacy）
node "$PATCHER" apply --all --dry-run
node "$PATCHER" apply --all

# 3. Typora升级前还原（升级后再重新运行 apply 即可）
node "$PATCHER" restore --all
```

#### 2. Windows（PowerShell）

- **默认探测**：`%ProgramFiles%\Typora\resources\window.html`与`%LOCALAPPDATA%\Programs\Typora\resources\window.html`（兼容旧版`resources\app\window.html`）
- **备份位置**：`%APPDATA%\Typora\astrapage-patches\`
- **权限说明**：Typora装在`C:\Program Files\Typora`时，请以**管理员身份**打开PowerShell运行（若装在自定义路径，追加`--app "D:\Apps\Typora"`或`--target "D:\Apps\Typora\resources\window.html"`）

```powershell
$patcher = "$env:APPDATA\Typora\themes\astrapage\patch-typora.mjs"

# 1. 查看当前状态（只读）
node $patcher status

# 2. 预览并部署
node $patcher apply --all --dry-run
node $patcher apply --all

# 3. Typora升级前还原
node $patcher restore --all
```

#### 3. Linux（bash/zsh）

- **默认探测**：`/usr/share/typora/resources/window.html`与`/opt/typora/resources/window.html`（兼容旧版`resources/app/window.html`）
- **备份位置**：`~/.config/Typora/astrapage-patches/`
- **权限说明**：系统安装目录通常需要`sudo`；搭配`--backup-dir "$HOME/.config/Typora/astrapage-patches"`可确保备份保存在当前用户目录而非`/root`下

```bash
PATCHER="$HOME/.config/Typora/themes/astrapage/patch-typora.mjs"
BACKUP_DIR="$HOME/.config/Typora/astrapage-patches"

# 1. 查看当前状态（只读）
node "$PATCHER" status --backup-dir "$BACKUP_DIR"

# 2. 预览并部署（非默认安装路径追加 --app /path/to/typora）
node "$PATCHER" apply --all --backup-dir "$BACKUP_DIR" --dry-run
sudo node "$PATCHER" apply --all --backup-dir "$BACKUP_DIR"

# 3. Typora升级前还原
sudo node "$PATCHER" restore --all --backup-dir "$BACKUP_DIR"
```

---
