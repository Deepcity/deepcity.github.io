export const SUPPORTED_LOCALES = ["zh", "en", "ja", "ko"] as const;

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
const JA_SITE_DESC =
  "Gang Sun（孫港）の個人学術ホームページ兼技術ブログ — 大規模言語モデル（LLM）システム、GPU性能シミュレーション、分散アーキテクチャ、AIインフラストラクチャ研究に焦点を当てています。";
const KO_SITE_DESC =
  "Gang Sun(孙港)의 개인 학술 홈페이지 및 기술 블로그 — 대규모 언어 모델(LLM) 시스템, GPU 성능 시뮬레이션, 분산 아키텍처 및 AI 인프라 연구를 다룹니다.";

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  zh: {
    code: "zh",
    htmlLang: "zh-CN",
    label: "简体中文",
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
  ja: {
    code: "ja",
    htmlLang: "ja",
    label: "日本語",
    shortLabel: "日本語",
    siteTitle: "Gang Sun's Blog",
    siteDesc: JA_SITE_DESC,
    ogLocale: "ja_JP",
    rssTitle: "Gang Sun's Blog (日本語)",
    rssDesc: JA_SITE_DESC,
    timezone: "Asia/Shanghai",
  },
  ko: {
    code: "ko",
    htmlLang: "ko",
    label: "한국어",
    shortLabel: "한국어",
    siteTitle: "Gang Sun's Blog",
    siteDesc: KO_SITE_DESC,
    ogLocale: "ko_KR",
    rssTitle: "Gang Sun's Blog (한국어)",
    rssDesc: KO_SITE_DESC,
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
  if (normalized.startsWith("ja")) {
    return "ja";
  }
  if (normalized.startsWith("ko")) {
    return "ko";
  }
  if (normalized.startsWith("en")) {
    return "en";
  }
  return DEFAULT_LOCALE;
}

export function getAlternateLocales(locale: Locale): Locale[] {
  return SUPPORTED_LOCALES.filter(candidate => candidate !== locale);
}

export function getOtherLocale(locale: Locale): Locale {
  return locale === "zh" ? "en" : "zh";
}
