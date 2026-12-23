# Gang Sun's Blog

Gang Sun的个人学术主页与技术博客，聚焦大语言模型（Large Language Model, LLM）系统、图形处理器（Graphics Processing Unit, GPU）与集群性能仿真、分布式架构与人工智能（Artificial Intelligence, AI）基础设施研究。

站点地址：[https://deepcity.github.io/](https://deepcity.github.io/)

## 技术栈

- [Astro](https://astro.build/) 5
- [AstroPaper](https://github.com/satnaing/astro-paper) 主题基础
- Tailwind CSS 4
- TypeScript
- KaTeX 数学公式
- Pagefind 静态搜索
- GitHub Pages + GitHub Actions 部署

## 本地开发

推荐使用 [mise](https://mise.jdx.dev/)（配置见 `mise.toml`）统一管理 Node.js 22+、`pnpm`、`dagger` 与 `lefthook` 版本：

```bash
curl https://mise.run | sh
mise trust && mise install
mise run install
mise run hooks        # 安装 lefthook pre-commit / pre-push 钩子
pnpm run dev
```

常用命令：

```bash
pnpm run dev          # 启动本地开发服务器（默认与GitHub Pages一致，仅展示公开文章）
pnpm run dev:local    # 开启SHOW_LOCAL_POSTS=true，额外展示localOnly个人与课程笔记
pnpm run build        # 类型检查、构建公开站点、生成搜索索引
pnpm run build:local  # 本地构建（含localOnly文章，仅供本地预览）
pnpm run verify:site  # 校验构建产物（站内链接、RSS、Sitemap、Pagefind、KaTeX）
pnpm run preview      # 本地预览生产构建
pnpm run test         # 运行Agent与CI脚本单元测试
pnpm run lint         # ESLint检查
pnpm run format       # Prettier格式化（代码、配置与工作流）
pnpm run format:check # 检查代码与配置格式
mise run ci           # 在Dagger容器中本地复现完整CI流水线
mise run ci:changed   # 按PR严格模式运行Dagger容器化校验
```

## 内容结构

```text
src/data/blog/        # 博客文章 Markdown
src/pages/            # 页面路由
src/layouts/          # 页面布局
src/components/       # UI 组件
src/styles/           # 全局样式与 Markdown 排版
src/utils/rehype/     # Markdown/HTML 渲染插件
public/               # 静态资源
```

文章使用 Astro Content Collection 管理，主要字段包括：

```yaml
---
title: "文章标题"
pubDatetime: 2026-03-31T12:41:37Z
description: "文章摘要"
slug: "post-slug"
draft: false
featured: false
localOnly: false
tags:
  - "论文阅读"
author: "Gang Sun"
timezone: "Asia/Shanghai"
---
```

> 标记为`localOnly: true`的个人/课程笔记不会进入公开构建、RSS、Sitemap与搜索索引；本地开发时可通过`pnpm run dev:local`（`SHOW_LOCAL_POSTS=true`）单独开启预览。

## Markdown 扩展

站点支持：

- GitHub Flavored Markdown
- KaTeX 行内公式与块级公式
- Shiki 代码高亮
- GitHub 风格提示块，例如 `> [!note]`
- 目录、RSS、站点地图和全文搜索

提示块写法：

```markdown
> [!note]
> 这里是提示内容。
```

## 部署与 CI/CD

流水线基于 **Dagger（TypeScript SDK）+ mise + lefthook + Cloudflare Pages（PR 预览）+ GitHub Pages（生产）** 构建，所有检查、构建与预览逻辑均写在容器化代码中，本地执行 `mise run ci` 与远端 GitHub Actions 行为完全一致。详细架构图、函数列表与 Cloudflare 一次性配置见 [docs/ci-cd.md](docs/ci-cd.md)。

主要配置：

- `mise.toml`：统一锁定 Node.js 22、`pnpm`、`dagger`、`lefthook` 版本及任务入口
- `dagger.json` / `.dagger/src/index.ts`：容器化 CI/CD 流水线代码（并发校验、构建、安全审计、PR 预览）
- `lefthook.yml`：本地 `pre-commit`（ESLint + Prettier）与 `pre-push`（单元测试 + Blog Agent 变更校验）钩子
- `.github/workflows/ci.yml`：PR 薄触发层（调用 Dagger、依赖评审、Cloudflare Pages 预览、更新粘性评论）
- `.github/workflows/deploy.yml`：`main` 分支门禁发布到 GitHub Pages（最小权限 OIDC 部署）
- `.github/workflows/scheduled-audit.yml`：每周定时外链/图床、依赖安全与全站 Agent 健康巡检
- `.github/dependabot.yml`：每周自动分组升级 npm 与 GitHub Actions 依赖

## License

站点代码基于 AstroPaper 的 MIT License。文章内容版权归作者所有，未经许可请勿转载。
