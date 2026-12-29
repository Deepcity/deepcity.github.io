import fs from "node:fs";

const PIFONT_MAP_URL = new URL(
  "../../../typora-astrapage/enhance/pifont-map.json",
  import.meta.url
);

/** @type {Readonly<Record<string, string>>} */
export const DING_MAP = Object.freeze(
  JSON.parse(fs.readFileSync(PIFONT_MAP_URL, "utf8"))
);

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const PIFONT_GLYPH_RE = new RegExp(
  Object.values(DING_MAP).map(escapeRegExp).join("|")
);

/**
 * Resolve a LaTeX `pifont` `\ding{...}` decimal code to its Unicode glyph.
 *
 * @param {unknown} rawCode
 * @returns {string | null}
 */
export function resolveDingGlyph(rawCode) {
  if (typeof rawCode !== "string" && typeof rawCode !== "number") {
    return null;
  }
  const normalized = String(rawCode).trim();
  if (!/^\d+$/.test(normalized) || !Object.hasOwn(DING_MAP, normalized)) {
    return null;
  }
  return DING_MAP[normalized];
}

/**
 * KaTeX macro expander for LaTeX `pifont` `\ding{<code>}`.
 *
 * Uses `\vphantom{0}` inside `\text{...}` so KaTeX preserves a non-zero strut
 * height even though its font metrics lack ZapfDingbats entries, while keeping
 * `\ding{...}` intact inside MathML `<annotation>`.
 *
 * @param {{ consumeArgs: (numArgs: number) => Array<Array<{ text: string }>> }} context
 * @returns {string}
 */
export function dingMacro(context) {
  const [argTokens = []] = context.consumeArgs(1);
  const raw = [...argTokens]
    .reverse()
    .map(token => token.text)
    .join("")
    .trim();

  const glyph = resolveDingGlyph(raw);
  if (glyph === null) {
    throw new Error(`Unknown \\ding code: ${raw || "(empty)"}`);
  }

  return `\\text{\\vphantom{0}${glyph}}`;
}

/**
 * Build KaTeX options for `rehype-katex` with `pifont` `\ding{...}` support.
 */
export function createKatexPifontOptions() {
  return {
    macros: {
      "\\ding": dingMacro,
    },
    /**
     * Suppress expected `unknownSymbol` strict warnings for intentional
     * ZapfDingbats glyphs while keeping all other strict warnings active.
     *
     * @param {string} errorCode
     * @param {string} errorMsg
     * @returns {"ignore" | "warn"}
     */
    strict(errorCode, errorMsg) {
      return errorCode === "unknownSymbol" &&
        PIFONT_GLYPH_RE.test(String(errorMsg))
        ? "ignore"
        : "warn";
    },
  };
}
