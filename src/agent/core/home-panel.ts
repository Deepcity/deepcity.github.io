import { BLOG_ROOT, DEFAULT_PROVIDER, REPO_ROOT } from "../shared/constants.js";
import {
  listMarkdownFiles,
  readJsonIfExists,
  writeJson,
} from "../shared/fs.js";
import { getHomeSidecarPath } from "../shared/pathing.js";
import { DEFAULT_GLOBAL_RULES } from "../memory/default-global-rules.js";
import { MemoryStore } from "../memory/memory-store.js";
import {
  isPublicPostSnapshot,
  loadPostSnapshot,
} from "../parsers/post-snapshot.js";
import { requestGeminiJson, resolveGeminiConfig } from "../providers/gemini.js";
import {
  dedupeStrings,
  hashContent,
  isoNow,
  repoRelative,
  roundConfidence,
  truncateText,
} from "../shared/utils.js";
import type {
  HomePanelResult,
  HomeSidecar,
  HomeTrackRule,
  PostSnapshot,
  RawJson,
  RecommendedPath,
  RequestedProvider,
} from "../types.js";

interface CompiledTrack {
  id: string;
  label: string;
  patterns: RegExp[];
  tags: string[];
}

interface Track {
  id: string;
  label: string;
  count: number;
  latest_post_id: string;
  latest_post_title: string;
  latest_route_path: string;
  latest_excerpt: string;
  published_at: string | null;
}

interface HomeStats {
  total_posts: number;
  featured_posts: number;
  latest_post_title: string | null;
  latest_post_route_path: string | null;
  latest_post: SnapshotBrief | null;
  featured_post: SnapshotBrief | null;
}

interface SnapshotBrief {
  title: string;
  route_path: string;
  description: string;
  excerpt: string;
}

export interface BuildHomePanelOptions {
  postPaths?: string[];
  provider?: RequestedProvider;
  model?: string;
  apiKey?: string;
  force?: boolean;
  /** false = read-only: report stale/missing instead of regenerating. */
  regenerate?: boolean;
  memoryStore?: MemoryStore;
}

// Track definitions live in global rules (`home_tracks`) so the taxonomy is
// declared once; here they are only compiled into RegExps.
function compileTracks(homeTracks?: HomeTrackRule[]): CompiledTrack[] {
  return (homeTracks ?? DEFAULT_GLOBAL_RULES.home_tracks ?? []).map(track => ({
    id: track.id,
    label: track.label,
    patterns: (track.patterns ?? []).map(pattern =>
      typeof pattern === "string" ? new RegExp(pattern, "iu") : pattern
    ),
    tags: track.tags ?? [],
  }));
}

function sortSnapshotsByPublishedAt(snapshots: PostSnapshot[]): PostSnapshot[] {
  return [...snapshots].sort((left, right) =>
    String(right.pubDatetime ?? "").localeCompare(
      String(left.pubDatetime ?? "")
    )
  );
}

function normalizeTags(tags?: string[]): Set<string> {
  return new Set((tags ?? []).map(tag => String(tag).trim().toLowerCase()));
}

function collectSearchText(snapshot: PostSnapshot): string {
  return [
    snapshot.post_id,
    snapshot.title,
    snapshot.description,
    snapshot.excerpt,
    snapshot.file_path,
  ]
    .filter(Boolean)
    .join(" ");
}

function matchesTrack(snapshot: PostSnapshot, track: CompiledTrack): boolean {
  const searchText = collectSearchText(snapshot);
  const tagSet = normalizeTags(snapshot.tags);

  return (
    track.patterns.some(pattern => pattern.test(searchText)) ||
    track.tags.some(tag => tagSet.has(tag.toLowerCase()))
  );
}

function buildTracks(
  snapshots: PostSnapshot[],
  trackDefinitions: CompiledTrack[]
): Track[] {
  return trackDefinitions
    .map(track => {
      const matches = sortSnapshotsByPublishedAt(
        snapshots.filter(snapshot => matchesTrack(snapshot, track))
      );

      if (matches.length === 0) {
        return null;
      }

      const latest = matches[0];

      return {
        id: track.id,
        label: track.label,
        count: matches.length,
        latest_post_id: latest.post_id,
        latest_post_title: latest.title,
        latest_route_path: latest.route_path,
        latest_excerpt: truncateText(
          latest.description || latest.excerpt || latest.title,
          88
        ),
        published_at: latest.pubDatetime,
      };
    })
    .filter((track): track is Track => Boolean(track))
    .sort((left, right) => {
      if (right.count !== left.count) {
        return right.count - left.count;
      }

      return String(right.published_at ?? "").localeCompare(
        String(left.published_at ?? "")
      );
    });
}

