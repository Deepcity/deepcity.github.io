import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezonePlugin from "dayjs/plugin/timezone";
import { DEFAULT_LOCALE, isLocale, LOCALE_META, type Locale } from "./config";
import { mapTagSlugBetweenLocales } from "./tags";

dayjs.extend(utc);
dayjs.extend(timezonePlugin);

export function getLocaleFromPathname(pathname: string): Locale {
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const match = normalized.match(/^\/([^/]+)(?:\/|$)/);
  if (match && isLocale(match[1])) {
    return match[1];
  }
  return DEFAULT_LOCALE;
}

export function stripLocalePrefix(pathname: string): string {
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const match = normalized.match(/^\/([^/]+)(\/.*)?$/);
  if (match && isLocale(match[1])) {
    const rest = match[2] ?? "";
    return rest === "" ? "/" : rest;
  }
  return normalized;
}

const STATIC_FILE_EXTENSION_RE =
  /\.(?:html|xml|txt|json|png|jpe?g|webp|gif|svg|ico|css|js|mjs|cjs|pdf|woff2?|ttf|otf|webmanifest)$/i;

function ensureTrailingSlash(pathname: string): string {
  if (!pathname || pathname === "/") {
    return "/";
  }
  const match = pathname.match(/^([^?#]*)(.*)$/);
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

export function getLocalePath(locale: Locale, path = "/"): string {
  const trimmed = path.trim();
  if (!trimmed || trimmed === "/") {
    return `/${locale}/`;
  }
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const stripped = stripLocalePrefix(withLeadingSlash);
  if (stripped === "/") {
    return `/${locale}/`;
  }
  return ensureTrailingSlash(`/${locale}${stripped}`);
}

export function getLocalizedPostPath(locale: Locale, slug: string): string {
  const cleanSlug = slug.replace(/^\/+|\/+$/g, "");
  return `/${locale}/posts/${cleanSlug}/`;
}

export function getAlternateLocalePath(
  pathname: string,
  targetLocale: Locale
): string {
  const fromLocale = getLocaleFromPathname(pathname);
  const stripped = stripLocalePrefix(pathname);

  const tagMatch = stripped.match(/^\/tags\/([^/]+)(\/.*)?$/);
  if (tagMatch) {
    const rawSlug = tagMatch[1];
    const rest = tagMatch[2] ?? "";
    const mappedSlug = mapTagSlugBetweenLocales(
      rawSlug,
      fromLocale,
      targetLocale
    );
    return getLocalePath(targetLocale, `/tags/${mappedSlug}${rest}`);
  }

  return getLocalePath(targetLocale, stripped);
}

export function formatLocalizedDate(
  date: Date | string,
  locale: Locale,
  timezone?: string
): string {
  const d = dayjs(date).tz(timezone || LOCALE_META[locale].timezone);
  switch (locale) {
    case "zh":
    case "ja":
      return d.format("YYYY年M月D日");
    case "ko":
      return d.format("YYYY년 M월 D일");
    case "en":
    default:
      return d.format("D MMM, YYYY");
  }
}
