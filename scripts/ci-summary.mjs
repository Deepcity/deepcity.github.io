#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const PR_COMMENT_MARKER = "<!-- blog-ci-summary -->";

function writeStdout(message = "") {
  process.stdout.write(`${message}\n`);
}

function writeStderr(message = "") {
  process.stderr.write(`${message}\n`);
}

function parseCliArgs(argv) {
  const options = {
    agentReportPath: null,
    distReportPath: null,
    auditReportPath: null,
    mode: "summary",
    title: null,
    outputPath: null,
    runUrl: null,
    jobs: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--") continue;
    if (token === "--agent-report" && argv[i + 1]) {
      options.agentReportPath = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--agent-report=")) {
      options.agentReportPath = token.slice("--agent-report=".length);
    } else if (token === "--dist-report" && argv[i + 1]) {
      options.distReportPath = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--dist-report=")) {
      options.distReportPath = token.slice("--dist-report=".length);
    } else if (token === "--audit-report" && argv[i + 1]) {
      options.auditReportPath = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--audit-report=")) {
      options.auditReportPath = token.slice("--audit-report=".length);
    } else if (token === "--mode" && argv[i + 1]) {
      options.mode = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--mode=")) {
      options.mode = token.slice("--mode=".length);
    } else if (token === "--title" && argv[i + 1]) {
      options.title = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--title=")) {
      options.title = token.slice("--title=".length);
    } else if (token === "--output" && argv[i + 1]) {
      options.outputPath = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--output=")) {
      options.outputPath = token.slice("--output=".length);
    } else if (token === "--run-url" && argv[i + 1]) {
      options.runUrl = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--run-url=")) {
      options.runUrl = token.slice("--run-url=".length);
    } else if (token === "--job" && argv[i + 1]) {
      options.jobs.push(argv[i + 1]);
      i += 1;
    } else if (token.startsWith("--job=")) {
      options.jobs.push(token.slice("--job=".length));
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }

  return options;
}

async function readJsonOrNull(filePath) {
  if (!filePath) return null;
  try {
    const raw = await fs.readFile(path.resolve(filePath), "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function formatBytes(bytes) {
  if (typeof bytes !== "number" || Number.isNaN(bytes)) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatJobStatus(status) {
  const normalized = String(status ?? "unknown").toLowerCase();
  if (normalized === "success") return "✅ Pass";
  if (normalized === "failure") return "❌ Fail";
  if (normalized === "cancelled") return "⚪ Cancelled";
  if (normalized === "skipped") return "⏭️ Skipped";
  return `ℹ️ ${status}`;
}

function escapeCell(value) {
  return String(value ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

function renderJobsSection(jobs) {
  if (!jobs.length) return [];
  const lines = [
    "### Workflow Checks",
    "",
    "| Check | Result |",
    "| :--- | :--- |",
  ];

  for (const entry of jobs) {
    const idx = entry.indexOf("=");
    if (idx <= 0) continue;
    const label = entry.slice(0, idx).trim();
    const status = entry.slice(idx + 1).trim();
    lines.push(`| ${escapeCell(label)} | ${formatJobStatus(status)} |`);
  }

  lines.push("");
  return lines;
}

function renderAgentSection(agentReport) {
  if (!agentReport) return [];
  const summary = agentReport.summary ?? {};
  const results = Array.isArray(agentReport.results) ? agentReport.results : [];
  const gc = agentReport.gc ?? null;

  const processed = Number(summary.processed ?? results.length ?? 0);
  const skipped = Number(summary.skipped ?? 0);
  const stale = Number(summary.stale_count ?? 0);
  const missing = Number(summary.missing_count ?? 0);
  const errors = Number(summary.error_count ?? 0);
  const warnings = Number(summary.warn_count ?? 0);
  const knowledgeStale = Boolean(summary.knowledge_stale);
  const homeStale = Boolean(
    agentReport.home_panel?.stale ?? summary.home_panel_stale ?? false
  );
  const orphanCount = Array.isArray(gc?.orphan_sidecars)
    ? gc.orphan_sidecars.length
    : Number(summary.orphan_count ?? 0);

  const lines = [
    "### Blog Agent Audit",
    "",
    "| Metric | Value |",
    "| :--- | :--- |",
    `| Posts inspected | ${processed} |`,
    `| Fresh sidecars | ${skipped} |`,
    `| Stale / Missing sidecars | ${stale} stale, ${missing} missing |`,
    `| Hard-check issues | ${errors} error(s), ${warnings} warning(s) |`,
    `| Knowledge map | ${knowledgeStale ? "⚠️ Stale" : "✅ Fresh"} |`,
    `| Home panel | ${homeStale ? "⚠️ Stale" : "✅ Fresh"} |`,
    `| Orphan sidecars | ${orphanCount} |`,
    "",
  ];

  const needsLocalSync =
    stale > 0 || missing > 0 || knowledgeStale || homeStale || orphanCount > 0;

  if (needsLocalSync) {
    const stalePosts = results
      .filter(
        item =>
          item?.status === "stale" ||
          item?.status === "missing" ||
          item?.stale === true ||
          item?.missing === true
      )
      .map(item => item.source_path || item.post_id)
      .filter(Boolean);

    const fixCommand =
      stalePosts.length > 0 && stalePosts.length <= 3 && !orphanCount
        ? `./agent ${stalePosts.map(p => `"${p}"`).join(" ")}`
        : "./agent --all";

    lines.push("> [!WARNING]");
    lines.push(
      "> Committed blog agent artifacts are out of sync with the Markdown sources. Regenerate locally and commit the updated sidecars:"
    );
    lines.push(">");
    lines.push("> ```bash");
    lines.push(`> ${fixCommand}`);
    lines.push("> git add src/data/agent src/data/blog");
    lines.push('> git commit -m "chore(agent): regenerate sidecars"');
    lines.push("> ```");
    lines.push("");
  }

  const flaggedPosts = results.filter(item => {
    const hardChecks = Array.isArray(item?.hard_checks) ? item.hard_checks : [];
    const hasErrorOrWarn = hardChecks.some(
      check => check?.severity === "error" || check?.severity === "warn"
    );
    return (
      hasErrorOrWarn ||
      item?.status === "stale" ||
      item?.status === "missing" ||
      item?.stale === true ||
      item?.missing === true
    );
  });

  if (flaggedPosts.length > 0) {
    const maxRows = 15;
    lines.push(
      `<details><summary>Inspect ${flaggedPosts.length} post(s) with status notes or hard-check warnings</summary>`
    );
    lines.push("");
    lines.push("| Post | State | Hard-check Summary |");
    lines.push("| :--- | :--- | :--- |");
    for (const item of flaggedPosts.slice(0, maxRows)) {
      const postLabel = item.post_id || item.source_path || "unknown";
      const state =
        item.status ??
        (item.missing ? "missing" : item.stale ? "stale" : "fresh");
      const checks = (item.hard_checks ?? []).filter(
        check => check?.severity === "error" || check?.severity === "warn"
      );
      const checkCodes =
        checks.length > 0
          ? [...new Set(checks.map(check => check.code))].join(", ")
          : "none";
      lines.push(
        `| \`${escapeCell(postLabel)}\` | ${escapeCell(state)} | ${escapeCell(checkCodes)} |`
      );
    }
    if (flaggedPosts.length > maxRows) {
      lines.push(
        `| _...and ${flaggedPosts.length - maxRows} more_ | | Download the \`blog-agent-report\` artifact for full details |`
      );
    }
    lines.push("");
    lines.push("</details>");
    lines.push("");
  }

  return lines;
}

function renderDistSection(distReport) {
  if (!distReport) return [];
  const stats = distReport.stats ?? {};
  const errors = Array.isArray(distReport.errors) ? distReport.errors : [];
  const warnings = Array.isArray(distReport.warnings)
    ? distReport.warnings
    : [];
  const largestFiles = Array.isArray(stats.largest_files)
    ? stats.largest_files
    : [];

  const lines = [
    "### Build & Site Verification",
    "",
    "| Metric | Value |",
    "| :--- | :--- |",
    `| Verification status | ${distReport.ok ? "✅ Passed" : "❌ Failed"} |`,
    `| HTML pages / Posts | ${stats.html_pages ?? 0} total (${stats.post_pages ?? 0} posts) |`,
    `| RSS items / Sitemap URLs | ${stats.rss_items ?? 0} RSS / ${stats.sitemap_urls ?? 0} sitemap |`,
    `| Pagefind indexed pages | ${stats.pagefind_pages ?? 0} |`,
    `| Internal links & assets checked | ${stats.internal_refs_checked ?? 0} (${stats.broken_internal_refs ?? 0} broken${stats.allowlisted_broken_refs ? `, ${stats.allowlisted_broken_refs} legacy allowlisted` : ""}) |`,
    `| Trailing-slash redirect issues | ${stats.trailing_slash_errors ?? 0} |`,
    `| KaTeX render errors | ${stats.katex_error_pages ?? 0} |`,
    `| Bundle size (\`dist/\`) | ${formatBytes(stats.total_bytes)} (${stats.total_files ?? 0} files) |`,
    "",
  ];

  if (errors.length > 0) {
    lines.push("#### Verification Errors");
    lines.push("");
    for (const error of errors.slice(0, 20)) {
      lines.push(`- ${error}`);
    }
    if (errors.length > 20) {
      lines.push(`- _...and ${errors.length - 20} more error(s)_`);
    }
    lines.push("");
  }

  if (warnings.length > 0) {
    lines.push("#### Verification Warnings");
    lines.push("");
    for (const warning of warnings.slice(0, 10)) {
      lines.push(`- ${warning}`);
    }
    lines.push("");
  }

  if (largestFiles.length > 0) {
    lines.push("<details><summary>Largest built assets</summary>");
    lines.push("");
    lines.push("| File | Size |");
    lines.push("| :--- | ---: |");
    for (const file of largestFiles) {
      lines.push(
        `| \`${escapeCell(file.path)}\` | ${formatBytes(file.bytes)} |`
      );
    }
    lines.push("");
    lines.push("</details>");
    lines.push("");
  }

  return lines;
}

function renderAuditSection(auditReport) {
  if (!auditReport) return [];
  const counts = auditReport.metadata?.vulnerabilities ?? {};
  const advisories = Object.values(auditReport.advisories ?? {});

  const lines = [
    "### Dependency Security Audit (`pnpm audit`)",
    "",
    "| Severity | Count |",
    "| :--- | ---: |",
    `| Critical | ${counts.critical ?? 0} |`,
    `| High | ${counts.high ?? 0} |`,
    `| Moderate | ${counts.moderate ?? 0} |`,
    `| Low | ${counts.low ?? 0} |`,
    "",
  ];

  if (advisories.length > 0) {
    lines.push(
      `<details><summary>Inspect ${advisories.length} advisory item(s)</summary>`
    );
    lines.push("");
    lines.push("| Package | Severity | Title | Patched Versions |");
    lines.push("| :--- | :--- | :--- | :--- |");
    for (const adv of advisories.slice(0, 25)) {
      lines.push(
        `| \`${escapeCell(adv.module_name)}\` | ${escapeCell(adv.severity)} | ${escapeCell(adv.title)} | \`${escapeCell(adv.patched_versions ?? "-")}\` |`
      );
    }
    if (advisories.length > 25) {
      lines.push(
        `| _...and ${advisories.length - 25} more_ | | Download \`pnpm-audit-report\` artifact for full details | |`
      );
    }
    lines.push("");
    lines.push("</details>");
    lines.push("");
  }

  return lines;
}

export function buildCiSummaryMarkdown({
  agentReport = null,
  distReport = null,
  auditReport = null,
  mode = "summary",
  title = null,
  runUrl = null,
  jobs = [],
} = {}) {
  const lines = [];

  if (mode === "pr-comment") {
    lines.push(PR_COMMENT_MARKER);
    lines.push(`## ${title || "Blog CI Verification Summary"}`);
    lines.push("");
  } else if (title) {
    lines.push(`## ${title}`);
    lines.push("");
  }

  lines.push(...renderJobsSection(jobs));
  lines.push(...renderAgentSection(agentReport));
  lines.push(...renderDistSection(distReport));
  lines.push(...renderAuditSection(auditReport));

  if (!agentReport && !distReport && !auditReport && jobs.length === 0) {
    lines.push("_No verification reports were available for this run._");
    lines.push("");
  }

  if (runUrl) {
    lines.push(`---`);
    lines.push(`[View full workflow run](${runUrl})`);
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const [agentReport, distReport, auditReport] = await Promise.all([
    readJsonOrNull(options.agentReportPath),
    readJsonOrNull(options.distReportPath),
    readJsonOrNull(options.auditReportPath),
  ]);

  const markdown = buildCiSummaryMarkdown({
    agentReport,
    distReport,
    auditReport,
    mode: options.mode,
    title: options.title,
    runUrl: options.runUrl,
    jobs: options.jobs,
  });

  if (options.outputPath) {
    const absOutputPath = path.resolve(options.outputPath);
    await fs.mkdir(path.dirname(absOutputPath), { recursive: true });
    await fs.writeFile(absOutputPath, markdown, "utf8");
  } else {
    writeStdout(markdown);
  }
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch(error => {
    writeStderr(
      `[ci-summary] fatal: ${error instanceof Error ? error.message : String(error)}`
    );
    process.exitCode = 1;
  });
}
