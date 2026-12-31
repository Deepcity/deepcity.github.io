import { getCollection, type CollectionEntry } from "astro:content";
import { SHOW_LOCAL_POSTS } from "astro:env/server";
import { SITE } from "@/config";
import {
  BLOG_EN_PATH,
  BLOG_JA_PATH,
  BLOG_KO_PATH,
  BLOG_PATH,
} from "@/content.config";
import { LOCALE_META, SUPPORTED_LOCALES, type Locale } from "@/i18n/config";
import {
  getCanonicalTagKey,
  getLocalizedTagName,
  getLocalizedTagSlug,
} from "@/i18n/tags";
import { slugifyStr } from "./slugify";

export type BlogEntry =
  | CollectionEntry<"blog">
  | CollectionEntry<"blogEn">
  | CollectionEntry<"blogJa">
  | CollectionEntry<"blogKo">;

export interface LocalizedPost {
  slug: string;
  entry: BlogEntry;
  contentLang: Locale;
  isFallback: boolean;
  hasTranslation: boolean;
  availableLocales: Locale[];
  sidecarFilePath: string | undefined;
}

const COLLECTION_BASE_PATH: Record<BlogEntry["collection"], string> = {
  blog: BLOG_PATH,
  blogEn: BLOG_EN_PATH,
  blogJa: BLOG_JA_PATH,
  blogKo: BLOG_KO_PATH,
};

export function getEntrySlug(entry: BlogEntry): string {
  const normalizedFilePath = entry.filePath?.replace(/\\/g, "/");
  let relativePath: string | undefined;

  if (normalizedFilePath) {
    const basePrefix = COLLECTION_BASE_PATH[entry.collection];
    const marker = `${basePrefix}/`;
    const markerIndex = normalizedFilePath.indexOf(marker);
    if (markerIndex !== -1) {
      relativePath = normalizedFilePath.slice(markerIndex + marker.length);
    } else if (normalizedFilePath.startsWith(basePrefix)) {
      relativePath = normalizedFilePath.slice(basePrefix.length);
    } else {
      relativePath = normalizedFilePath;
    }
  }

  const pathSegments = relativePath
    ?.split("/")
    .filter(segment => segment !== "")
    .filter(segment => !segment.startsWith("_"))
    .slice(0, -1)
    .map(segment => slugifyStr(segment));

  const blogId = entry.id.split("/");
  const slugSource =
    blogId.length > 0 ? String(blogId.slice(-1)[0] ?? "") : String(entry.id);
  const slug = slugifyStr(slugSource);

  if (!pathSegments || pathSegments.length < 1) {
    return slug;
  }

  return [...pathSegments, slug].join("/");
}

function isPostVisible(entry: BlogEntry, includeDraftsInDev: boolean): boolean {
  const { data } = entry;
  const isVisibleOnCurrentTarget = !data.localOnly || SHOW_LOCAL_POSTS;

  if (includeDraftsInDev && import.meta.env.DEV) {
    return isVisibleOnCurrentTarget;
  }

  const isPublishTimePassed =
    Date.now() >
    new Date(data.pubDatetime).getTime() - SITE.scheduledPostMargin;

  return (
    !data.draft &&
    isVisibleOnCurrentTarget &&
    (import.meta.env.DEV || isPublishTimePassed)
  );
}

function sortLocalizedPosts(posts: LocalizedPost[]): LocalizedPost[] {
  return [...posts].sort(
    (a, b) =>
      Math.floor(
        new Date(
          b.entry.data.modDatetime ?? b.entry.data.pubDatetime
        ).getTime() / 1000
      ) -
      Math.floor(
        new Date(
          a.entry.data.modDatetime ?? a.entry.data.pubDatetime
        ).getTime() / 1000
      )
  );
}

