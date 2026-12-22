import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { verifyDist } from "../scripts/verify-dist.mjs";
import {
  buildCiSummaryMarkdown,
  PR_COMMENT_MARKER,
} from "../scripts/ci-summary.mjs";
import { evaluateResults } from "../scripts/ci-gate.mjs";

async function createMinimalValidDist(rootDir) {
  const files = {
    "index.html":
      '<!doctype html><html><head><title>Home</title><meta property="og:image" content="https://deepcity.github.io/og.png"></head><body><a href="/posts/hello-world">Post</a><a href="/tags/%E8%AE%BA%E6%96%87/">Tag</a><a href="zotero://open-pdf/0_TEST">Zotero</a><a href="https://example.com">External</a></body></html>',
    "404.html":
      "<!doctype html><html><head><title>404</title></head><body>Not found</body></html>",
    "og.png": "fake-png",
    "robots.txt":
      "User-agent: *\nAllow: /\nSitemap: https://deepcity.github.io/sitemap-index.xml\n",
    "rss.xml":
      '<?xml version="1.0"?><rss version="2.0"><channel><title>Blog</title><item><title>Hello</title></item></channel></rss>',
    "sitemap-index.xml":
      '<?xml version="1.0"?><sitemapindex><sitemap><loc>https://deepcity.github.io/sitemap-0.xml</loc></sitemap></sitemapindex>',
    "sitemap-0.xml":
      '<?xml version="1.0"?><urlset><url><loc>https://deepcity.github.io/</loc></url></urlset>',
    "posts/index.html":
      "<!doctype html><html><head><title>Posts</title></head><body></body></html>",
    "posts/hello-world/index.html":
      '<!doctype html><html><head><title>Hello World</title></head><body><pre><code>&lt;span class="katex-error"&gt;ignored inside code&lt;/span&gt;</code></pre></body></html>',
    "tags/index.html":
      "<!doctype html><html><head><title>Tags</title></head><body></body></html>",
    "tags/论文/index.html":
      "<!doctype html><html><head><title>论文</title></head><body></body></html>",
    "archives/index.html":
      "<!doctype html><html><head><title>Archives</title></head><body></body></html>",
    "search/index.html":
      '<!doctype html><html><head><title>Search</title></head><body><script src="/pagefind/pagefind.js"></script></body></html>',
    "pagefind/pagefind.js": "export const search = () => [];",
    "pagefind/pagefind-entry.json": JSON.stringify({
      version: "1.4.0",
      languages: { "zh-cn": { page_count: 1 } },
    }),
  };

  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(rootDir, relPath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content, "utf8");
  }
}

