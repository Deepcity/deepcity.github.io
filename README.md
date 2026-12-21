# Gang Sun's Blog

Gang Sun 的个人博客，记录系统软件、分布式系统、AI 基础设施、算法与论文阅读相关内容。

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

需要 Node.js 22+（见 `.node-version`）和 pnpm（支持通过 `corepack enable` 自动激活 `package.json` 声明的版本）。

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

常用命令：

```bash
pnpm run build        # 类型检查、构建站点、生成搜索索引
pnpm run verify:site  # 校验构建产物（站内链接、RSS、Sitemap、Pagefind、KaTeX）
pnpm run preview      # 本地预览生产构建
pnpm run test         # 运行 Agent 与 CI 脚本单元测试
pnpm run lint         # ESLint 检查
pnpm run format       # Prettier 格式化（代码、配置与工作流）
pnpm run format:check # 检查代码与配置格式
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
tags:
  - "论文阅读"
author: "Gang Sun"
timezone: "Asia/Shanghai"
---
```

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

推送到 `main` 分支后，GitHub Actions 会先并行执行工作流静态检查、ESLint、代码格式检查、单元测试、站点构建与构建产物校验，全部通过后再以最小权限部署到 GitHub Pages；PR 阶段还会严格校验改动文章的 Blog Agent sidecar、依赖漏洞审查并自动更新 PR 汇总评论。每周一定时巡检外链有效性、依赖安全与全站 sidecar 状态。

主要配置：

- `.github/actions/setup-env/action.yml`：统一 Node.js 22 + pnpm 缓存与 `--frozen-lockfile` 安装
- `.github/workflows/reusable-verify.yml`：可复用并行质量门禁、构建与产物校验工作流
- `.github/workflows/ci.yml`：PR 严格门禁、依赖评审与自动汇总评论
- `.github/workflows/deploy.yml`：主分支门禁发布到 GitHub Pages
- `.github/workflows/scheduled-audit.yml`：每周定时外链/图床、依赖安全与 Agent 健康巡检
- `.github/dependabot.yml`：每周自动分组升级 npm 与 GitHub Actions 依赖

## License

站点代码基于 AstroPaper 的 MIT License。文章内容版权归作者所有，未经许可请勿转载。
