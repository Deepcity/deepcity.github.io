# 博客CI/CD架构与使用指南

本仓库采用“流水线即代码”的现代化持续集成（Continuous Integration, CI）与持续部署（Continuous Deployment, CD）架构，将所有检查、构建与预览部署逻辑封装在基于TypeScript软件开发工具包（Software Development Kit, SDK）编写的Dagger模块中，在容器内运行，实现本地开发与远端CI环境完全一致；GitHub Actions仅保留薄触发层以及GitHub平台原生能力（依赖评审、拉取请求（Pull Request, PR）评论与GitHub Pages发布）。

## 架构概览

```mermaid
flowchart LR
  Dev["开发者本地工作区"] --> Hooks["lefthook本地钩子 (pre-commit / pre-push)"]
  Hooks --> Git["git push / PR"]
  Git --> GHA["GitHub Actions薄触发层"]
  Dev -->|"mise run ci"| Dagger["Dagger引擎 (容器化TypeScript流水线)"]
  GHA -->|"dagger call"| Dagger
  Dagger -->|"main分支构建产物"| GHPages["GitHub Pages (生产环境)"]
  Dagger -->|"PR分支wrangler直传"| CFPages["Cloudflare Pages (PR独立预览)"]
```

核心组件分工：

- **mise**（[mise.toml](../mise.toml)）：统一锁定Node.js 22长期支持（Long-Term Support, LTS）版本、`pnpm`、`dagger`与`lefthook`版本，并提供一致的命令行界面（Command-Line Interface, CLI）任务入口。
- **Dagger**（[dagger.json](../dagger.json)、[.dagger/src/index.ts](../.dagger/src/index.ts)）：以强类型TypeScript代码定义全部检查、构建、产物校验、安全审计与预览部署步骤；通过容器镜像与缓存卷消除“本地通过但CI失败”的环境差异。
- **lefthook**（[lefthook.yml](../lefthook.yml)）：在提交前（`pre-commit`）并行执行ESLint与Prettier增量检查，在推送前（`pre-push`）执行单元测试与改动文章的只读Blog Agent校验，实现质量问题左移。
- **GitHub Actions薄层**（[.github/workflows/](../.github/workflows/)）：所有第三方Action锁定40位安全散列算法（Secure Hash Algorithm, SHA）提交哈希并遵循最小权限原则，仅负责触发`dagger call`、执行`dependency-review`、更新PR汇总评论以及通过开放身份连接（OpenID Connect, OIDC）部署GitHub Pages。
- **Cloudflare Pages**：为PR提供独立预览统一资源定位符（Uniform Resource Locator, URL），生产站点仍托管于GitHub Pages。

## Dagger流水线函数说明

可通过`dagger functions`查看全部可调用函数，所有函数均支持通过`--source=.`在本地直接运行：

| 函数名 | 作用说明 | 典型本地调用 |
| :--- | :--- | :--- |
| `lint` | 在容器内运行ESLint检查 | `dagger call --source=. lint` |
| `format-check` | 在容器内运行Prettier格式检查（代码、配置与工作流） | `dagger call --source=. format-check` |
| `test` | 运行Agent与CI脚本全部单元测试 | `dagger call --source=. test` |
| `check-knowledge` | 校验知识图谱覆盖配置（`overrides.yml`） | `dagger call --source=. check-knowledge` |
| `actionlint` | 使用`rhysd/actionlint`镜像校验工作流YAML非标记语言（YAML Ain't Markup Language, YAML）语法与内置Shell脚本 | `dagger call --source=. actionlint` |
| `build` | 执行`astro check`、站点构建与Pagefind索引生成，返回`dist/`目录 | `dagger call --source=. build export --path=.ci-out/dist` |
| `verify-site` | 构建并校验超文本标记语言（HyperText Markup Language, HTML）页面、站内链接、简易信息聚合（Really Simple Syndication, RSS）、Sitemap、Pagefind与KaTeX渲染 | `dagger call --source=. verify-site` |
| `security-audit` | 执行`pnpm audit`并输出JavaScript对象表示法（JavaScript Object Notation, JSON）与Markdown摘要 | `dagger call --source=. security-audit export --path=.ci-out/audit` |
| `ci` | 并行运行全部7项检查（单步失败不中断），汇总生成`reports/results.json`、`reports/summary.md`、Agent/构建报告与`dist/` | `mise run ci`或`mise run ci:changed` |
| `preview` | 使用`wrangler`将构建产物部署到Cloudflare Pages指定预览分支并返回预览URL | `mise run preview` |

