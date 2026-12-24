import { slugifyStr } from "@/utils/slugify";
import type { Locale } from "./config";

interface TagTranslation {
  zh: string;
  en: string;
}

const TAG_TRANSLATIONS: readonly TagTranslation[] = [
  { zh: "论文阅读", en: "Paper Reading" },
  { zh: "大模型推理", en: "LLM Inference" },
  { zh: "分布式系统", en: "Distributed Systems" },
  { zh: "GPU仿真", en: "GPU Simulation" },
  { zh: "机器学习", en: "Machine Learning" },
  { zh: "人工智能", en: "AI" },
  { zh: "异构内存", en: "Heterogeneous Memory" },
  { zh: "内存延迟", en: "Memory Latency" },
  { zh: "大模型应用", en: "LLM Applications" },
  { zh: "数据中心", en: "Datacenter" },
  { zh: "软件", en: "Software" },
  { zh: "前沿热点", en: "Frontiers" },
  { zh: "算法", en: "Algorithms" },
  { zh: "数论", en: "Number Theory" },
  { zh: "数学", en: "Mathematics" },
  { zh: "汇编", en: "Assembly" },
  { zh: "反编译", en: "Reverse Engineering" },
  { zh: "指令集", en: "ISA" },
  { zh: "流水线处理器", en: "Pipelined Processor" },
  { zh: "群体人工智能", en: "Swarm Intelligence" },
  { zh: "进化算法", en: "Evolutionary Algorithms" },
  { zh: "遗传算法", en: "Genetic Algorithms" },
  { zh: "算子", en: "Operators" },
  { zh: "算子开发", en: "Operator Development" },
  { zh: "云服务", en: "Cloud Services" },
  { zh: "哈希算法", en: "Hashing" },
  { zh: "图论", en: "Graph Theory" },
  { zh: "论文写作", en: "Academic Writing" },
  { zh: "其他", en: "Others" },
];

const TAG_LOOKUP = new Map<string, TagTranslation>();

for (const entry of TAG_TRANSLATIONS) {
  TAG_LOOKUP.set(entry.zh.toLowerCase(), entry);
  TAG_LOOKUP.set(slugifyStr(entry.zh), entry);
  TAG_LOOKUP.set(entry.en.toLowerCase(), entry);
  TAG_LOOKUP.set(slugifyStr(entry.en), entry);
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
}

function findTagTranslation(rawTagOrSlug: string): TagTranslation | undefined {
  const decoded = safeDecode(rawTagOrSlug);
  if (!decoded) {
    return undefined;
  }
  return (
    TAG_LOOKUP.get(decoded.toLowerCase()) ?? TAG_LOOKUP.get(slugifyStr(decoded))
  );
}

export function getCanonicalTagKey(rawTagOrSlug: string): string {
  const decoded = safeDecode(rawTagOrSlug);
  const entry = findTagTranslation(decoded);
  if (entry) {
    return slugifyStr(entry.zh);
  }
  return slugifyStr(decoded);
}

export function getLocalizedTagName(rawTag: string, locale: Locale): string {
  const decoded = safeDecode(rawTag);
  const entry = findTagTranslation(decoded);
  if (entry) {
    return entry[locale];
  }
  return decoded;
}

export function getLocalizedTagSlug(rawTag: string, locale: Locale): string {
  return slugifyStr(getLocalizedTagName(rawTag, locale));
}

export function mapTagSlugBetweenLocales(
  slug: string,
  fromLocale: Locale,
  toLocale: Locale
): string {
  const decoded = safeDecode(slug);
  const entry = findTagTranslation(decoded);
  if (entry) {
    return slugifyStr(entry[toLocale]);
  }
  if (fromLocale === toLocale) {
    return slugifyStr(decoded);
  }
  return slugifyStr(decoded);
}
