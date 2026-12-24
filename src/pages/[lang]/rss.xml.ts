import type { APIRoute } from "astro";
import rss from "@astrojs/rss";
import { LOCALE_META, SUPPORTED_LOCALES, type Locale } from "@/i18n/config";
import { getLocalizedPostPath } from "@/i18n/utils";
import { getLocalizedPosts } from "@/utils/i18nPosts";
import { SITE } from "@/config";

export function getStaticPaths() {
  return SUPPORTED_LOCALES.map(lang => ({ params: { lang } }));
}

export const GET: APIRoute = async ({ params }) => {
  const lang = params.lang as Locale;
  const meta = LOCALE_META[lang];
  const sortedPosts = await getLocalizedPosts(lang);

  return rss({
    title: meta.rssTitle,
    description: meta.rssDesc,
    site: SITE.website,
    items: sortedPosts.map(post => ({
      link: getLocalizedPostPath(lang, post.slug),
      title: post.entry.data.title,
      description: post.entry.data.description,
      pubDate: new Date(
        post.entry.data.modDatetime ?? post.entry.data.pubDatetime
      ),
    })),
  });
};
