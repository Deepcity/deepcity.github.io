import type { APIRoute } from "astro";
import { SUPPORTED_LOCALES } from "@/i18n/config";
import { getLocalizedPosts, type BlogEntry } from "@/utils/i18nPosts";
import { generateOgImageForPost } from "@/utils/generateOgImages";
import { SITE } from "@/config";

export async function getStaticPaths() {
  if (!SITE.dynamicOgImage) {
    return [];
  }

  const paths = await Promise.all(
    SUPPORTED_LOCALES.map(async lang => {
      const posts = await getLocalizedPosts(lang);
      return posts
        .filter(post => !post.entry.data.ogImage)
        .map(post => ({
          params: { lang, slug: post.slug },
          props: { entry: post.entry },
        }));
    })
  );

  return paths.flat();
}

export const GET: APIRoute = async ({ props }) => {
  if (!SITE.dynamicOgImage) {
    return new Response(null, {
      status: 404,
      statusText: "Not found",
    });
  }

  const { entry } = props as { entry: BlogEntry };
  const buffer = await generateOgImageForPost(entry);
  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": "image/png" },
  });
};
