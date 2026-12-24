import rss from "@astrojs/rss";
import { LOCALE_META } from "@/i18n/config";
import { getLocalizedPostPath } from "@/i18n/utils";
import { getLocalizedPosts } from "@/utils/i18nPosts";
import { SITE } from "@/config";

export async function GET() {
  const sortedPosts = await getLocalizedPosts("zh");
  const meta = LOCALE_META.zh;

  return rss({
    title: meta.rssTitle,
    description: meta.rssDesc,
    site: SITE.website,
    items: sortedPosts.map(post => ({
      link: getLocalizedPostPath("zh", post.slug),
      title: post.entry.data.title,
      description: post.entry.data.description,
      pubDate: new Date(
        post.entry.data.modDatetime ?? post.entry.data.pubDatetime
      ),
    })),
  });
}
