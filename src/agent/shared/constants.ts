import { execFileSync } from "node:child_process";
import path from "node:path";

// Explicit override → git toplevel → cwd. Makes `node .tmp/agent-build/...`
// and the Astro build agree on where the repo is regardless of cwd.
function resolveRepoRoot() {
  if (process.env.BLOG_AGENT_REPO_ROOT) {
    return path.resolve(process.env.BLOG_AGENT_REPO_ROOT);
  }

  try {
    const toplevel = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();

    if (toplevel) {
      return toplevel;
    }
  } catch {
    // Not a git checkout (e.g. exported tarball); fall through.
  }

  return process.cwd();
}

export const REPO_ROOT = resolveRepoRoot();
export const BLOG_ROOT = path.join(REPO_ROOT, "src", "data", "blog");
export const AGENT_ROOT = path.join(REPO_ROOT, "src", "data", "agent");
export const SIDECAR_ROOT = path.join(AGENT_ROOT, "posts");
export const SITE_SIDECAR_ROOT = path.join(AGENT_ROOT, "site");
export const MEMORY_ROOT = path.join(AGENT_ROOT, "memory");
export const VISUAL_ROOT = path.join(AGENT_ROOT, "visual");
export const VISUAL_RUNS_ROOT = path.join(VISUAL_ROOT, "runs");
export const VISUAL_LATEST_PATH = path.join(VISUAL_ROOT, "latest.json");
export const DIST_ROOT = path.join(REPO_ROOT, "dist");

export const BLOG_PATH = "src/data/blog";
export const AGENT_DATA_DIR = "src/data/agent";
export const AGENT_POSTS_DIR = "src/data/agent/posts";
export const AGENT_SITE_DIR = "src/data/agent/site";
export const AGENT_MEMORY_DIR = "src/data/agent/memory";
export const AGENT_KNOWLEDGE_DIR = "src/data/agent/knowledge";
export const AGENT_VISUAL_DIR = "src/data/agent/visual";

export const GLOBAL_RULES_PATH = path.join(MEMORY_ROOT, "global.json");
export const SERIES_MEMORY_PATH = path.join(MEMORY_ROOT, "series.json");
export const TOPIC_MEMORY_PATH = path.join(MEMORY_ROOT, "topics.json");
export const NEGATIVE_MEMORY_PATH = path.join(
  MEMORY_ROOT,
  "negative-patterns.json"
);
export const KNOWLEDGE_ROOT = path.join(AGENT_ROOT, "knowledge");
export const KNOWLEDGE_MAP_PATH = path.join(KNOWLEDGE_ROOT, "map.json");
export const KNOWLEDGE_OVERRIDES_PATH = path.join(
  KNOWLEDGE_ROOT,
  "overrides.yml"
);
export const CONTENT_SCHEMA_PATH = path.join(
  REPO_ROOT,
  "src",
  "content.config.ts"
);
export const LEGACY_MEMORY_PATH = path.join(
  REPO_ROOT,
  ".github",
  "agents",
  "blog-memory.md"
);
export const LEGACY_RULES_PATH = path.join(
  REPO_ROOT,
  ".github",
  "instructions",
  "blog-format.instructions.md"
);

export const FRONTMATTER_FIELD_ORDER = [
  "title",
  "pubDatetime",
  "modDatetime",
  "description",
  "slug",
  "draft",
  "localOnly",
  "agentExperiment",
  "agentExperimentNote",
  "featured",
  "tags",
  "author",
  "ogImage",
  "canonicalURL",
  "hideEditPost",
  "timezone",
];
export const PREFERRED_FRONTMATTER_ORDER = FRONTMATTER_FIELD_ORDER;
export const SEVERITY_ORDER = ["info", "warn", "error"];

export const SAFE_FIX_CODES = new Set([
  "missing-draft",
  "empty-image-alt",
  "missing-code-language",
]);

export const DEFAULT_MODEL = "gemini-helium";
export const DEFAULT_PROVIDER = "auto";
export const DEFAULT_RUN_MODE = "cli";
