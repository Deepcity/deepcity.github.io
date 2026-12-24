import type { APIRoute } from "astro";
import { SUPPORTED_LOCALES, type Locale } from "@/i18n/config";
import { generateOgImageForSite } from "@/utils/generateOgImages";

export function getStaticPaths() {
  return SUPPORTED_LOCALES.map(lang => ({ params: { lang } }));
}

export const GET: APIRoute = async ({ params }) => {
  const lang = params.lang as Locale;
  const buffer = await generateOgImageForSite(lang);
  return new Response(new Uint8Array(buffer), {
    headers: { "Content-Type": "image/png" },
  });
};