const HOME_PANEL_PROMPT_VERSION = "2026-12-23.1";

function summarizeTrackLabels(tracks: Track[]): string {
  const labels = tracks.slice(0, 4).map(track => track.label);

  if (labels.length === 0) {
    return "系统软件与AI基础设施研究";
  }

  if (labels.length === 1) {
    return labels[0];
  }

  return labels.join("、");
}

function buildSummary(_stats: HomeStats, tracks: Track[]): string {
  const topics = summarizeTrackLabels(tracks);

  return truncateText(
    `本站聚焦${topics}，记录顶会论文精读、系统机制剖析与开源复现实测，面向同行交流与长期研究沉淀。`,
    160
  );
}

function buildAgentRole(): string {
  return "构建期静态生成的研究画像与阅读路线图，用于向来访研究者快速呈现本站核心研究主线与代表入口。";
}

function buildSiteOverview(stats: HomeStats, tracks: Track[]): string {
  const topics = summarizeTrackLabels(tracks);
  const latestTitle = stats.latest_post_title
    ? `近期更新包括《${stats.latest_post_title}》。`
    : "";

  return `当前公开收录${stats.total_posts}篇研究与技术文章，围绕${topics}展开，涵盖性能仿真器对比、分布式训练容错、大模型推理服务与自适应多模态架构等议题。${latestTitle}`.trim();
}

function buildHighlights(stats: HomeStats, tracks: Track[]): string[] {
  const highlights: string[] = [];

  for (const track of tracks.slice(0, 3)) {
    highlights.push(
      `${track.label}（${track.count}篇）：近期代表文章为《${track.latest_post_title}》。`
    );
  }

  if (stats.featured_posts > 0 && stats.featured_post) {
    highlights.push(
      `站点已筛选${stats.featured_posts}篇精选代表作，可从《${stats.featured_post.title}》切入核心研究脉络。`
    );
  } else if (stats.latest_post_title) {
    highlights.push(
      `最新研究笔记《${stats.latest_post_title}》已同步更新，适合作为近期阅读入口。`
    );
  }

  return dedupeStrings(highlights).slice(0, 4);
}

function buildRecommendedPaths(
  stats: HomeStats,
  tracks: Track[]
): RecommendedPath[] {
  const paths: RecommendedPath[] = [];

  if (stats.featured_post) {
    paths.push({
      label: `代表阅读：${stats.featured_post.title}`,
      href: stats.featured_post.route_path,
      description: truncateText(
        stats.featured_post.description ||
          stats.featured_post.excerpt ||
          "从本站精选代表作切入核心研究问题。",
        80
      ),
    });
  } else if (stats.latest_post) {
    paths.push({
      label: `近期更新：${stats.latest_post.title}`,
      href: stats.latest_post.route_path,
      description: truncateText(
        stats.latest_post.description ||
          stats.latest_post.excerpt ||
          "从最近一篇研究笔记开始了解当前关注议题。",
        80
      ),
    });
  }

  for (const trackId of [
    "llm-simulation",
    "llm-systems",
    "mllm-frontier",
    "agent-engineering",
  ]) {
    const track = tracks.find(item => item.id === trackId);

    if (!track) {
      continue;
    }

    paths.push({
      label: track.label,
      href: track.latest_route_path,
      description: `近期代表：《${track.latest_post_title}》。`,
    });
  }

  paths.push({
    label: "全部公开文章",
    href: "/posts/",
    description: `按时间线浏览公开收录的${stats.total_posts}篇论文精读与系统剖析。`,
  });
  paths.push({
    label: "关于作者",
    href: "/about",
    description: "了解研究兴趣、联系渠道与学术交流方式。",
  });

  return dedupeStrings(paths.map(path => path.href))
    .map(href => paths.find(path => path.href === href))
    .filter((path): path is RecommendedPath => Boolean(path))
    .slice(0, 4);
}

