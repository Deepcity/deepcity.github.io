#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const DEFAULT_SITE_URL = "https://deepcity.github.io";

const REQUIRED_FILES = [
  "index.html",
  "404.html",
  "robots.txt",
  "rss.xml",
  "sitemap-index.xml",
  "posts/index.html",
  "tags/index.html",
  "archives/index.html",
  "search/index.html",
  "pagefind/pagefind.js",
  "pagefind/pagefind-entry.json",
];

const EXTRA_SUPPORTED_LOCALES = ["ja", "ko"];

function buildLocaleRequiredFiles(locale) {
  return [
    `${locale}/index.html`,
    `${locale}/about/index.html`,
    `${locale}/posts/index.html`,
    `${locale}/tags/index.html`,
    `${locale}/archives/index.html`,
    `${locale}/search/index.html`,
    `${locale}/rss.xml`,
    `${locale}/og.png`,
  ];
}

const URI_SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

function writeStdout(message = "") {
  process.stdout.write(`${message}\n`);
}

function writeStderr(message = "") {
  process.stderr.write(`${message}\n`);
}

function parseCliArgs(argv) {
  const options = {
    distDir: "dist",
    siteUrl: DEFAULT_SITE_URL,
    jsonPath: null,
    allowlistPath: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--") continue;
    if (token === "--dist" && argv[i + 1]) {
      options.distDir = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--dist=")) {
      options.distDir = token.slice("--dist=".length);
    } else if (token === "--site" && argv[i + 1]) {
      options.siteUrl = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--site=")) {
      options.siteUrl = token.slice("--site=".length);
    } else if (token === "--json" && argv[i + 1]) {
      options.jsonPath = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--json=")) {
      options.jsonPath = token.slice("--json=".length);
    } else if (token === "--allowlist" && argv[i + 1]) {
      options.allowlistPath = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--allowlist=")) {
      options.allowlistPath = token.slice("--allowlist=".length);
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }

  return options;
}

async function statOrNull(targetPath) {
  try {
    return await fs.stat(targetPath);
  } catch {
    return null;
  }
}

async function loadAllowlist(allowlistPath) {
  if (!allowlistPath) return new Map();
  const absPath = path.resolve(allowlistPath);
  if (!(await statOrNull(absPath))) return new Map();

  const raw = await fs.readFile(absPath, "utf8");
  const parsed = JSON.parse(raw);
  const entries = Array.isArray(parsed?.ignored_broken_refs)
    ? parsed.ignored_broken_refs
    : [];
  const map = new Map();
  for (const entry of entries) {
    if (entry?.page && entry?.href) {
      map.set(`${entry.page}::${entry.href}`, entry.reason ?? "allowlisted");
    }
  }
  return map;
}

async function walkFiles(dirPath, baseDir = dirPath, acc = []) {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      await walkFiles(fullPath, baseDir, acc);
    } else if (entry.isFile()) {
      const stats = await fs.stat(fullPath);
      acc.push({
        fullPath,
        relPath: path.relative(baseDir, fullPath).split(path.sep).join("/"),
        size: stats.size,
      });
    }
  }
  return acc;
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function stripNonRenderedContent(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, "")
    .replace(/<textarea\b[^>]*>[\s\S]*?<\/textarea>/gi, "");
}

function stripCodeBlocks(html) {
  return html
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, "")
    .replace(/<code\b[^>]*>[\s\S]*?<\/code>/gi, "");
}

const KATEX_ERROR_CLASS_RE =
  /\bclass\s*=\s*(?:"[^"]*\bkatex-error\b[^"]*"|'[^']*\bkatex-error\b[^']*')/i;