test("verifyDist passes on a valid static site including encoded Chinese routes", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "verify-dist-ok-"));
  try {
    await createMinimalValidDist(tmpDir);
    const report = await verifyDist({
      distDir: tmpDir,
      siteUrl: "https://deepcity.github.io",
    });

    assert.equal(report.ok, true, report.errors.join("\n"));
    assert.equal(report.stats.post_pages, 1);
    assert.equal(report.stats.rss_items, 1);
    assert.equal(report.stats.sitemap_urls, 1);
    assert.equal(report.stats.pagefind_pages, 1);
    assert.equal(report.stats.broken_internal_refs, 0);
    assert.equal(report.stats.katex_error_pages, 0);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("verifyDist flags broken internal links and rendered KaTeX errors", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "verify-dist-fail-"));
  try {
    await createMinimalValidDist(tmpDir);
    await fs.writeFile(
      path.join(tmpDir, "posts/hello-world/index.html"),
      '<!doctype html><html><head><title>Broken</title></head><body><a href="/posts/does-not-exist">Missing</a><span class="katex-error">\\badcmd</span></body></html>',
      "utf8"
    );

    const report = await verifyDist({
      distDir: tmpDir,
      siteUrl: "https://deepcity.github.io",
    });

    assert.equal(report.ok, false);
    assert.equal(report.stats.broken_internal_refs, 1);
    assert.equal(report.stats.katex_error_pages, 1);
    assert.ok(report.errors.some(err => err.includes("/posts/does-not-exist")));
    assert.ok(report.errors.some(err => err.includes("KaTeX render error")));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("verifyDist ratchets allowlisted legacy broken links as warnings while blocking new ones", async () => {
  const tmpDir = await fs.mkdtemp(
    path.join(os.tmpdir(), "verify-dist-allowlist-")
  );
  try {
    await createMinimalValidDist(tmpDir);
    await fs.writeFile(
      path.join(tmpDir, "posts/hello-world/index.html"),
      '<!doctype html><html><head><title>Legacy</title></head><body><a href="../legacy.md">Legacy</a></body></html>',
      "utf8"
    );
    const allowlistPath = path.join(tmpDir, "allowlist.json");
    await fs.writeFile(
      allowlistPath,
      JSON.stringify({
        ignored_broken_refs: [
          {
            page: "posts/hello-world/index.html",
            href: "../legacy.md",
            reason: "Legacy link",
          },
        ],
      }),
      "utf8"
    );

    const passReport = await verifyDist({
      distDir: tmpDir,
      siteUrl: "https://deepcity.github.io",
      allowlistPath,
    });
    assert.equal(passReport.ok, true, passReport.errors.join("\n"));
    assert.equal(passReport.stats.broken_internal_refs, 0);
    assert.equal(passReport.stats.allowlisted_broken_refs, 1);
    assert.equal(passReport.warnings.length, 1);

    await fs.writeFile(
      path.join(tmpDir, "posts/hello-world/index.html"),
      '<!doctype html><html><head><title>Legacy</title></head><body><a href="../legacy.md">Legacy</a><a href="/posts/new-broken">New</a></body></html>',
      "utf8"
    );
    const failReport = await verifyDist({
      distDir: tmpDir,
      siteUrl: "https://deepcity.github.io",
      allowlistPath,
    });
    assert.equal(failReport.ok, false);
    assert.equal(failReport.stats.broken_internal_refs, 1);
    assert.equal(failReport.stats.allowlisted_broken_refs, 1);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("buildCiSummaryMarkdown renders PR sticky marker, local fix command, and dist stats", () => {
  const md = buildCiSummaryMarkdown({
    mode: "pr-comment",
    jobs: [
      "Code Quality & Tests=success",
      "Blog Agent Audit=failure",
      "Build & Site Verification=success",
    ],
    agentReport: {
      summary: {
        processed: 2,
        skipped: 1,
        stale_count: 1,
        missing_count: 0,
        error_count: 0,
        warn_count: 1,
        knowledge_stale: false,
      },
      results: [
        {
          post_id: "demo-post",
          source_path: "src/data/blog/demo-post.md",
          status: "stale",
          hard_checks: [{ code: "body-h1", severity: "warn" }],
        },
      ],
    },
    distReport: {
      ok: true,
      stats: {
        html_pages: 42,
        post_pages: 40,
        rss_items: 40,
        sitemap_urls: 42,
        pagefind_pages: 40,
        internal_refs_checked: 300,
        broken_internal_refs: 0,
        katex_error_pages: 0,
        total_files: 120,
        total_bytes: 2_500_000,
        largest_files: [{ path: "astropaper-og.jpg", bytes: 148774 }],
      },
      errors: [],
      warnings: [],
    },
    runUrl: "https://github.com/Deepcity/deepcity.github.io/actions/runs/1",
  });

  assert.ok(md.startsWith(PR_COMMENT_MARKER));
  assert.ok(md.includes("Code Quality & Tests"));
  assert.ok(md.includes('./agent "src/data/blog/demo-post.md"'));
  assert.ok(md.includes("42 total (40 posts)"));
  assert.ok(md.includes("View full workflow run"));
});

test("buildCiSummaryMarkdown renders pnpm audit vulnerability summary", () => {
  const md = buildCiSummaryMarkdown({
    title: "Weekly Dependency Security Audit",
    auditReport: {
      metadata: {
        vulnerabilities: { critical: 1, high: 2, moderate: 3, low: 4 },
      },
      advisories: {
        1: {
          module_name: "cross-spawn",
          severity: "high",
          title: "Argument injection",
          patched_versions: ">=7.1.0",
        },
      },
    },
  });

  assert.ok(md.includes("Weekly Dependency Security Audit"));
  assert.ok(md.includes("| High | 2 |"));
  assert.ok(md.includes("`cross-spawn`"));
});

test("evaluateResults passes when all checks succeed and lists non-success checks", () => {
  assert.deepEqual(
    evaluateResults({
      actionlint: "success",
      lint: "success",
      format: "success",
      test: "success",
      knowledge: "success",
      agentAudit: "success",
      build: "success",
    }),
    []
  );

  assert.deepEqual(
    evaluateResults({
      actionlint: "success",
      lint: "failure",
      build: "cancelled",
    }),
    [
      ["lint", "failure"],
      ["build", "cancelled"],
    ]
  );

  assert.equal(evaluateResults({}).length, 1);
  assert.equal(evaluateResults(null).length, 1);
});