function buildLatestPostContext(snapshots: PostSnapshot[]) {
  return sortSnapshotsByPublishedAt(snapshots)
    .slice(0, 6)
    .map(snapshot => ({
      title: snapshot.title,
      route_path: snapshot.route_path,
      description: truncateText(
        snapshot.description || snapshot.excerpt || snapshot.title,
        96
      ),
      tags: snapshot.tags.slice(0, 4),
    }));
}

function buildAllowedRecommendedPaths(
  baseSidecar: Pick<HomeSidecar, "recommended_paths">
): RecommendedPath[] {
  return dedupeStrings(
    [
      ...(baseSidecar.recommended_paths ?? []).map(path => path.href),
      "/posts/",
      "/about",
    ].filter(Boolean)
  )
    .map(href => {
      const existing = (baseSidecar.recommended_paths ?? []).find(
        path => path.href === href
      );

      if (existing) {
        return existing;
      }

      if (href === "/posts/") {
        return {
          label: "浏览全部文章",
          href,
          description: "按时间线查看站内全部文章。",
        };
      }

      return {
        label: "关于作者",
        href,
        description: "查看研究兴趣、背景与站点定位。",
      };
    })
    .slice(0, 6);
}

function isPublicSnapshot(snapshot: PostSnapshot): boolean {
  return isPublicPostSnapshot(snapshot);
}

function buildGeminiHomePanelPrompt(
  baseSidecar: HomeSidecar,
  snapshots: PostSnapshot[]
): string {
  const allowedPaths = buildAllowedRecommendedPaths(baseSidecar);
  const latestPosts = buildLatestPostContext(snapshots);

  return [
    "你是Gang Sun个人学术主页的研究导览助手（Research Profile）。",
    "目标是面向科研同行与系统工程读者，生成一份克制、简洁、高信息密度的研究画像与阅读路线图。",
    "严禁提及“在线客服”“sidecar JSON”“静态生成机制”“精选数”“置信度”或课程作业等非学术元信息。",
    "中文排版要求：中文与相邻英文字母或数字之间不留空格（英文短语内部保留正常空格），使用中文全角标点。",
    "请只输出一个JSON对象，不要输出Markdown。",
    "必须包含字段：summary、agent_role、site_overview、focus_topics、highlights、recommended_paths、confidence。",
    "summary用中文，控制在110字以内，用1-2句话提炼作者当前核心研究主线与文章风格。",
    "site_overview用中文，控制在120字以内，概括公开收录的研究议题分布。",
    "agent_role用中文，1句话说明该导览的学术定位。",
    "focus_topics是3到4个精炼的研究主题短语。",
    "highlights是3条高信息量亮点，每条1句，聚焦代表论文脉络或近期关注焦点。",
    "recommended_paths是3到4个对象，每个对象都必须包含label、href、description，引导同行直达代表文章或关键页面。",
    "只能使用允许的href，不要虚构文章、路径、数量或主题；所有href必须保持站内canonical route形式（全小写kebab-case）。",
    "",
    `站点统计: ${JSON.stringify(baseSidecar.content_stats)}`,
    `启发式 summary: ${baseSidecar.summary}`,
    `启发式 site_overview: ${baseSidecar.site_overview}`,
    `启发式 focus_topics: ${JSON.stringify(baseSidecar.focus_topics)}`,
    `启发式 highlights: ${JSON.stringify(baseSidecar.highlights)}`,
    `允许的推荐路径: ${JSON.stringify(allowedPaths)}`,
    `最近公开文章: ${JSON.stringify(latestPosts)}`,
  ].join("\n");
}

function sanitizeRecommendedPaths(
  rawPaths: unknown,
  fallbackPaths: RecommendedPath[],
  allowedPaths: RecommendedPath[]
): RecommendedPath[] {
  const allowedByHref = new Map(allowedPaths.map(item => [item.href, item]));
  const sanitized: RecommendedPath[] = [];

  for (const item of (rawPaths as RawJson[]) ?? []) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const href = String(item.href ?? "").trim();
    const fallback = allowedByHref.get(href);

    if (!fallback) {
      continue;
    }

    sanitized.push({
      label: String(item.label ?? fallback.label).trim() || fallback.label,
      href,
      description: truncateText(
        String(item.description ?? fallback.description).trim() ||
          fallback.description,
        88
      ),
    });
  }

  const deduped = dedupeStrings(sanitized.map(item => item.href))
    .map(href => sanitized.find(item => item.href === href))
    .filter((item): item is RecommendedPath => Boolean(item))
    .slice(0, 4);

  return deduped.length > 0 ? deduped : fallbackPaths;
}

