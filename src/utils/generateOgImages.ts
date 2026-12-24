import { Resvg } from "@resvg/resvg-js";
import { type CollectionEntry } from "astro:content";
import type { Locale } from "@/i18n/config";
import postOgImage from "./og-templates/post";
import siteOgImage from "./og-templates/site";

type BlogEntry = CollectionEntry<"blog"> | CollectionEntry<"blogEn">;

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
