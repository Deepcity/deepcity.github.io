export const SUPPORTED_LOCALES = ["zh", "en"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "zh";

export const PREFERRED_LANG_STORAGE_KEY = "preferred-lang";

export interface LocaleMeta {
  code: Locale;
  htmlLang: string;
  label: string;
  shortLabel: string;
  siteTitle: string;
  siteDesc: string;
  ogLocale: string;
  rssTitle: string;
  rssDesc: string;
  timezone: string;
}

const ZH_SITE_DESC =
  "Gang Sun的个人学术主页与技术博客——聚焦大语言模型系统、GPU性能仿真、分布式架构与AI基础设施研究。";
const EN_SITE_DESC =
  "Gang Sun's personal academic homepage and technical blog — focusing on LLM systems, GPU performance simulation, distributed architectures, and AI infrastructure.";

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  zh: {
    code: "zh",
    htmlLang: "zh-CN",
    label: "中文",
    shortLabel: "中文",
    siteTitle: "Gang Sun's Blog",
    siteDesc: ZH_SITE_DESC,
    ogLocale: "zh_CN",
    rssTitle: "Gang Sun's Blog",
    rssDesc: ZH_SITE_DESC,
    timezone: "Asia/Shanghai",
  },
  en: {
    code: "en",
    htmlLang: "en",
    label: "English",
    shortLabel: "EN",
    siteTitle: "Gang Sun's Blog",
    siteDesc: EN_SITE_DESC,
    ogLocale: "en_US",
    rssTitle: "Gang Sun's Blog (English)",
    rssDesc: EN_SITE_DESC,
    timezone: "Asia/Shanghai",
  },
};

export function isLocale(value: string | undefined): value is Locale {
  return (
    typeof value === "string" &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

export function resolveLocale(value: string | undefined): Locale {
  if (!value) {
    return DEFAULT_LOCALE;
  }
  const normalized = value.trim().toLowerCase();
  if (isLocale(normalized)) {
    return normalized;
  }
  if (normalized.startsWith("zh")) {
    return "zh";
  }
  if (normalized.startsWith("en")) {
    return "en";
  }
  return DEFAULT_LOCALE;
}

export function getOtherLocale(locale: Locale): Locale {
  return locale === "zh" ? "en" : "zh";
}
