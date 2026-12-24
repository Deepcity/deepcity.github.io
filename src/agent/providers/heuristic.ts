import {
  dedupeStrings,
  maxSeverity,
  roundConfidence,
  truncateText,
} from "../shared/utils.js";
import type { MemoryContext, Review, ReviewProvider } from "../types.js";
import type { ReviewInput } from "./gemini.js";

function buildStructuralReview(input: ReviewInput): string {
  const headingCount = input.analysis.headings.length;
  const codeCount = input.analysis.codeFences.length;
  const imageCount = input.analysis.images.length;
  const structureIssues = input.issues.filter(issue =>
    ["body-h1", "heading-skip"].includes(issue.code)
  );

  if (structureIssues.length > 0) {
    return `文章结构已经有基本分段，但仍存在 ${structureIssues.length} 处标题层级问题；建议先把正文层级理顺，再考虑扩展细节。当前正文包含 ${headingCount} 个标题、${codeCount} 个代码块、${imageCount} 张图片。`;
  }

  if (headingCount >= 4) {
    return `文章分段较完整，主线已经能靠 ${headingCount} 个标题展开。当前还配有 ${codeCount} 个代码块和 ${imageCount} 张图片，适合作为技术记录继续细化关键结论。`;
  }

  return `正文结构偏紧凑，当前只有 ${headingCount} 个显式标题。若这是长文，建议再拆出更清晰的小节，把 ${codeCount} 个代码块或图示对应到明确段落。`;
}

function buildTechnicalReview(input: ReviewInput): string {
  const tags = new Set(input.post.tags);
  const lowerTitle = input.post.title.toLowerCase();

  if (tags.has("论文阅读") || tags.has("OSDI") || tags.has("SOSP")) {
    return "这篇文章更像论文阅读笔记，适合进一步补强机制拆解、实验设置与作者结论的对应关系。如果只保留摘要级结论，读者会知道论文说了什么，但不一定知道它为什么成立。";
  }

  if (tags.has("CMU15213") || lowerTitle.includes("lab")) {
    return "这篇文章具备实验记录的骨架，适合继续补足关键实现决策、调试过程与为什么这样做。课程实验类内容如果只停留在步骤罗列，会削弱对并发、体系结构或漏洞利用细节的解释力。";
  }

  if (tags.has("Agent") || tags.has("LLM") || tags.has("MCP")) {
    return "文章主题本身有较高的系统性，建议持续强调术语边界、模块关系与 runtime 编排的因果链。只要把概念表和实现取舍讲透，这类内容会比单纯 API 清单更有复用价值。";
  }

  return "技术内容已经具备记录价值，但还可以进一步压缩背景铺垫，把篇幅更多让给核心机制、关键示例和结论依据。读者最需要的是你对问题本身的判断，而不是对名词的重复解释。";
}

function buildStrengths(input: ReviewInput): string[] {
  const strengths: string[] = [];

  if (input.post.description && input.post.description.length >= 20) {
    strengths.push("frontmatter 中已有可用摘要，页面元信息完整度较好。");
  }

  if (input.analysis.headings.length >= 3) {
    strengths.push("正文存在明确分节，阅读路径基本清楚。");
  }

  if (input.analysis.codeFences.length > 0) {
    strengths.push("文章包含代码或命令示例，技术可操作性较强。");
  }

  if (input.analysis.linkCount >= 2) {
    strengths.push("引用链接数量足够，外部材料入口比较明确。");
  }

  if (strengths.length === 0) {
    strengths.push(
      "当前草稿已经具备发布雏形，Agent 可继续围绕结构与表达细化。"
    );
  }

  return strengths;
}

function buildConcerns(input: ReviewInput): string[] {
  const concerns = input.issues
    .filter(issue => issue.severity !== "info")
    .map(issue => issue.message);

  if (input.suggestions.description_suggestion) {
    concerns.push("description 仍需补强，当前摘要不足以代表全文。");
  }

  if (input.suggestions.tag_replacements.length > 0) {
    concerns.push("tags 与标准标签库存在漂移，建议先做归一化。");
  }

  if (input.suggestions.inferred_tags.length > 0) {
    concerns.push("tags 仍未明确，后续记忆聚类会缺乏稳定主题信号。");
  }

  return dedupeStrings(concerns);
}

