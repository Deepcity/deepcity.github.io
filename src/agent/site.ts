// Astro-facing API: loads committed sidecars at build time. No LLM calls.
import path from "node:path";
import { BLOG_ROOT, REPO_ROOT } from "./shared/constants.js";
import { readJsonIfExists } from "./shared/fs.js";
import {
  getHomeSidecarPath,
  getSidecarPathForPost,
  resolveRepoPath,
  slugifyStr,
} from "./shared/pathing.js";
import type {
  HomeSidecar,
  PostSidecar,
  RelatedPost,
  SidecarLocale,
} from "./types.js";

export type {
  HomeSidecar,
  LocalizedHomeGuide,
  LocalizedPostCompanion,
  PostSidecar,
  SidecarLocale,
} from "./types.js";

const BLOG_EN_ROOT = path.join(REPO_ROOT, "src", "data", "blog-en");

const EN_RELATION_LABELS: Record<string, string> = {
  前置阅读: "Prerequisite",
  后续阅读: "Follow-up",
  相邻主题: "Related Topic",
  相关阅读: "Related",
};

function canonicalizePostHref<T>(value: T): T {
  if (typeof value !== "string" || !value.startsWith("/posts")) {
    return value;
  }

  if (value === "/posts" || value === "/posts/") {
    return value;
  }

  const hasTrailingSlash = value.endsWith("/");
  const segments = value
    .split("/")
    .filter(Boolean)
    .map(segment => slugifyStr(segment));

  return `/${segments.join("/")}${hasTrailingSlash ? "/" : ""}` as T;
}

function stripExistingLocalePrefix(value: string): string {
  const stripped = value.replace(/^\/(?:zh|en)(?=\/|$)/u, "");
  return stripped === "" ? "/" : stripped;
}

const STATIC_FILE_EXTENSION_RE =
  /\.(?:html|xml|txt|json|png|jpe?g|webp|gif|svg|ico|css|js|mjs|cjs|pdf|woff2?|ttf|otf|webmanifest)$/i;

