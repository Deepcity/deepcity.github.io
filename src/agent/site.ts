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
  LocalizedHomeGuide,
  LocalizedPostCompanion,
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

const TRANSLATED_BLOG_ROOTS = [
  path.join(REPO_ROOT, "src", "data", "blog-en"),
  path.join(REPO_ROOT, "src", "data", "blog-ja"),
  path.join(REPO_ROOT, "src", "data", "blog-ko"),
];

const LOCALIZED_RELATION_LABELS: Record<
  Exclude<SidecarLocale, "zh">,
  Record<string, string>
> = {
  en: {
    前置阅读: "Prerequisite",
    后续阅读: "Follow-up",
    相邻主题: "Related Topic",
    相关阅读: "Related",
  },
  ja: {
    前置阅读: "前提知識",
    后续阅读: "発展記事",
    相邻主题: "関連トピック",
    相关阅读: "関連記事",
  },
  ko: {
    前置阅读: "선행 읽기",
    后续阅读: "후속 읽기",
    相邻主题: "인접 주제",
    相关阅读: "관련 글",
  },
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
  const stripped = value.replace(/^\/(?:zh|en|ja|ko)(?=\/|$)/u, "");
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
  if (!locale || locale === "zh" || typeof relation !== "string") {
    return relation;
  }

  return LOCALIZED_RELATION_LABELS[locale]?.[relation] ?? relation;
}

function pickLocalizedCompanion(
  i18n: PostSidecar["i18n"],
  locale?: SidecarLocale
): LocalizedPostCompanion | undefined {
  if (!i18n || !locale || locale === "zh") {
    return undefined;
  }
  return i18n[locale] ?? i18n.en;
}

function pickLocalizedHomeGuide(
  i18n: HomeSidecar["i18n"],
  locale?: SidecarLocale
): LocalizedHomeGuide | undefined {
  if (!i18n || !locale || locale === "zh") {
    return undefined;
  }
  return i18n[locale] ?? i18n.en;
}

export function localizePostSidecar(
  sidecar: PostSidecar | null,
  locale?: SidecarLocale
): PostSidecar | null {
  if (!sidecar || typeof sidecar !== "object") {
    return sidecar;
  }

  const normalized: PostSidecar = { ...sidecar };
  const localized = pickLocalizedCompanion(sidecar.i18n, locale);

  if (localized) {
    if (localized.key_takeaway?.trim()) {
      normalized.key_takeaway = localized.key_takeaway;
    }

    if (localized.research_context?.trim()) {
      normalized.research_context = localized.research_context;
    }

    if (
      Array.isArray(localized.discussion_prompts) &&
      localized.discussion_prompts.length > 0
    ) {
      normalized.discussion_prompts = [...localized.discussion_prompts];
    }

    if (localized.public_commentary?.trim()) {
      normalized.public_commentary = localized.public_commentary;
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
  const localized = pickLocalizedHomeGuide(sidecar.i18n, locale);

  if (localized) {
    if (localized.title?.trim()) {
      normalized.title = localized.title;
    }

    if (localized.summary?.trim()) {
      normalized.summary = localized.summary;
    }

    if (localized.agent_role?.trim()) {
      normalized.agent_role = localized.agent_role;
    }

    if (localized.site_overview?.trim()) {
      normalized.site_overview = localized.site_overview;
    }

    if (
      Array.isArray(localized.focus_topics) &&
      localized.focus_topics.length > 0
    ) {
      normalized.focus_topics = [...localized.focus_topics];
    }

    if (
      Array.isArray(localized.highlights) &&
      localized.highlights.length > 0
    ) {
      normalized.highlights = [...localized.highlights];
    }

    if (
      Array.isArray(localized.recommended_paths) &&
      localized.recommended_paths.length > 0
    ) {
      normalized.recommended_paths = localized.recommended_paths.map(item => ({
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

function mapTranslatedBlogToCanonicalBlogPath(
  absolutePath: string
): string | null {
  for (const root of TRANSLATED_BLOG_ROOTS) {
    const relativePath = path.relative(root, absolutePath);
    if (
      relativePath &&
      !relativePath.startsWith("..") &&
      !path.isAbsolute(relativePath)
    ) {
      return path.join(BLOG_ROOT, relativePath);
    }
  }

  return null;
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
    const canonicalPath = mapTranslatedBlogToCanonicalBlogPath(absolutePath);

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