function buildActionItems(input: ReviewInput, concerns: string[]): string[] {
  const actions = [...input.actionItems];

  for (const issue of input.issues) {
    if (issue.fixable && !issue.fixed) {
      actions.push(`处理 ${issue.code} 对应的问题。`);
    }
  }

  for (const concern of concerns) {
    if (concern.includes("description")) {
      actions.push("补充一句能覆盖文章目标、方法和结论的 description。");
    }

    if (concern.includes("tags")) {
      actions.push("按标准标签库规范化 tags，再刷新 topic memory。");
    }
  }

  if (actions.length === 0) {
    actions.push("当前未发现需要立刻修复的硬问题，可继续打磨技术论证。");
  }

  return dedupeStrings(actions);
}

function buildKeyTakeaway(input: ReviewInput): string {
  return truncateText(
    input.post.description || input.post.excerpt || input.post.title,
    180
  );
}

function buildResearchContext(input: ReviewInput): string {
  const knowledge = input.knowledge;

  if (knowledge?.position_summary) {
    return truncateText(knowledge.position_summary, 220);
  }

  const tags = input.post.tags.slice(0, 3).join("、");
  return tags
    ? `本文聚焦${tags}相关系统设计与实证分析，可结合站内同主题文章对照阅读。`
    : "本文聚焦系统设计与机制拆解，可结合站内相关研究笔记延伸阅读。";
}

function buildDiscussionPrompts(input: ReviewInput): string[] {
  const tags = new Set(input.post.tags);

  if (tags.has("论文阅读") || tags.has("OSDI") || tags.has("SOSP")) {
    return [
      "本文讨论的系统假设在更大集群规模或异构硬件条件下是否依然成立？",
      "与同期同类方案相比，该方法的核心收益来自机制创新还是对特定工作负载特征的利用？",
    ];
  }

  return [
    "文中的核心设计权衡在不同负载特征或系统规模下会产生哪些边界效应？",
    "该思路能否与站内其他分布式系统或推理优化机制组合演进？",
  ];
}

const EN_TAG_LABELS: Record<string, string> = {
  论文阅读: "Paper Reading",
  大模型推理: "LLM Inference",
  分布式系统: "Distributed Systems",
  GPU仿真: "GPU Simulation",
  机器学习: "Machine Learning",
  人工智能: "AI",
  异构内存: "Heterogeneous Memory",
  内存延迟: "Memory Latency",
  大模型应用: "LLM Applications",
  数据中心: "Datacenter",
  软件: "Software",
  前沿热点: "Frontiers",
  算法: "Algorithms",
  数论: "Number Theory",
  数学: "Mathematics",
  汇编: "Assembly",
  反编译: "Reverse Engineering",
  指令集: "ISA",
  流水线处理器: "Pipelined Processor",
  群体人工智能: "Swarm Intelligence",
  进化算法: "Evolutionary Algorithms",
  遗传算法: "Genetic Algorithms",
  算子: "Operators",
  算子开发: "Operator Development",
  云服务: "Cloud Services",
};

const EN_SERIES_LABELS: Record<string, string> = {
  论文阅读: "Paper Reading",
  "Ascend C 算子开发": "Ascend C Operator Development",
  "CMU 15-213 Labs": "CMU 15-213 Labs",
};

function hasCjk(value: string): boolean {
  return /[\u3400-\u9FFF]/u.test(value);
}

function toEnglishTags(tags: string[]): string[] {
  return dedupeStrings(
    tags
      .slice(0, 3)
      .map(tag => EN_TAG_LABELS[tag] ?? tag)
      .filter(tag => tag && !hasCjk(tag))
  );
}

function buildPublicCommentary(input: ReviewInput): string {
  return [buildKeyTakeaway(input), buildResearchContext(input)]
    .filter(Boolean)
    .join("\n\n");
}