function ensureTrailingSlash(pathname: string): string {
  const match = pathname.match(/^([^?#]*)(.*)$/u);
  const basePath = match?.[1] ?? pathname;
  const suffix = match?.[2] ?? "";
  if (
    !basePath ||
    basePath.endsWith("/") ||
    STATIC_FILE_EXTENSION_RE.test(basePath)
  ) {
    return `${basePath}${suffix}`;
  }
  return `${basePath}/${suffix}`;
}

function localizeInternalHref<T>(value: T, locale?: SidecarLocale): T {
  if (typeof value !== "string") {
    return value;
  }

  if (!locale) {
    return canonicalizePostHref(value);
  }

  if (!value.startsWith("/") || value.startsWith("//")) {
    return value;
  }

  const basePath = canonicalizePostHref(stripExistingLocalePrefix(value));

  if (basePath === "/") {
    return `/${locale}/` as T;
  }

  return ensureTrailingSlash(`/${locale}${basePath}`) as T;
}

function translateRelationLabel(
  relation: string | undefined,
  locale?: SidecarLocale
): string | undefined {
  if (locale !== "en" || typeof relation !== "string") {
    return relation;
  }

  return EN_RELATION_LABELS[relation] ?? relation;
}

export function localizePostSidecar(
  sidecar: PostSidecar | null,
  locale?: SidecarLocale
): PostSidecar | null {
  if (!sidecar || typeof sidecar !== "object") {
    return sidecar;
  }

  const normalized: PostSidecar = { ...sidecar };

  if (locale === "en" && sidecar.i18n?.en) {
    const en = sidecar.i18n.en;

    if (en.key_takeaway?.trim()) {
      normalized.key_takeaway = en.key_takeaway;
    }

    if (en.research_context?.trim()) {
      normalized.research_context = en.research_context;
    }

    if (
      Array.isArray(en.discussion_prompts) &&
      en.discussion_prompts.length > 0
    ) {
      normalized.discussion_prompts = [...en.discussion_prompts];
    }

    if (en.public_commentary?.trim()) {
      normalized.public_commentary = en.public_commentary;
    }
  }

  if (typeof normalized.route_path === "string") {
    normalized.route_path = localizeInternalHref(normalized.route_path, locale);
  }

  if (Array.isArray(normalized.related_posts)) {
    normalized.related_posts = normalized.related_posts.map(
      (item: RelatedPost) => {
        if (!item || typeof item !== "object") {
          return item;
        }

        const relation = translateRelationLabel(item.relation, locale);
        return {
          ...item,
          route_path: localizeInternalHref(item.route_path, locale),
          ...(relation !== undefined ? { relation } : {}),
        };
      }
    );
  }

  return normalized;
}

export function localizeHomeSidecar(
  sidecar: HomeSidecar | null,
  locale?: SidecarLocale
): HomeSidecar | null {
  if (!sidecar || typeof sidecar !== "object") {
    return sidecar;
  }

  const normalized: HomeSidecar = { ...sidecar };

  if (locale === "en" && sidecar.i18n?.en) {
    const en = sidecar.i18n.en;

    if (en.title?.trim()) {
      normalized.title = en.title;
    }

    if (en.summary?.trim()) {
      normalized.summary = en.summary;
    }

    if (en.agent_role?.trim()) {
      normalized.agent_role = en.agent_role;
    }

    if (en.site_overview?.trim()) {
      normalized.site_overview = en.site_overview;
    }

    if (Array.isArray(en.focus_topics) && en.focus_topics.length > 0) {
      normalized.focus_topics = [...en.focus_topics];
    }

    if (Array.isArray(en.highlights) && en.highlights.length > 0) {
      normalized.highlights = [...en.highlights];
    }

    if (
      Array.isArray(en.recommended_paths) &&
      en.recommended_paths.length > 0
    ) {
      normalized.recommended_paths = en.recommended_paths.map(item => ({
        ...item,
      }));
    }
  }

  if (typeof normalized.route_path === "string") {
    normalized.route_path = localizeInternalHref(normalized.route_path, locale);
  }

  if (Array.isArray(normalized.recommended_paths)) {
    normalized.recommended_paths = normalized.recommended_paths.map(item => {
      if (!item || typeof item !== "object") {
        return item;
      }

      return {
        ...item,
        href: localizeInternalHref(item.href, locale),
      };
    });
  }

  return normalized;
}

function mapBlogEnToCanonicalBlogPath(absolutePath: string): string | null {
  const relativePath = path.relative(BLOG_EN_ROOT, absolutePath);

  if (
    !relativePath ||
    relativePath.startsWith("..") ||
    path.isAbsolute(relativePath)
  ) {
    return null;
  }

  return path.join(BLOG_ROOT, relativePath);
}

export async function loadPostAgentSidecar(
  filePath: string | null | undefined,
  locale?: SidecarLocale
): Promise<PostSidecar | null> {
  if (!filePath) {
    return null;
  }

  const absolutePath = resolveRepoPath(filePath);
  let rawSidecar = await readJsonIfExists<PostSidecar>(
    getSidecarPathForPost(absolutePath)
  );

  if (!rawSidecar) {
    const canonicalPath = mapBlogEnToCanonicalBlogPath(absolutePath);

    if (canonicalPath) {
      rawSidecar = await readJsonIfExists<PostSidecar>(
        getSidecarPathForPost(canonicalPath)
      );
    }
  }

  return localizePostSidecar(rawSidecar, locale);
}

export const loadAgentSidecar = loadPostAgentSidecar;

export async function loadHomeAgentSidecar(
  locale?: SidecarLocale
): Promise<HomeSidecar | null> {
  return localizeHomeSidecar(
    await readJsonIfExists<HomeSidecar>(getHomeSidecarPath()),
    locale
  );
}
