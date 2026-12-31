import { slugifyStr } from "@/utils/slugify";
import { SUPPORTED_LOCALES, type Locale } from "./config";

interface TagTranslation {
  zh: string;
  en: string;
  ja: string;
  ko: string;
}

const TAG_TRANSLATIONS: readonly TagTranslation[] = [
  { zh: "论文阅读", en: "Paper Reading", ja: "論文精読", ko: "논문 리뷰" },
  { zh: "大模型推理", en: "LLM Inference", ja: "LLM推論", ko: "LLM 추론" },
  {
    zh: "分布式系统",
    en: "Distributed Systems",
    ja: "分散システム",
    ko: "분산 시스템",
  },
  {
    zh: "GPU仿真",
    en: "GPU Simulation",
    ja: "GPUシミュレーション",
    ko: "GPU 시뮬레이션",
  },
  {
    zh: "机器学习",
    en: "Machine Learning",
    ja: "機械学習",
    ko: "머신러닝",
  },
  { zh: "人工智能", en: "AI", ja: "人工知能", ko: "인공지능" },
  {
    zh: "异构内存",
    en: "Heterogeneous Memory",
    ja: "ヘテロジニアスメモリ",
    ko: "이기종 메모리",
  },
  {
    zh: "内存延迟",
    en: "Memory Latency",
    ja: "メモリレイテンシ",
    ko: "메모리 지연",
  },
  {
    zh: "大模型应用",
    en: "LLM Applications",
    ja: "LLM応用",
    ko: "LLM 응용",
  },
  {
    zh: "数据中心",
    en: "Datacenter",
    ja: "データセンター",
    ko: "데이터센터",
  },
  { zh: "软件", en: "Software", ja: "ソフトウェア", ko: "소프트웨어" },
  {
    zh: "前沿热点",
    en: "Frontiers",
    ja: "フロンティア動向",
    ko: "최신 연구 동향",
  },
  { zh: "算法", en: "Algorithms", ja: "アルゴリズム", ko: "알고리즘" },
  { zh: "数论", en: "Number Theory", ja: "数論", ko: "정수론" },
  { zh: "数学", en: "Mathematics", ja: "数学", ko: "수학" },
  { zh: "汇编", en: "Assembly", ja: "アセンブリ", ko: "어셈블리" },
  {
    zh: "反编译",
    en: "Reverse Engineering",
    ja: "リバースエンジニアリング",
    ko: "리버스 엔지니어링",
  },
  { zh: "指令集", en: "ISA", ja: "命令セット", ko: "명령어 집합" },
  {
    zh: "流水线处理器",
    en: "Pipelined Processor",
    ja: "パイプラインプロセッサ",
    ko: "파이프라인 프로세서",
  },
  {
    zh: "群体人工智能",
    en: "Swarm Intelligence",
    ja: "群知能",
    ko: "군집 지능",
  },
  {
    zh: "进化算法",
    en: "Evolutionary Algorithms",
    ja: "進化アルゴリズム",
    ko: "진화 알고리즘",
  },
  {
    zh: "遗传算法",
    en: "Genetic Algorithms",
    ja: "遺伝的アルゴリズム",
    ko: "유전 알고리즘",
  },
  { zh: "算子", en: "Operators", ja: "オペレータ", ko: "연산자" },
  {
    zh: "算子开发",
    en: "Operator Development",
    ja: "オペレータ開発",
    ko: "연산자 개발",
  },
  {
    zh: "云服务",
    en: "Cloud Services",
    ja: "クラウドサービス",
    ko: "클라우드 서비스",
  },
  { zh: "哈希算法", en: "Hashing", ja: "ハッシュアルゴリズム", ko: "해싱" },
  { zh: "图论", en: "Graph Theory", ja: "グラフ理論", ko: "그래프 이론" },
  {
    zh: "论文写作",
    en: "Academic Writing",
    ja: "論文執筆",
    ko: "논문 작성",
  },
  { zh: "其他", en: "Others", ja: "その他", ko: "기타" },
];

const TAG_LOOKUP = new Map<string, TagTranslation>();

for (const entry of TAG_TRANSLATIONS) {
  for (const locale of SUPPORTED_LOCALES) {
    const localized = entry[locale];
    TAG_LOOKUP.set(localized.toLowerCase(), entry);
    TAG_LOOKUP.set(slugifyStr(localized), entry);
  }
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