function buildEnglishKeyTakeaway(input: ReviewInput): string {
  const description = input.post.description?.trim() ?? "";

  if (description && !hasCjk(description)) {
    return truncateText(description, 280);
  }

  const enTags = toEnglishTags(input.post.tags);
  const title = input.post.title.trim() || input.post.id;

  if (enTags.length > 0) {
    return truncateText(
      `Technical note on "${title}", examining core mechanisms, system trade-offs, and empirical insights in ${enTags.join(", ")}.`,
      280
    );
  }

  return truncateText(
    `Technical note on "${title}", examining core system mechanisms, implementation details, and design trade-offs.`,
    280
  );
}

function buildEnglishResearchContext(input: ReviewInput): string {
  const knowledge = input.knowledge;
  const enTags = toEnglishTags(input.post.tags);

  if (knowledge?.series_label) {
    const seriesLabel =
      EN_SERIES_LABELS[knowledge.series_label] ??
      (hasCjk(knowledge.series_label)
        ? "research notes"
        : knowledge.series_label);

    return truncateText(
      `Part of the ${seriesLabel} series on this site, connecting with neighboring systems and architecture notes for comparative reading.`,
      320
    );
  }

  if (enTags.length > 0) {
    return truncateText(
      `Focuses on system design and empirical analysis across ${enTags.join(", ")}, and pairs well with related notes on this site.`,
      320
    );
  }

  return "Focuses on system design and mechanism analysis, and pairs well with related research notes on this site.";
}

function buildEnglishDiscussionPrompts(input: ReviewInput): string[] {
  const tags = new Set(input.post.tags);

  if (tags.has("论文阅读") || tags.has("OSDI") || tags.has("SOSP")) {
    return [
      "Do the core system assumptions hold at larger cluster scales or across heterogeneous hardware generations?",
      "Compared with contemporaneous approaches, do the main gains stem from mechanism design or workload-specific specialization?",
    ];
  }

  return [
    "What boundary effects emerge when the core design trade-offs are stressed under different workloads or larger scales?",
    "How might this approach compose with other distributed systems or inference optimization techniques covered on this site?",
  ];
}

function buildEnglishPublicCommentary(input: ReviewInput): string {
  return [buildEnglishKeyTakeaway(input), buildEnglishResearchContext(input)]
    .filter(Boolean)
    .join("\n\n");
}

export function createHeuristicProvider(): ReviewProvider {
  return {
    name: "heuristic",
    model: "heuristic-v1",
    prompt_version: "heuristic-v1",
    available: true,
    unavailable_reason: null,
    async generateReview(
      input: ReviewInput,
      context: MemoryContext
    ): Promise<Review> {
      const concerns = buildConcerns(input);
      const actionItems = buildActionItems(input, concerns);
      const memoryRefs = dedupeStrings([
        "global:tag_registry",
        ...(context.refs ?? []),
      ]);

      return {
        key_takeaway: buildKeyTakeaway(input),
        research_context: buildResearchContext(input),
        discussion_prompts: buildDiscussionPrompts(input),
        public_commentary: buildPublicCommentary(input),
        i18n: {
          en: {
            key_takeaway: buildEnglishKeyTakeaway(input),
            research_context: buildEnglishResearchContext(input),
            discussion_prompts: buildEnglishDiscussionPrompts(input),
            public_commentary: buildEnglishPublicCommentary(input),
          },
        },
        related_post_ids: (input.knowledge?.related_posts ?? [])
          .slice(0, 3)
          .map(post => post.post_id),
        summary: truncateText(
          input.post.description || input.post.excerpt || input.post.title,
          160
        ),
        structural_review: buildStructuralReview(input),
        technical_review: buildTechnicalReview(input),
        strengths: buildStrengths(input),
        concerns,
        action_items: actionItems,
        severity: maxSeverity(input.issues.map(issue => issue.severity)),
        confidence: roundConfidence(
          0.58 +
            Math.min(0.1, input.analysis.headings.length * 0.02) +
            Math.min(0.08, input.analysis.codeFences.length * 0.02) +
            Math.min(
              0.06,
              context.refs?.length ? context.refs.length * 0.01 : 0
            )
        ),
        memory_refs: memoryRefs,
        notes: [],
      };
    },
    async generateFixes() {
      return { fixes: [] };
    },
  };
}
