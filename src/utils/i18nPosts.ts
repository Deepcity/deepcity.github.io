import { getCollection, type CollectionEntry } from "astro:content";
import { SHOW_LOCAL_POSTS } from "astro:env/server";
import { SITE } from "@/config";
import { BLOG_EN_PATH, BLOG_PATH } from "@/content.config";
import type { Locale } from "@/i18n/config";
import {
  getCanonicalTagKey,
  getLocalizedTagName,
  getLocalizedTagSlug,
} from "@/i18n/tags";
import { slugifyStr } from "./slugify";

export type BlogEntry = CollectionEntry<"blog"> | CollectionEntry<"blogEn">;

export interface LocalizedPost {
  slug: string;
  entry: BlogEntry;
  contentLang: Locale;
  isFallback: boolean;
  hasTranslation: boolean;
  sidecarFilePath: string | undefined;
}

export function getEntrySlug(entry: BlogEntry): string {
  const normalizedFilePath = entry.filePath?.replace(/\\/g, "/");
  let relativePath: string | undefined;

  if (normalizedFilePath) {
    const basePrefix = entry.collection === "blogEn" ? BLOG_EN_PATH : BLOG_PATH;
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

  const [zhEntries, enEntries] = await Promise.all([
    getCollection("blog"),
    getCollection("blogEn"),
  ]);

  const zhBySlug = new Map<string, CollectionEntry<"blog">>();
  for (const entry of zhEntries) {
    if (!isPostVisible(entry, includeDraftsInDev)) continue;
    zhBySlug.set(getEntrySlug(entry), entry);
  }

  const enBySlug = new Map<string, CollectionEntry<"blogEn">>();
  for (const entry of enEntries) {
    if (!isPostVisible(entry, includeDraftsInDev)) continue;
    enBySlug.set(getEntrySlug(entry), entry);
  }

  const allSlugs = new Set<string>([...zhBySlug.keys(), ...enBySlug.keys()]);
  const localizedPosts: LocalizedPost[] = [];

  for (const slug of allSlugs) {
    const zhEntry = zhBySlug.get(slug);
    const enEntry = enBySlug.get(slug);
    const hasTranslation = Boolean(zhEntry && enEntry);

    let entry: BlogEntry;
    let contentLang: Locale;
    let isFallback: boolean;

    if (locale === "zh") {
      if (zhEntry) {
        entry = zhEntry;
        contentLang = zhEntry.data.lang ?? "zh";
        isFallback = false;
      } else {
        entry = enEntry!;
        contentLang = enEntry!.data.lang ?? "en";
        isFallback = true;
      }
    } else {
      if (enEntry) {
        entry = enEntry;
        contentLang = enEntry.data.lang ?? "en";
        isFallback = false;
      } else {
        entry = zhEntry!;
        contentLang = zhEntry!.data.lang ?? "zh";
        isFallback = true;
      }
    }

    localizedPosts.push({
      slug,
      entry,
      contentLang,
      isFallback,
      hasTranslation,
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
    tagA.tag.localeCompare(tagB.tag, locale === "zh" ? "zh-CN" : "en")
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
