import {
  Container,
  Directory,
  ReturnType,
  Secret,
  argument,
  dag,
  func,
  object,
} from "@dagger.io/dagger";

// Keep in sync with mise.toml
const NODE_IMAGE = "node:22-bookworm";
const ACTIONLINT_IMAGE = "rhysd/actionlint:1.7.12";
const WRANGLER_VERSION = "4.176.1";

type CheckStatus = "success" | "failure";

interface CheckRunResult {
  name: string;
  status: CheckStatus;
  ctr: Container;
}

@object()
export class BlogCi {
  private readonly source: Directory;

  constructor(
    @argument({
      defaultPath: "/",
      ignore: [
        "**/node_modules",
        "dist",
        ".astro",
        ".tmp",
        ".ci-out",
        "public/pagefind",
        ".dagger/sdk",
        ".env",
        ".venv",
        "src/data/agent/visual/runs",
      ],
    })
    source: Directory
  ) {
    this.source = source;
  }

  private base(): Container {
    return dag
      .container()
      .from(NODE_IMAGE)
      .withEnvVariable("COREPACK_ENABLE_DOWNLOAD_PROMPT", "0")
      .withEnvVariable("CI", "true")
      .withMountedCache("/pnpm-store", dag.cacheVolume("pnpm-store"))
      .withMountedCache(
        "/root/.cache/node/corepack",
        dag.cacheVolume("corepack")
      )
      .withExec(["corepack", "enable"])
      .withWorkdir("/src")
      .withFile("/src/package.json", this.source.file("package.json"))
      .withFile("/src/pnpm-lock.yaml", this.source.file("pnpm-lock.yaml"))
      .withExec([
        "pnpm",
        "install",
        "--frozen-lockfile",
        "--store-dir",
        "/pnpm-store",
      ])
      .withDirectory("/src", this.source, { exclude: ["node_modules"] })
      .withExec(["git", "config", "--global", "--add", "safe.directory", "*"])
      .withExec(["mkdir", "-p", ".tmp"]);
  }

  private actionlintContainer(): Container {
    return dag
      .container()
      .from(ACTIONLINT_IMAGE)
      .withDirectory("/repo", this.source)
      .withWorkdir("/repo");
  }

  private async run(
    name: string,
    ctr: Container,
    args: string[]
  ): Promise<CheckRunResult> {
    const executed = ctr.withExec(args, { expect: ReturnType.Any });
    const code = await executed.exitCode();
    return {
      name,
      status: code === 0 ? "success" : "failure",
      ctr: executed,
    };
  }

  /** Run ESLint checks in a container */
  @func()
  async lint(): Promise<string> {
    return this.base().withExec(["pnpm", "run", "lint"]).stdout();
  }

  /** Check Prettier formatting across code, configs, and workflows */
  @func()
  async formatCheck(): Promise<string> {
    return this.base().withExec(["pnpm", "run", "format:check"]).stdout();
  }

  /** Run blog agent and CI script unit tests */
  @func()
  async test(): Promise<string> {
    return this.base().withExec(["pnpm", "run", "test"]).stdout();
  }

  /** Verify knowledge map overrides consistency */
  @func()
  async checkKnowledge(): Promise<string> {
    return this.base().withExec(["./agent", "check-knowledge"]).stdout();
  }

  /** Lint GitHub Actions workflow files with actionlint and shellcheck */
  @func()
  async actionlint(): Promise<string> {
    return this.actionlintContainer()
      .withExec(["actionlint", "-color"])
      .stdout();
  }

  /** Build the Astro site and Pagefind index, returning dist/ */
  @func()
  build(): Directory {
    return this.base()
      .withExec(["pnpm", "run", "build"])
      .directory("/src/dist");
  }

  /** Build the site and verify static artifacts, internal links, RSS, Sitemap, Pagefind, and KaTeX */
  @func()
  async verifySite(): Promise<string> {
    return this.base()
      .withExec(["sh", "-c", "pnpm run build && pnpm run verify:site"])
      .stdout();
  }

  /** Run pnpm security audit and render Markdown + JSON reports */
  @func()
  securityAudit(): Directory {
    const audited = this.base()
      .withExec(
        [
          "sh",
          "-c",
          "pnpm audit --audit-level=high --json --registry=https://registry.npmjs.org > .tmp/pnpm-audit.json",
        ],
        { expect: ReturnType.Any }
      )
      .withExec([
        "node",
        "scripts/ci-summary.mjs",
        "--audit-report",
        ".tmp/pnpm-audit.json",
        "--title",
        "Weekly Dependency Security Audit",
        "--output",
        ".tmp/audit-summary.md",
      ]);

    return dag
      .directory()
      .withFile("pnpm-audit.json", audited.file(".tmp/pnpm-audit.json"))
      .withFile("audit-summary.md", audited.file(".tmp/audit-summary.md"));
  }

