import { Resvg } from "@resvg/resvg-js";
import type { Locale } from "@/i18n/config";
import type { BlogEntry } from "./i18nPosts";
import postOgImage from "./og-templates/post";
import siteOgImage from "./og-templates/site";

function svgBufferToPngBuffer(svg: string) {
  const resvg = new Resvg(svg);
  const pngData = resvg.render();
  return pngData.asPng();
}

export async function generateOgImageForPost(post: BlogEntry) {
  const svg = await postOgImage(post);
  return svgBufferToPngBuffer(svg);
}

export async function generateOgImageForSite(locale?: Locale) {
  const svg = await siteOgImage(locale);
  return svgBufferToPngBuffer(svg);
}