> [!NOTE]
> Blog Agent的`--mode ci`始终保持只读，不修改仓库文件也不调用大语言模型（Large Language Model, LLM），因此CI流水线无需配置`GEMINI_API_KEY`。

## 本地首次环境准备

1. 安装`mise`：

```bash
curl https://mise.run | sh
```

2. 在仓库根目录信任配置并自动安装全部锁定工具（Node.js、`pnpm`、`dagger`、`lefthook`）：

```bash
mise trust
mise install
```

3. 安装依赖与Git钩子：

```bash
mise run install
mise run hooks
```

4. 确保本地Docker守护进程可用（若当前Linux用户在非root权限下访问`/var/run/docker.sock`受限，需由管理员加入`docker`组并重新登录会话）。

## 日常本地命令

```bash
mise run lint        # 本机ESLint检查
mise run test        # 本机单元测试
mise run build       # 本机完整构建 + 产物与站内链接校验
mise run ci          # 在Dagger容器内运行与GitHub Actions完全一致的全量流水线
mise run ci:changed  # 在Dagger容器内按PR严格模式校验相对origin/main的改动文章
mise run preview     # 将当前分支部署到Cloudflare Pages个人预览地址
```

## Cloudflare Pages预览部署一次性配置

若希望PR自动发布Cloudflare Pages预览并在PR评论中附带预览链接，请按以下步骤完成一次性准备：

1. 在Cloudflare控制台创建应用程序编程接口（Application Programming Interface, API）令牌（API Token），权限选择`Account › Cloudflare Pages › Edit`，并记录账号ID（Account ID）。
2. 在本地首次创建Cloudflare Pages项目（只需执行一次）：

```bash
npx wrangler pages project create deepcity-blog --production-branch=main
```

3. 在GitHub仓库的`Settings › Secrets and variables › Actions`中添加以下Secrets：
   - `CLOUDFLARE_API_TOKEN`：上述Cloudflare API Token。
   - `CLOUDFLARE_ACCOUNT_ID`：Cloudflare账号ID。
   - `DAGGER_CLOUD_TOKEN`（可选）：接入Dagger Cloud可视化追踪面板时配置。

未配置`CLOUDFLARE_API_TOKEN`时，PR流水线会自动跳过预览步骤，不影响其余质量门禁与汇总评论；Cloudflare Pages预览分支会自动附带`noindex`响应头，避免搜索引擎重复收录预览站点。

## 缓存与性能说明

- 本地运行`mise run ci`时，Dagger会复用持久化缓存卷（`pnpm-store`与`corepack`）以及构建层缓存，二次运行通常只需数秒到数十秒。
- GitHub托管Runner属于一次性虚拟环境，默认不会在多次工作流运行之间保留本地Dagger引擎缓存卷，因此远端每次运行都会重新构建容器层缓存；如需跨运行远程缓存，可后续接入Dagger Cloud或自托管Runner。

## 在代理或受限网络环境下本地运行

如果本地宿主机需要通过代理访问外部软件源或镜像仓库，可按以下方式启动带代理变量的独立Dagger引擎容器，而无需修改仓库配置文件：

1. 确认宿主机代理对Docker默认网桥（如`docker0`）可达，且不要仅监听`127.0.0.1`。
2. 以默认`bridge`网络启动专用Dagger引擎容器（不要使用`--network=host`，以免与引擎内置容器网络接口（Container Network Interface, CNI）冲突）：

```bash
docker run -d --restart unless-stopped --name dagger-engine-proxy --privileged \
  -v dagger-engine-proxy-data:/var/lib/dagger \
  -e HTTP_PROXY=http://<proxy-host>:<port> -e HTTPS_PROXY=http://<proxy-host>:<port> \
  -e http_proxy=http://<proxy-host>:<port> -e https_proxy=http://<proxy-host>:<port> \
  -e NO_PROXY=localhost,127.0.0.1 -e no_proxy=localhost,127.0.0.1 \
  registry.dagger.io/engine:v0.21.12
```

3. 运行Dagger或`mise`任务时，通过环境变量指向该引擎容器（并清除宿主机回环代理变量，防止回环地址被误传入容器）：

```bash
env -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY -u http_proxy -u https_proxy -u all_proxy \
  _EXPERIMENTAL_DAGGER_RUNNER_HOST=docker-container://dagger-engine-proxy \
  mise run ci
```

如果宿主机磁盘使用率较高导致Dagger默认垃圾回收策略频繁清理缓存，可在本机创建包含显式`gc`上下限的配置文件并通过`-v <local-path>:/etc/dagger/engine.json:ro`挂载到引擎容器。