const SPAN_OPEN_RE = /<span\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi;
const SPAN_TAG_RE = /<\/?span\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi;
const KATEX_CONTAINER_CLASS_RE =
  /\sclass\s*=\s*(?:"(?:[^"]*\s)?katex(?:-display|-html|-mathml)?(?:\s[^"]*)?"|'(?:[^']*\s)?katex(?:-display|-html|-mathml)?(?:\s[^']*)?')/i;
const MATH_BLOCK_RE =
  /<math\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/math\s*>/gi;
const KATEX_MATHML_ERROR_COLOR_RE =
  /<[a-z0-9:-]+\b(?:"[^"]*"|'[^']*'|[^>"'])*\smathcolor\s*=\s*(?:"\s*#cc0000\s*"|'\s*#cc0000\s*')/i;
const KATEX_SPAN_ERROR_COLOR_RE =
  /<span\b(?:"[^"]*"|'[^']*'|[^>"'])*\sstyle\s*=\s*(?:"(?:[^"]*[;\s])?color\s*:\s*#cc0000(?![0-9a-f])[^"]*"|'(?:[^']*[;\s])?color\s*:\s*#cc0000(?![0-9a-f])[^']*')/i;

function extractKatexSpanBlock(html, startIndex) {
  SPAN_TAG_RE.lastIndex = startIndex;
  let depth = 0;
  let match;
  while ((match = SPAN_TAG_RE.exec(html)) !== null) {
    const tag = match[0];
    if (tag.startsWith("</")) {
      depth -= 1;
      if (depth <= 0) {
        return {
          block: html.slice(startIndex, SPAN_TAG_RE.lastIndex),
          endIndex: SPAN_TAG_RE.lastIndex,
        };
      }
    } else if (!tag.endsWith("/>")) {
      depth += 1;
    }
  }
  return {
    block: html.slice(startIndex),
    endIndex: html.length,
  };
}

export function hasKatexRenderError(renderedBody) {
  if (KATEX_ERROR_CLASS_RE.test(renderedBody)) {
    return true;
  }

  SPAN_OPEN_RE.lastIndex = 0;
  let match;
  while ((match = SPAN_OPEN_RE.exec(renderedBody)) !== null) {
    if (!KATEX_CONTAINER_CLASS_RE.test(match[0])) {
      continue;
    }
    const { block, endIndex } = extractKatexSpanBlock(
      renderedBody,
      match.index
    );
    if (
      KATEX_MATHML_ERROR_COLOR_RE.test(block) ||
      KATEX_SPAN_ERROR_COLOR_RE.test(block)
    ) {
      return true;
    }
    SPAN_OPEN_RE.lastIndex = endIndex;
  }

  MATH_BLOCK_RE.lastIndex = 0;
  while ((match = MATH_BLOCK_RE.exec(renderedBody)) !== null) {
    if (KATEX_MATHML_ERROR_COLOR_RE.test(match[0])) {
      return true;
    }
  }

  return false;
}

function isInternalRef(rawValue, siteOrigin) {
  if (!rawValue || rawValue.startsWith("#") || rawValue.startsWith("//")) {
    return false;
  }

  const lower = rawValue.toLowerCase();
  if (lower.startsWith("http://") || lower.startsWith("https://")) {
    try {
      const parsed = new URL(rawValue);
      return parsed.origin === siteOrigin;
    } catch {
      return false;
    }
  }

  // Skip any non-HTTP(S) URI schemes such as mailto:, tel:, data:, zotero:, etc.
  if (URI_SCHEME_PATTERN.test(rawValue)) {
    return false;
  }

  return true;
}

function extractInternalRefs(html, siteOrigin) {
  const refs = [];
  const cleaned = stripNonRenderedContent(html);

  const attrPattern =
    /<(a|img|link|script|source|iframe|audio|video)\b([^>]*?)>/gi;
  const srcOrHrefPattern = /\b(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  const srcsetPattern = /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

  for (const match of cleaned.matchAll(attrPattern)) {
    const tag = match[1].toLowerCase();
    const attrs = match[2];

    for (const attrMatch of attrs.matchAll(srcOrHrefPattern)) {
      const attrName = attrMatch[1].toLowerCase();
      const rawValue = decodeHtmlEntities(
        (attrMatch[2] ?? attrMatch[3] ?? "").trim()
      );
      if (rawValue) {
        refs.push({ tag, attr: attrName, value: rawValue });
      }
    }

    for (const srcsetMatch of attrs.matchAll(srcsetPattern)) {
      const rawSrcset = decodeHtmlEntities(
        (srcsetMatch[1] ?? srcsetMatch[2] ?? "").trim()
      );
      for (const candidate of rawSrcset.split(",")) {
        const urlPart = candidate.trim().split(/\s+/)[0];
        if (urlPart) {
          refs.push({ tag, attr: "srcset", value: urlPart });
        }
      }
    }
  }

  // Also check script src attributes on the raw HTML (since <script> tags were stripped above).
  const scriptSrcPattern =
    /<script\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi;
  for (const match of html.matchAll(scriptSrcPattern)) {
    const rawValue = decodeHtmlEntities((match[1] ?? match[2] ?? "").trim());
    if (rawValue) {
      refs.push({ tag: "script", attr: "src", value: rawValue });
    }
  }

  // Check OpenGraph/Twitter image & URL meta tags and meta refresh targets pointing to this site.
  const metaPattern = /<meta\b([^>]*?)>/gi;
  for (const match of cleaned.matchAll(metaPattern)) {
    const attrs = match[1];
    const isRefresh = /\bhttp-equiv\s*=\s*(?:"refresh"|'refresh')/i.test(attrs);
    if (isRefresh) {
      const contentMatch = attrs.match(
        /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i
      );
      const rawContent = decodeHtmlEntities(
        (contentMatch?.[1] ?? contentMatch?.[2] ?? "").trim()
      );
      const urlMatch = rawContent.match(/\burl\s*=\s*(['"]?)([^'";]+)\1/i);
      const refreshUrl = urlMatch?.[2]?.trim();
      if (refreshUrl) {
        refs.push({ tag: "meta", attr: "refresh", value: refreshUrl });
      }
      continue;
    }

    const isTrackedMetaUrl =
      /\b(?:property|name)\s*=\s*(?:"(?:og:image|twitter:image|og:url|twitter:url)"|'(?:og:image|twitter:image|og:url|twitter:url)')/i.test(
        attrs
      );
    if (!isTrackedMetaUrl) continue;
    const contentMatch = attrs.match(
      /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i
    );
    const rawValue = decodeHtmlEntities(
      (contentMatch?.[1] ?? contentMatch?.[2] ?? "").trim()
    );
    if (rawValue) {
      refs.push({ tag: "meta", attr: "content", value: rawValue });
    }
  }

  return refs.filter(ref => isInternalRef(ref.value, siteOrigin));
}

function resolveInternalPath(rawValue, pageRelPath, siteOrigin) {
  let pathname = rawValue;

  if (
    rawValue.toLowerCase().startsWith("http://") ||
    rawValue.toLowerCase().startsWith("https://")
  ) {
    const parsed = new URL(rawValue);
    if (parsed.origin !== siteOrigin) return null;
    pathname = parsed.pathname;
  } else {
    pathname = rawValue.split("#")[0].split("?")[0];
  }

  if (!pathname) return null;

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }

  if (decoded.startsWith("/")) {
    return path.posix.normalize(decoded).replace(/^\/+/, "");
  }

  const pageDir = path.posix.dirname(pageRelPath);
  const joined = pageDir === "." ? decoded : path.posix.join(pageDir, decoded);
  return path.posix.normalize(joined).replace(/^\/+/, "");
}

function extractRawPathname(rawValue, siteOrigin) {
  if (
    rawValue.toLowerCase().startsWith("http://") ||
    rawValue.toLowerCase().startsWith("https://")
  ) {
    const parsed = new URL(rawValue);
    if (parsed.origin !== siteOrigin) return null;
    return parsed.pathname;
  }
  return rawValue.split("#")[0].split("?")[0];
}

function isMissingTrailingSlash(
  rawValue,
  resolvedRelPath,
  fileSet,
  siteOrigin
) {
  if (resolvedRelPath === null || resolvedRelPath.startsWith("..")) {
    return false;
  }

  const trimmed = resolvedRelPath.replace(/\/+$/, "");
  if (trimmed === "") {
    return false;
  }

  // Only flag routes backed solely by a directory index (<dir>/index.html),
  // which static hosts like GitHub Pages 301-redirect when requested without "/".
  if (fileSet.has(trimmed) || !fileSet.has(`${trimmed}/index.html`)) {
    return false;
  }

  const rawPathname = extractRawPathname(rawValue, siteOrigin);
  if (!rawPathname) {
    return false;
  }

  return !rawPathname.endsWith("/");
}

function targetExistsInDist(resolvedRelPath, fileSet) {
  if (resolvedRelPath === null) return true;
  if (resolvedRelPath.startsWith("..")) return false;

  const trimmed = resolvedRelPath.replace(/\/+$/, "");
  if (trimmed === "") {
    return fileSet.has("index.html");
  }

  return (
    fileSet.has(trimmed) ||
    fileSet.has(`${trimmed}/index.html`) ||
    fileSet.has(`${trimmed}.html`)
  );
}

function isPostPage(relPath, isBilingual = false) {
  if (!relPath.endsWith("/index.html")) {
    return false;
  }

  let slugPart = null;
  if (isBilingual) {
    const match = relPath.match(/^(?:zh|en|ja|ko)\/posts\/(.+)\/index\.html$/);
    if (!match) return false;
    slugPart = match[1];
  } else {
    if (!relPath.startsWith("posts/")) {
      return false;
    }
    slugPart = relPath.slice("posts/".length, -"/index.html".length);
  }

  return slugPart.length > 0 && !/^\d+$/.test(slugPart);
}

async function validateRssFile(
  absDistDir,
  relPath,
  fileSet,
  siteOrigin,
  errors
) {
  const rss = await fs.readFile(path.join(absDistDir, relPath), "utf8");
  if (!/<rss\b/i.test(rss) || !/<channel\b/i.test(rss)) {
    errors.push(`${relPath} is missing required <rss>/<channel> elements.`);
  }
  const itemBlocks = [...rss.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];
  const items = itemBlocks.length;
  if (items === 0) {
    errors.push(`${relPath} contains 0 <item> entries.`);
  }

  let trailingSlashErrors = 0;
  for (const itemMatch of itemBlocks) {
    const linkMatch = itemMatch[1].match(/<link>([^<]+)<\/link>/i);
    const link = linkMatch ? decodeHtmlEntities(linkMatch[1].trim()) : "";
    if (!link || !isInternalRef(link, siteOrigin)) continue;
    const resolvedLink = resolveInternalPath(link, relPath, siteOrigin);
    if (isMissingTrailingSlash(link, resolvedLink, fileSet, siteOrigin)) {
      trailingSlashErrors += 1;
      errors.push(
        `Missing trailing slash in ${relPath}: <link>${link}</link> (directory route should end with "/")`
      );
    }
  }

  return { items, trailingSlashErrors };
}

export async function verifyDist({
  distDir = "dist",
  siteUrl = DEFAULT_SITE_URL,
  allowlistPath = null,
} = {}) {
  const absDistDir = path.resolve(distDir);
  const siteOrigin = new URL(siteUrl).origin;
  const allowlist = await loadAllowlist(allowlistPath);
  const matchedAllowlistKeys = new Set();
  const errors = [];
  const warnings = [];

  const distStat = await statOrNull(absDistDir);
  if (!distStat || !distStat.isDirectory()) {
    return {
      generated_at: new Date().toISOString(),
      ok: false,
      dist_dir: absDistDir,
      stats: {
        total_files: 0,
        total_bytes: 0,
        html_pages: 0,
        post_pages: 0,
        rss_items: 0,
        sitemap_urls: 0,
        pagefind_pages: 0,
        internal_refs_checked: 0,
        broken_internal_refs: 0,
        allowlisted_broken_refs: 0,
        trailing_slash_errors: 0,
        katex_error_pages: 0,
        largest_files: [],
      },
      errors: [`Build directory not found: ${absDistDir}`],
      warnings,
    };
  }

  const allFiles = await walkFiles(absDistDir);
  const fileSet = new Set(allFiles.map(file => file.relPath));
  const isBilingual =
    fileSet.has("zh/index.html") || fileSet.has("en/index.html");
  const activeLocales = isBilingual
    ? [
        "zh",
        "en",
        ...EXTRA_SUPPORTED_LOCALES.filter(locale =>
          fileSet.has(`${locale}/index.html`)
        ),
      ]
    : [];
  const totalBytes = allFiles.reduce((sum, file) => sum + file.size, 0);
  const largestFiles = [...allFiles]
    .sort((a, b) => b.size - a.size)
    .slice(0, 5)
    .map(file => ({ path: file.relPath, bytes: file.size }));

  const requiredFiles = isBilingual
    ? [
        ...REQUIRED_FILES,
        ...activeLocales.flatMap(locale => buildLocaleRequiredFiles(locale)),
      ]
    : REQUIRED_FILES;

  for (const requiredRel of requiredFiles) {
    if (!fileSet.has(requiredRel)) {
      errors.push(`Missing required build artifact: ${requiredRel}`);
    } else {
      const target = allFiles.find(file => file.relPath === requiredRel);
      if (target && target.size === 0) {
        errors.push(`Required build artifact is empty: ${requiredRel}`);
      }
    }
  }

  // Validate robots.txt
  if (fileSet.has("robots.txt")) {
    const robots = await fs.readFile(
      path.join(absDistDir, "robots.txt"),
      "utf8"
    );
    if (!/sitemap:/i.test(robots)) {
      warnings.push("robots.txt does not declare a Sitemap directive.");
    }
  }

  // Validate RSS feed(s)
  let rssItems = 0;
  let trailingSlashErrors = 0;
  if (fileSet.has("rss.xml")) {
    const rssCheck = await validateRssFile(
      absDistDir,
      "rss.xml",
      fileSet,
      siteOrigin,
      errors
    );
    rssItems = rssCheck.items;
    trailingSlashErrors += rssCheck.trailingSlashErrors;
  }
  if (isBilingual) {
    for (const locale of activeLocales) {
      const localeRss = `${locale}/rss.xml`;
      if (fileSet.has(localeRss)) {
        const localeRssCheck = await validateRssFile(
          absDistDir,
          localeRss,
          fileSet,
          siteOrigin,
          errors
        );
        trailingSlashErrors += localeRssCheck.trailingSlashErrors;
      }
    }
  }

  // Validate sitemap index & referenced sitemaps
  let sitemapUrls = 0;
  let brokenInternalRefs = 0;
  if (fileSet.has("sitemap-index.xml")) {
    const sitemapIndex = await fs.readFile(
      path.join(absDistDir, "sitemap-index.xml"),
      "utf8"
    );
    const locs = [...sitemapIndex.matchAll(/<loc>([^<]+)<\/loc>/gi)].map(m =>
      m[1].trim()
    );
    if (locs.length === 0) {
      errors.push("sitemap-index.xml contains no <loc> sitemap references.");
    }
    for (const loc of locs) {
      const relSitemap = resolveInternalPath(
        loc,
        "sitemap-index.xml",
        siteOrigin
      );
      if (!relSitemap || !fileSet.has(relSitemap)) {
        errors.push(`Referenced sitemap file not found in dist: ${loc}`);
        continue;
      }
      const sitemapXml = await fs.readFile(
        path.join(absDistDir, relSitemap),
        "utf8"
      );
      const urlLocs = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map(m =>
        decodeHtmlEntities(m[1].trim())
      );
      sitemapUrls += urlLocs.length;
      for (const urlLoc of urlLocs) {
        if (!isInternalRef(urlLoc, siteOrigin)) continue;
        const resolvedLoc = resolveInternalPath(urlLoc, relSitemap, siteOrigin);
        if (!targetExistsInDist(resolvedLoc, fileSet)) {
          brokenInternalRefs += 1;
          errors.push(
            `Broken sitemap <loc> in ${relSitemap}: ${urlLoc} (resolved: ${resolvedLoc})`
          );
        } else if (
          isMissingTrailingSlash(urlLoc, resolvedLoc, fileSet, siteOrigin)
        ) {
          trailingSlashErrors += 1;
          errors.push(
            `Missing trailing slash in ${relSitemap}: <loc>${urlLoc}</loc> (directory route should end with "/")`
          );
        }
      }
    }
    if (sitemapUrls === 0) {
      errors.push("Sitemap files contain 0 <url> entries.");
    }
  }

  // Validate Pagefind index metadata
  let pagefindPages = 0;
  if (fileSet.has("pagefind/pagefind-entry.json")) {
    try {
      const entryRaw = await fs.readFile(
        path.join(absDistDir, "pagefind/pagefind-entry.json"),
        "utf8"
      );
      const entry = JSON.parse(entryRaw);
      const languages = entry?.languages ?? {};
      const localePageCounts = { zh: 0, en: 0, ja: 0, ko: 0 };
      for (const [langCode, langMeta] of Object.entries(languages)) {
        const count =
          typeof langMeta?.page_count === "number" ? langMeta.page_count : 0;
        pagefindPages += count;
        const normalized = langCode.toLowerCase();
        if (normalized === "zh" || normalized.startsWith("zh-")) {
          localePageCounts.zh += count;
        } else if (normalized === "en" || normalized.startsWith("en-")) {
          localePageCounts.en += count;
        } else if (normalized === "ja" || normalized.startsWith("ja-")) {
          localePageCounts.ja += count;
        } else if (normalized === "ko" || normalized.startsWith("ko-")) {
          localePageCounts.ko += count;
        }
      }
      if (pagefindPages === 0) {
        errors.push("Pagefind index reports 0 indexed pages.");
      }
      if (isBilingual) {
        if (localePageCounts.zh === 0) {
          errors.push(
            "Pagefind index is missing Chinese (zh/zh-cn) indexed pages in bilingual build."
          );
        }
        if (localePageCounts.en === 0) {
          errors.push(
            "Pagefind index is missing English (en) indexed pages in bilingual build."
          );
        }
        if (activeLocales.includes("ja") && localePageCounts.ja === 0) {
          errors.push(
            "Pagefind index is missing Japanese (ja) indexed pages in multilingual build."
          );
        }
        if (activeLocales.includes("ko") && localePageCounts.ko === 0) {
          errors.push(
            "Pagefind index is missing Korean (ko) indexed pages in multilingual build."
          );
        }
      }
    } catch (error) {
      errors.push(
        `Failed to parse pagefind/pagefind-entry.json: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  // Crawl all HTML pages
  const htmlFiles = allFiles.filter(file => file.relPath.endsWith(".html"));
  const postPages = htmlFiles.filter(file =>
    isPostPage(file.relPath, isBilingual)
  ).length;
  let internalRefsChecked = 0;
  let allowlistedBrokenRefs = 0;
  let katexErrorPages = 0;

  for (const htmlFile of htmlFiles) {
    const content = await fs.readFile(htmlFile.fullPath, "utf8");

    const titleMatch = content.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (!titleMatch || titleMatch[1].trim().length === 0) {
      errors.push(`Page is missing a non-empty <title>: ${htmlFile.relPath}`);
    }

    const renderedBody = stripCodeBlocks(stripNonRenderedContent(content));
    if (hasKatexRenderError(renderedBody)) {
      katexErrorPages += 1;
      errors.push(`KaTeX render error detected in page: ${htmlFile.relPath}`);
    }

    const internalRefs = extractInternalRefs(content, siteOrigin);
    for (const ref of internalRefs) {
      internalRefsChecked += 1;
      const resolved = resolveInternalPath(
        ref.value,
        htmlFile.relPath,
        siteOrigin
      );
      if (!targetExistsInDist(resolved, fileSet)) {
        const allowKey = `${htmlFile.relPath}::${ref.value}`;
        if (allowlist.has(allowKey)) {
          allowlistedBrokenRefs += 1;
          matchedAllowlistKeys.add(allowKey);
          warnings.push(
            `Allowlisted legacy broken ref in ${htmlFile.relPath}: <${ref.tag} ${ref.attr}="${ref.value}"> (${allowlist.get(allowKey)})`
          );
          continue;
        }
        brokenInternalRefs += 1;
        errors.push(
          `Broken internal reference in ${htmlFile.relPath}: <${ref.tag} ${ref.attr}="${ref.value}"> (resolved: ${resolved})`
        );
      } else if (
        isMissingTrailingSlash(ref.value, resolved, fileSet, siteOrigin)
      ) {
        trailingSlashErrors += 1;
        errors.push(
          `Missing trailing slash in ${htmlFile.relPath}: <${ref.tag} ${ref.attr}="${ref.value}"> (directory route should end with "/")`
        );
      }
    }
  }

  for (const [allowKey] of allowlist) {
    if (!matchedAllowlistKeys.has(allowKey)) {
      warnings.push(
        `Allowlist entry is no longer broken and can be removed: ${allowKey}`
      );
    }
  }

  return {
    generated_at: new Date().toISOString(),
    ok: errors.length === 0,
    dist_dir: absDistDir,
    stats: {
      total_files: allFiles.length,
      total_bytes: totalBytes,
      html_pages: htmlFiles.length,
      post_pages: postPages,
      rss_items: rssItems,
      sitemap_urls: sitemapUrls,
      pagefind_pages: pagefindPages,
      internal_refs_checked: internalRefsChecked,
      broken_internal_refs: brokenInternalRefs,
      allowlisted_broken_refs: allowlistedBrokenRefs,
      trailing_slash_errors: trailingSlashErrors,
      katex_error_pages: katexErrorPages,
      largest_files: largestFiles,
    },
    errors,
    warnings,
  };
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const report = await verifyDist(options);

  if (options.jsonPath) {
    const absJsonPath = path.resolve(options.jsonPath);
    await fs.mkdir(path.dirname(absJsonPath), { recursive: true });
    await fs.writeFile(absJsonPath, `${JSON.stringify(report, null, 2)}\n`);
  }

  const { stats } = report;
  writeStdout(
    `[verify-dist] pages=${stats.html_pages} posts=${stats.post_pages} rss=${stats.rss_items} sitemap=${stats.sitemap_urls} pagefind=${stats.pagefind_pages} refs=${stats.internal_refs_checked} broken=${stats.broken_internal_refs} allowlisted=${stats.allowlisted_broken_refs} trailing_slash=${stats.trailing_slash_errors} katex_errors=${stats.katex_error_pages} size=${formatBytes(stats.total_bytes)}`
  );

  for (const warning of report.warnings) {
    writeStderr(`[verify-dist][warn] ${warning}`);
  }
  for (const error of report.errors) {
    writeStderr(`[verify-dist][error] ${error}`);
  }

  if (!report.ok) {
    process.exitCode = 1;
  }
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch(error => {
    writeStderr(
      `[verify-dist] fatal: ${error instanceof Error ? error.message : String(error)}`
    );
    process.exitCode = 1;
  });
}