  /** Run all CI checks in parallel and export reports/ (+ dist/ when build succeeds) */
  @func()
  async ci(mode = "all", baseRef = "main", strict = false): Promise<Directory> {
    const baseCtr = this.base();
    const agentArgs =
      mode === "changed"
        ? [
            "./agent",
            "--changed",
            "--base",
            `origin/${baseRef}`,
            "--mode",
            "ci",
          ]
        : ["./agent", "--all", "--mode", "ci"];

    if (strict) {
      agentArgs.push("--strict");
    }
    agentArgs.push("--report-file", ".tmp/blog-agent-report.json");

    const [
      actionlintRes,
      lintRes,
      formatRes,
      testRes,
      knowledgeRes,
      agentRes,
      buildRes,
    ] = await Promise.all([
      this.run("actionlint", this.actionlintContainer(), [
        "actionlint",
        "-color",
      ]),
      this.run("lint", baseCtr, ["pnpm", "run", "lint"]),
      this.run("format", baseCtr, ["pnpm", "run", "format:check"]),
      this.run("test", baseCtr, ["pnpm", "run", "test"]),
      this.run("knowledge", baseCtr, ["./agent", "check-knowledge"]),
      this.run("agentAudit", baseCtr, agentArgs),
      this.run("build", baseCtr, [
        "sh",
        "-c",
        "pnpm run build && pnpm run verify:site -- --json .tmp/dist-verify-report.json",
      ]),
    ]);

    const results: Record<string, CheckStatus> = {
      actionlint: actionlintRes.status,
      lint: lintRes.status,
      format: formatRes.status,
      test: testRes.status,
      knowledge: knowledgeRes.status,
      agentAudit: agentRes.status,
      build: buildRes.status,
    };

    const [agentTmpEntries, buildTmpEntries] = await Promise.all([
      agentRes.ctr.directory(".tmp").entries(),
      buildRes.ctr.directory(".tmp").entries(),
    ]);

    const hasAgentReport = agentTmpEntries.includes("blog-agent-report.json");
    const hasDistReport = buildTmpEntries.includes("dist-verify-report.json");

    let reportsDir = dag
      .directory()
      .withNewFile("results.json", `${JSON.stringify(results, null, 2)}\n`);

    if (hasAgentReport) {
      reportsDir = reportsDir.withFile(
        "blog-agent-report.json",
        agentRes.ctr.file(".tmp/blog-agent-report.json")
      );
    }
    if (hasDistReport) {
      reportsDir = reportsDir.withFile(
        "dist-verify-report.json",
        buildRes.ctr.file(".tmp/dist-verify-report.json")
      );
    }

    const summaryArgs = [
      "node",
      "scripts/ci-summary.mjs",
      "--mode",
      "pr-comment",
      "--title",
      "Blog CI Verification Summary",
      "--job",
      `Workflow Lint (actionlint)=${results.actionlint}`,
      "--job",
      `ESLint=${results.lint}`,
      "--job",
      `Prettier=${results.format}`,
      "--job",
      `Unit Tests=${results.test}`,
      "--job",
      `Knowledge Map=${results.knowledge}`,
      "--job",
      `Blog Agent Audit=${results.agentAudit}`,
      "--job",
      `Build & Site Verification=${results.build}`,
      "--output",
      "/reports/summary.md",
    ];

    if (hasAgentReport) {
      summaryArgs.push("--agent-report", "/reports/blog-agent-report.json");
    }
    if (hasDistReport) {
      summaryArgs.push("--dist-report", "/reports/dist-verify-report.json");
    }

    const summaryCtr = baseCtr
      .withDirectory("/reports", reportsDir)
      .withExec(summaryArgs);

    let output = dag
      .directory()
      .withDirectory("reports", summaryCtr.directory("/reports"));

    if (buildRes.status === "success") {
      output = output.withDirectory(
        "dist",
        buildRes.ctr.directory("/src/dist")
      );
    }

    return output;
  }

  /** Deploy the built site to a Cloudflare Pages preview branch and return its URL */
  @func()
  async preview(
    branch: string,
    apiToken: Secret,
    accountId: Secret,
    projectName = "deepcity-blog"
  ): Promise<string> {
    const dist = this.build();
    const deployed = dag
      .container()
      .from(NODE_IMAGE)
      .withMountedCache("/root/.npm", dag.cacheVolume("npm-cache"))
      .withDirectory("/dist", dist)
      .withSecretVariable("CLOUDFLARE_API_TOKEN", apiToken)
      .withSecretVariable("CLOUDFLARE_ACCOUNT_ID", accountId)
      .withExec([
        "npx",
        "--yes",
        `wrangler@${WRANGLER_VERSION}`,
        "pages",
        "deploy",
        "/dist",
        `--project-name=${projectName}`,
        `--branch=${branch}`,
        "--commit-dirty=true",
      ]);

    const [stdout, stderr] = await Promise.all([
      deployed.stdout(),
      deployed.stderr(),
    ]);
    const combined = `${stdout}\n${stderr}`;
    const matches = combined.match(/https:\/\/[^\s]+\.pages\.dev/g);
    if (!matches || matches.length === 0) {
      throw new Error(
        `Failed to parse Cloudflare Pages preview URL from wrangler output:\n${combined}`
      );
    }

    return matches[matches.length - 1];
  }
}