export function applyHomePanelGuide(
  baseSidecar: HomeSidecar,
  rawGuide: RawJson,
  options: { provider?: string; model?: string; notes?: string[] } = {}
): HomeSidecar {
  const allowedPaths = buildAllowedRecommendedPaths(baseSidecar);

  return {
    ...baseSidecar,
    provider: options.provider ?? baseSidecar.provider,
    model: options.model ?? baseSidecar.model,
    summary:
      String(rawGuide?.summary ?? baseSidecar.summary).trim() ||
      baseSidecar.summary,
    agent_role:
      String(rawGuide?.agent_role ?? baseSidecar.agent_role).trim() ||
      baseSidecar.agent_role,
    site_overview:
      String(rawGuide?.site_overview ?? baseSidecar.site_overview).trim() ||
      baseSidecar.site_overview,
    focus_topics:
      dedupeStrings((rawGuide?.focus_topics ?? []).map(String)).slice(0, 4)
        .length > 0
        ? dedupeStrings((rawGuide?.focus_topics ?? []).map(String)).slice(0, 4)
        : baseSidecar.focus_topics,
    highlights:
      dedupeStrings((rawGuide?.highlights ?? []).map(String)).slice(0, 4)
        .length > 0
        ? dedupeStrings((rawGuide?.highlights ?? []).map(String)).slice(0, 4)
        : baseSidecar.highlights,
    recommended_paths: sanitizeRecommendedPaths(
      rawGuide?.recommended_paths,
      baseSidecar.recommended_paths,
      allowedPaths
    ),
    confidence: roundConfidence(
      Number(rawGuide?.confidence ?? baseSidecar.confidence ?? 0.82)
    ),
    notes: dedupeStrings([
      ...(baseSidecar.notes ?? []),
      ...(options.notes ?? []),
    ]),
  };
}

export function buildHomePanelData(
  snapshots: PostSnapshot[],
  options: { homeTracks?: HomeTrackRule[] } = {}
): HomeSidecar {
  const publishedSnapshots = sortSnapshotsByPublishedAt(
    snapshots.filter(isPublicSnapshot)
  );
  const featuredSnapshots = publishedSnapshots.filter(
    snapshot => snapshot.document?.data?.featured === true
  );
  const tracks = buildTracks(
    publishedSnapshots,
    compileTracks(options.homeTracks)
  );
  const latestPost = publishedSnapshots[0] ?? null;
  const stats = {
    total_posts: publishedSnapshots.length,
    featured_posts: featuredSnapshots.length,
    latest_post_title: latestPost?.title ?? null,
    latest_post_route_path: latestPost?.route_path ?? null,
    latest_post: latestPost
      ? {
          title: latestPost.title,
          route_path: latestPost.route_path,
          description: latestPost.description,
          excerpt: latestPost.excerpt,
        }
      : null,
    featured_post: featuredSnapshots[0]
      ? {
          title: featuredSnapshots[0].title,
          route_path: featuredSnapshots[0].route_path,
          description: featuredSnapshots[0].description,
          excerpt: featuredSnapshots[0].excerpt,
        }
      : null,
  };

  return {
    page_id: "index",
    title: "研究导览",
    route_path: "/",
    generated_at: isoNow(),
    run_mode: "build-home-panel",
    provider: "heuristic",
    model: "heuristic-v1",
    summary: buildSummary(stats, tracks),
    agent_role: buildAgentRole(),
    site_overview: buildSiteOverview(stats, tracks),
    focus_topics: tracks.slice(0, 4).map(track => track.label),
    highlights: buildHighlights(stats, tracks),
    recommended_paths: buildRecommendedPaths(stats, tracks),
    content_stats: {
      total_posts: stats.total_posts,
      featured_posts: stats.featured_posts,
      latest_post_title: stats.latest_post_title,
      primary_topics: tracks.slice(0, 4).map(track => track.label),
    },
    confidence: roundConfidence(
      0.68 +
        Math.min(0.12, publishedSnapshots.length * 0.01) +
        Math.min(0.1, tracks.length * 0.03)
    ),
    notes: [
      "Home research profile generated from public blog posts at build time.",
    ],
  };
}

