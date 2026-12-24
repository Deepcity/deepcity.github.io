# English Blog Translations (`src/data/blog-en/`)

This directory holds optional English translations (or English-native articles) for the `blogEn` content collection.

## How to Add an English Translation

1. Create a Markdown file in `src/data/blog-en/` with the **exact same filename** (and relative subdirectory, if any) as the Chinese original in `src/data/blog/`.
   - Example: to translate `src/data/blog/MLSys26-Charon.md`, create `src/data/blog-en/MLSys26-Charon.md`.
2. Reuse the same frontmatter schema (`title`, `pubDatetime`, `modDatetime`, `description`, `tags`, etc.), and optionally set `lang: "en"`.
3. Posts without an English file here automatically fall back to the Chinese article on `/en/posts/<slug>` with a fallback notice and an English Research Companion sidebar.
4. Files starting with an underscore (`_`), including this `_README.md`, are ignored by Astro's `glob` loader.

---

# 英文文章目录（`src/data/blog-en/`）

本目录用于存放`blogEn`内容集合中的可选英文译文或英文原创文章。

## 新增英文译文方式

1. 在`src/data/blog-en/`下创建与`src/data/blog/`中对应中文原文**完全相同的文件名**（含相对子目录）。
   - 例如：翻译`src/data/blog/MLSys26-Charon.md`时，创建`src/data/blog-en/MLSys26-Charon.md`。
2. 沿用相同的frontmatter字段（`title`、`pubDatetime`、`modDatetime`、`description`、`tags`等），可选添加`lang: "en"`。
3. 未在本目录提供英文版本的文章会在`/en/posts/<slug>`自动回退展示中文原文，并附带语言提示与侧边栏英文研究导览。
4. 以下划线（`_`）开头的文件（包括本`_README.md`）会被Astro的`glob`加载器自动忽略。