export async function getLocalizedPosts(
  locale: Locale,
  options?: { includeDraftsInDev?: boolean }
): Promise<LocalizedPost[]> {
  const includeDraftsInDev = options?.includeDraftsInDev ?? false;

  const [zhEntries, enEntries, jaEntries, koEntries] = await Promise.all([
    getCollection("blog"),
    getCollection("blogEn"),
    getCollection("blogJa"),
    getCollection("blogKo"),
  ]);

  const byLocale: Record<Locale, Map<string, BlogEntry>> = {
    zh: new Map(),
    en: new Map(),
    ja: new Map(),
    ko: new Map(),
  };

  for (const entry of zhEntries) {
    if (!isPostVisible(entry, includeDraftsInDev)) continue;
    byLocale.zh.set(getEntrySlug(entry), entry);
  }
  for (const entry of enEntries) {
    if (!isPostVisible(entry, includeDraftsInDev)) continue;
    byLocale.en.set(getEntrySlug(entry), entry);
  }
  for (const entry of jaEntries) {
    if (!isPostVisible(entry, includeDraftsInDev)) continue;
    byLocale.ja.set(getEntrySlug(entry), entry);
  }
  for (const entry of koEntries) {
    if (!isPostVisible(entry, includeDraftsInDev)) continue;
    byLocale.ko.set(getEntrySlug(entry), entry);
  }

  const allSlugs = new Set<string>([
    ...byLocale.zh.keys(),
    ...byLocale.en.keys(),
    ...byLocale.ja.keys(),
    ...byLocale.ko.keys(),
  ]);
  const localizedPosts: LocalizedPost[] = [];

  // Fallback priority: requested locale -> en (for non-zh international readers if available) -> zh -> any available
  const fallbackOrder: Locale[] =
    locale === "zh"
      ? ["zh", "en", "ja", "ko"]
      : [
          locale,
          ...(["en", "zh", "ja", "ko"] as const).filter(c => c !== locale),
        ];

  for (const slug of allSlugs) {
    const availableLocales = SUPPORTED_LOCALES.filter(code =>
      byLocale[code].has(slug)
    );
    const nativeEntry = byLocale[locale].get(slug);
    let chosenLocale: Locale = locale;
    let entry: BlogEntry | undefined = nativeEntry;

    if (!entry) {
      for (const candidate of fallbackOrder) {
        const found = byLocale[candidate].get(slug);
        if (found) {
          chosenLocale = candidate;
          entry = found;
          break;
        }
      }
    }

    if (!entry) continue;

    const isFallback = !nativeEntry;
    const contentLang: Locale = entry.data.lang ?? chosenLocale;
    const hasTranslation = availableLocales.length > 1;
    const zhEntry = byLocale.zh.get(slug);

    localizedPosts.push({
      slug,
      entry,
      contentLang,
      isFallback,
      hasTranslation,
      availableLocales,
      sidecarFilePath: zhEntry?.filePath ?? entry.filePath,
    });
  }

  return sortLocalizedPosts(localizedPosts);
}

export function getUniqueLocalizedTags(
  posts: LocalizedPost[],
  locale: Locale
): Array<{ tag: string; tagName: string; canonicalKey: string }> {
  const seen = new Map<
    string,
    { tag: string; tagName: string; canonicalKey: string }
  >();

  for (const post of posts) {
    for (const rawTag of post.entry.data.tags) {
      const canonicalKey = getCanonicalTagKey(rawTag);
      const tag = getLocalizedTagSlug(rawTag, locale);
      if (!seen.has(tag)) {
        seen.set(tag, {
          tag,
          tagName: getLocalizedTagName(rawTag, locale),
          canonicalKey,
        });
      }
    }
  }

  return [...seen.values()].sort((tagA, tagB) =>
    tagA.tag.localeCompare(tagB.tag, LOCALE_META[locale].htmlLang)
  );
}

export function getLocalizedPostsByTag(
  posts: LocalizedPost[],
  tagSlug: string,
  locale: Locale
): LocalizedPost[] {
  const targetCanonical = getCanonicalTagKey(tagSlug);
  const targetLocalizedSlug = getLocalizedTagSlug(tagSlug, locale);

  const matched = posts.filter(post =>
    post.entry.data.tags.some(
      rawTag =>
        getLocalizedTagSlug(rawTag, locale) === targetLocalizedSlug ||
        getCanonicalTagKey(rawTag) === targetCanonical
    )
  );

  return sortLocalizedPosts(matched);
}