function computePostsHash(snapshots: PostSnapshot[]): string {
  const sorted = [...snapshots].sort((a, b) =>
    a.post_id.localeCompare(b.post_id)
  );
  const payload = [
    `prompt:${HOME_PANEL_PROMPT_VERSION}`,
    ...sorted.map(s => `${s.post_id}:${s.source_hash}`),
  ].join("\n");

  return hashContent(payload);
}

export async function buildHomePanel(
  options: BuildHomePanelOptions = {}
): Promise<HomePanelResult> {
  const postPaths = options.postPaths ?? (await listMarkdownFiles(BLOG_ROOT));
  const snapshots: PostSnapshot[] = [];

  for (const filePath of postPaths) {
    snapshots.push(await loadPostSnapshot(filePath));
  }

  const publicSnapshots = snapshots.filter(isPublicSnapshot);
  const postsHash = computePostsHash(publicSnapshots);
  const sidecarPath = getHomeSidecarPath();

  if (options.force !== true) {
    const existingSidecar = await readJsonIfExists<HomeSidecar>(sidecarPath);

    if (existingSidecar && existingSidecar.posts_hash === postsHash) {
      return {
        page_id: existingSidecar.page_id,
        title: existingSidecar.title,
        route_path: existingSidecar.route_path,
        sidecar_path: repoRelative(sidecarPath, REPO_ROOT),
        focus_topics: existingSidecar.focus_topics,
        content_stats: existingSidecar.content_stats,
        notes: ["skipped: posts_hash unchanged"],
        skipped: true,
      };
    }

    // Read-only mode (CI): never regenerate, just report.
    if (options.regenerate === false) {
      const status = existingSidecar ? "stale" : "missing";

      return {
        page_id: existingSidecar?.page_id ?? "index",
        title: existingSidecar?.title ?? "首页 Agent 导览",
        route_path: existingSidecar?.route_path ?? "/",
        sidecar_path: repoRelative(sidecarPath, REPO_ROOT),
        focus_topics: existingSidecar?.focus_topics ?? [],
        content_stats: existingSidecar?.content_stats ?? null,
        notes: [
          `${status}: ${existingSidecar ? "posts_hash changed" : "no home sidecar committed"}; run \`./agent build-home-panel\` locally and commit it.`,
        ],
        skipped: true,
        stale: true,
        stale_status: status,
      };
    }
  }

  const preferredProvider = options.provider ?? DEFAULT_PROVIDER;
  const globalRules = await (
    options.memoryStore ?? new MemoryStore()
  ).loadGlobalRules();
  const baseSidecar = buildHomePanelData(publicSnapshots, {
    homeTracks: globalRules.home_tracks,
  });
  let sidecar = baseSidecar;

  if (!["auto", "gemini", "heuristic"].includes(preferredProvider)) {
    throw new Error(`Unsupported home panel provider: ${preferredProvider}`);
  }

  if (preferredProvider !== "heuristic") {
    const gemini = resolveGeminiConfig(options);

    if (gemini.available) {
      try {
        const guide = await requestGeminiJson({
          apiKey: gemini.apiKey,
          model: gemini.model,
          prompt: buildGeminiHomePanelPrompt(baseSidecar, publicSnapshots),
        });

        sidecar = applyHomePanelGuide(baseSidecar, guide, {
          provider: "gemini",
          model: gemini.model,
          notes: [
            "Homepage guide was refined by Gemini from committed site data.",
          ],
        });
      } catch (error) {
        sidecar = applyHomePanelGuide(baseSidecar, null, {
          notes: [
            `Gemini homepage guide failed: ${error instanceof Error ? error.message : String(error)}; falling back to heuristic guide.`,
          ],
        });
      }
    } else {
      sidecar = applyHomePanelGuide(baseSidecar, null, {
        notes: [
          `Gemini unavailable (${gemini.unavailable_reason}); falling back to heuristic guide.`,
        ],
      });
    }
  }

  sidecar.posts_hash = postsHash;

  await writeJson(sidecarPath, sidecar);

  return {
    page_id: sidecar.page_id,
    title: sidecar.title,
    route_path: sidecar.route_path,
    sidecar_path: repoRelative(sidecarPath, REPO_ROOT),
    focus_topics: sidecar.focus_topics,
    content_stats: sidecar.content_stats,
    notes: sidecar.notes,
  };
}
