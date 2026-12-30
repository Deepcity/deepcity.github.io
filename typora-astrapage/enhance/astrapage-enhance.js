/* ==========================================================================
   AstraPage Typora Interactive Enhancer
   Self-contained IIFE supporting BOTH Typora HTML Export AND Live Typora.
   Exposes window.__astraPageEnhance = { init, refresh, destroy }.
   ========================================================================== */

(function () {
  "use strict";

  const API_KEY = "__astraPageEnhance";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const CODE_MIN_LINES = 4;
  const CODE_PREVIEW_MAX_CHARS = 80;
  const CODE_DECORATIVE_LINE_RE = /^[\s#/*=+\-~_|\\{}()[\]"'`.,:;<>]+$/;
  const COPY_FEEDBACK_MS = 700;
  const COPY_HOLD_MS = 850;

  const QUOTE_MIN_LINES = 3;
  const QUOTE_LINE_TOLERANCE = 0.4;
  const QUOTE_PREVIEW_MAX_CHARS = 45;
  const ANIMATION_FALLBACK_MS = 280;
  const COLLAPSE_FOCUS_GRACE_MS = 450;
  const INTERACTIVE_UI_SELECTOR =
    "[data-ap-quote-toggle], [data-ap-quote-bar], [data-ap-code-toggle], [data-ap-code-bar], [data-ap-code-copy], [data-ap-table-expand], [data-ap-image-zoom]";

  const ALERT_TITLES = {
    note: "Note",
    tip: "Tip",
    important: "Important",
    warning: "Warning",
    caution: "Caution",
  };
  const ALERT_MARKER_RE = /^\[!(note|tip|important|warning|caution)\][\t ]*/i;
  const BOX_DRAWING_RE = /[┌┬┐├┼┤└┴┘│─]/u;

  const SHIKI_DIRECTIVE_RE =
    /(?:\/\/|#|--|\/\*)\s*\[!code\s+(\+\+|--|highlight|word:[^\s\]*]+)\s*\](?:\s*\*\/)?\s*$/;
  const FILE_META_RE = /(?:^|\s)file=(?:"([^"]+)"|'([^']+)'|(\S+))/i;

  const NOISE_ALT_RE =
    /^(?:(?:image|img|pic|picture|photo|screenshot|screen[-_\s]?shot|pasted[-_\s]?image|clip[-_\s]?image|wechatimg|wx_camera)(?:[-_.\s]*\d+|\s*\(\d+\))*(?:\.[a-z0-9]{2,5})?|\d{8,}(?:[-_]\d+)*(?:\.[a-z0-9]{2,5})?|[\w-]+\.(?:png|jpe?g|webp|gif|svg|avif|bmp))$/i;

  const LIGHTBOX_MIN_SCALE = 1;
  const LIGHTBOX_MAX_SCALE = 4;
  const LIGHTBOX_STEP = 1.25;
  const LIGHTBOX_DRAG_PX = 4;
  const LIGHTBOX_PAN_PAD_PX = 24;

  const TABLE_MIN_SCALE = 0.8;
  const TABLE_MAX_SCALE = 2.0;
  const TABLE_STEP = 0.1;

  const CJK_CHAR_RE = /[\u3400-\u9fff\uf900-\ufaff]/g;
  const LATIN_LETTER_RE = /[A-Za-z]/g;
  const PROSE_URL_RE = /https?:\/\/\S+|www\.\S+/gi;
  const MATH_NODE_SELECTOR =
    ".md-inline-math, .md-math-inline, .md-math-block, mjx-container, .MathJax_SVG, .MathJax_SVG_Display, .MathJax_Display, .katex";
  const LOCALE_IGNORED_SELECTOR = `pre, code, .CodeMirror, script, style, noscript, svg, [data-ap-ui], .md-meta-block, .md-meta, .md-url, .md-image-src-span, .ty-cm-lang-input, .md-rawblock-tooltip, .md-table-edit, .md-table-resize-popover, .popover, .md-diagram-panel, .ap-post-badge, ${MATH_NODE_SELECTOR}`;
  const IGNORED_TEXT_SELECTOR =
    "button, script, style, noscript, svg, .md-meta, mjx-assistive-mml, .MJX_Assistive_MathML, .MathJax_Preview, .katex-mathml, .ap-code-chrome, .ap-code-copy, .ap-table-expand-btn, .ap-quote-bar, .ap-quote-toggle, [data-ap-ui]";

  const I18N = {
    zh: {
      copyCode: "Copy",
      copiedCode: "Copied",
      copyCodeAria: "复制代码",
      collapse: "折叠",
      expand: "展开",
      linesCount(count) {
        return `${count} 行`;
      },
      codeToggleAria(lang, lineCount, collapsed) {
        const action = collapsed ? "展开" : "折叠";
        return lineCount
          ? `${action} ${lang} 代码块（${lineCount} 行）`
          : `${action} ${lang} 代码块`;
      },
      quoteTag: "引用",
      alertFallbackTitle: "提示",
      quoteAria(alertTitle, collapsed) {
        const action = collapsed ? "展开" : "折叠";
        if (alertTitle) return `${action} ${alertTitle} 提示块`;
        return `${action}引用`;
      },
      quoteImagePreview: "图片引用",
      quoteAlertImagePreview: "包含图片内容",
      quoteCodePreview: "代码引用",
      quoteAlertCodePreview: "包含代码块",
      quoteTablePreview: "表格引用",
      quoteAlertTablePreview: "包含表格内容",
      quoteCollapsedFallback: "已折叠引用",
      imageZoomBtnLabel: "放大",
      imageZoomBtnAria: "放大查看图片",
      lightboxDialogAria: "图片放大预览",
      lightboxZoomOutAria: "缩小图片",
      lightboxZoomInAria: "放大图片",
      lightboxZoom1to1Label: "1:1 放大",
      lightboxZoom1to1Aria: "切换到 1:1 放大预览",
      lightboxResetLabel: "复位",
      lightboxResetAria: "适应窗口并复位缩放",
      lightboxCloseAria: "关闭大图预览",
      tableExpandBtnLabel: "放大表格",
      tableExpandBtnAria: "放大查看表格",
      tableModalTitle: "表格放大预览",
      tableZoomOutAria: "缩小表格",
      tableZoomInAria: "放大表格",
      tableResetLabel: "复位",
      tableResetAria: "复位表格缩放",
      tableCloseAria: "关闭表格预览",
      localOnlyBadge: "仅本地可见",
      tocAsideAria: "文章目录",
      tocNavAria: "目录",
      tocTitle: "目录",
    },
    en: {
      copyCode: "Copy",
      copiedCode: "Copied",
      copyCodeAria: "Copy code",
      collapse: "Collapse",
      expand: "Expand",
      linesCount(count) {
        return count === 1 ? "1 line" : `${count} lines`;
      },
      codeToggleAria(lang, lineCount, collapsed) {
        const action = collapsed ? "Expand" : "Collapse";
        if (lineCount) {
          const unit = Number(lineCount) === 1 ? "line" : "lines";
          return `${action} ${lang} code block (${lineCount} ${unit})`;
        }
        return `${action} ${lang} code block`;
      },
      quoteTag: "Quote",
      alertFallbackTitle: "Note",
      quoteAria(alertTitle, collapsed) {
        const action = collapsed ? "Expand" : "Collapse";
        if (alertTitle) return `${action} ${alertTitle} callout`;
        return `${action} quote`;
      },
      quoteImagePreview: "Quoted image",
      quoteAlertImagePreview: "Contains image",
      quoteCodePreview: "Quoted code",
      quoteAlertCodePreview: "Contains code block",
      quoteTablePreview: "Quoted table",
      quoteAlertTablePreview: "Contains table",
      quoteCollapsedFallback: "Collapsed quote",
      imageZoomBtnLabel: "Zoom",
      imageZoomBtnAria: "Zoom image",
      lightboxDialogAria: "Image preview",
      lightboxZoomOutAria: "Zoom out image",
      lightboxZoomInAria: "Zoom in image",
      lightboxZoom1to1Label: "Zoom 1:1",
      lightboxZoom1to1Aria: "Switch to 1:1 zoom",
      lightboxResetLabel: "Reset",
      lightboxResetAria: "Fit to window and reset zoom",
      lightboxCloseAria: "Close image preview",
      tableExpandBtnLabel: "Expand table",
      tableExpandBtnAria: "Expand table view",
      tableModalTitle: "Table preview",
      tableZoomOutAria: "Zoom out table",
      tableZoomInAria: "Zoom in table",
      tableResetLabel: "Reset",
      tableResetAria: "Reset table zoom",
      tableCloseAria: "Close table preview",
      localOnlyBadge: "Local only",
      tocAsideAria: "Table of Contents",
      tocNavAria: "Table of Contents",
      tocTitle: "Table of Contents",
    },
  };

  const CM_MODE_ALIASES = {
    js: "javascript",
    jsx: "jsx",
    ts: "text/typescript",
    tsx: "text/typescript-jsx",
    py: "python",
    python: "python",
    sh: "shell",
    bash: "shell",
    shell: "shell",
    zsh: "shell",
    json: "application/json",
    yaml: "yaml",
    yml: "yaml",
    c: "text/x-csrc",
    cpp: "text/x-c++src",
    "c++": "text/x-c++src",
    cxx: "text/x-c++src",
    h: "text/x-c++src",
    hpp: "text/x-c++src",
    java: "text/x-java",
    go: "go",
    rs: "rust",
    rust: "rust",
    html: "htmlmixed",
    xml: "xml",
    css: "css",
    scss: "text/x-scss",
    sql: "sql",
    md: "markdown",
    markdown: "markdown",
    diff: "diff",
    dockerfile: "dockerfile",
    toml: "toml",
    ini: "properties",
    perl: "perl",
    makefile: "cmake",
  };

  if (window[API_KEY] && typeof window[API_KEY].destroy === "function") {
    window[API_KEY].destroy({ permanent: true });
  }

  let initialized = false;
  let mode = "export";
  let currentLocale = "zh";
  let rootEl = null;
  let isApplying = false;
  let mutationObserver = null;
  let refreshTimerId = 0;
  let idCounter = 0;

  let controller = null;
  let tocObserver = null;

  let themeWatcherActive = false;
  let themeHeadObserver = null;
  let themeWatcherController = null;
  let themeCheckRafId = 0;
  let themeCheckTimerId = 0;
  let themeCheckFollowupId = 0;

  const activeAnimations = new Map();
  const animationTokens = new WeakMap();
  const copiedTimers = new Map();
  const cmWordMarks = new WeakMap();
  const blockFocusState = new WeakMap();
  const blockCollapsedAt = new WeakMap();
  const tableScrollFigs = new Set();

  const reducedMotionQuery = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;
  const colorSchemeQuery = window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

  let lightboxApi = null;
  let liveImageZoomApi = null;
  let tableModalApi = null;
  let progressContainerEl = null;
  let tocSidebarEl = null;

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */

  function isAstraPageThemeActive() {
    if (
      typeof window.getComputedStyle !== "function" ||
      !(document.documentElement instanceof Element)
    ) {
      return false;
    }
    const styles = window.getComputedStyle(document.documentElement);
    const sentinel = styles.getPropertyValue("--ap-theme-active").trim();
    if (sentinel === "1") return true;
    const themeMode = styles.getPropertyValue("--ap-theme-mode").trim();
    return themeMode === "light" || themeMode === "dark";
  }

  function isQuoteBlockFocused(block) {
    return Boolean(
      block.classList.contains("md-focus") ||
      block.classList.contains("md-focus-container") ||
      block.querySelector(".md-focus, .md-focus-container")
    );
  }

  function isCodeBlockFocused(pre) {
    return Boolean(
      pre.classList.contains("md-focus") ||
      pre.classList.contains("md-focus-container") ||
      pre.querySelector(".md-focus, .md-focus-container, .CodeMirror-focused")
    );
  }

  function releaseSelectionInside(container) {
    if (window.getSelection) {
      const sel = window.getSelection();
      if (
        sel &&
        sel.rangeCount > 0 &&
        ((sel.anchorNode && container.contains(sel.anchorNode)) ||
          (sel.focusNode && container.contains(sel.focusNode)))
      ) {
        try {
          sel.removeAllRanges();
        } catch {
          // Ignore selection clear error.
        }
      }
    }
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      container.contains(active) &&
      !active.hasAttribute("data-ap-ui")
    ) {
      try {
        active.blur();
      } catch {
        // Ignore blur error.
      }
    }
  }

  function prefersReducedMotion() {
    return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function t() {
    return I18N[currentLocale] || I18N.zh;
  }

  function detectLocale(root) {
    const htmlEl = document.documentElement;
    const rawLang = (
      (htmlEl && (htmlEl.getAttribute("lang") || htmlEl.lang)) ||
      ""
    )
      .trim()
      .toLowerCase();

    const sampleRoot = root || rootEl || document.body;
    if (!(sampleRoot instanceof Element)) {
      return rawLang.startsWith("en") ? "en" : "zh";
    }

    const parts = [];
    let charBudget = 0;
    const walker = document.createTreeWalker(sampleRoot, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node && charBudget < 8000) {
      const parent = node.parentElement;
      if (parent && !parent.closest(LOCALE_IGNORED_SELECTOR)) {
        const val = (node.nodeValue || "").replace(PROSE_URL_RE, " ").trim();
        if (val) {
          parts.push(val);
          charBudget += val.length;
        }
      }
      node = walker.nextNode();
    }

    const sample = parts.join(" ");
    const cjkMatches = sample.match(CJK_CHAR_RE);
    const latinMatches = sample.match(LATIN_LETTER_RE);
    const cjkCount = cjkMatches ? cjkMatches.length : 0;
    const latinCount = latinMatches ? latinMatches.length : 0;
    const totalLetters = cjkCount + latinCount;
    const cjkRatio = totalLetters > 0 ? cjkCount / totalLetters : 0;

    if (cjkCount >= 12 || (cjkCount > 0 && cjkRatio >= 0.08)) {
      return "zh";
    }
    if (latinCount >= 12 && cjkRatio < 0.08) {
      return "en";
    }
    if (rawLang.startsWith("en")) {
      return "en";
    }
    return "zh";
  }

  function extractMathPlainText(mathEl) {
    const texScript = mathEl.querySelector('script[type*="math/tex"]');
    if (texScript) {
      const tex = (texScript.textContent || "").replace(/\s+/g, " ").trim();
      if (tex) return tex;
    }

    const annotation = mathEl.querySelector("annotation");
    if (annotation) {
      const annText = (annotation.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      if (annText) return annText;
    }

    const mml = mathEl.querySelector(
      "mjx-assistive-mml, .MJX_Assistive_MathML"
    );
    if (mml) {
      const mmlText = (mml.textContent || "").replace(/\s+/g, " ").trim();
      if (mmlText) return mmlText;
    }

    const katexHtml = mathEl.querySelector(".katex-html");
    if (katexHtml) {
      const htmlText = (katexHtml.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      if (htmlText) return htmlText;
    }

    const svgTextNodes = mathEl.querySelectorAll("svg text");
    if (svgTextNodes.length > 0) {
      const svgText = Array.from(svgTextNodes, el => el.textContent || "")
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      if (svgText) return svgText;
    }

    return "";
  }

  function collectReadableText(node, parts) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.nodeValue) parts.push(node.nodeValue);
      return;
    }
    if (!(node instanceof Element)) return;

    if (node.matches(MATH_NODE_SELECTOR)) {
      const isDisplayMath = Boolean(
        node.classList.contains("md-math-block") ||
        node.classList.contains("MathJax_Display") ||
        node.classList.contains("MathJax_SVG_Display") ||
        node.getAttribute("display") === "true" ||
        node.getAttribute("display") === "block"
      );
      const mathText = extractMathPlainText(node);
      if (mathText) {
        if (isDisplayMath && parts.length > 0) parts.push(" ");
        parts.push(mathText);
        if (isDisplayMath) parts.push(" ");
      }
      return;
    }

    if (node.matches(IGNORED_TEXT_SELECTOR)) {
      return;
    }
    if (node.tagName === "BR") {
      parts.push(" ");
      return;
    }
    const isBlock =
      /^(P|DIV|LI|BLOCKQUOTE|PRE|H[1-6]|TR|DT|DD|FIGCAPTION)$/i.test(
        node.tagName
      );
    if (isBlock && parts.length > 0) parts.push(" ");
    for (const child of node.childNodes) {
      collectReadableText(child, parts);
    }
    if (isBlock) parts.push(" ");
  }

  function extractReadablePlainText(node) {
    const parts = [];
    collectReadableText(node, parts);
    return parts.join("").replace(/\s+/g, " ").trim();
  }

  function isTyporaUiTable(table) {
    return Boolean(
      table.classList.contains("md-grid-board") ||
      table.closest(".md-table-edit, .md-table-resize-popover, .popover")
    );
  }

  function isTableContainerElement(node) {
    if (!(node instanceof Element)) return false;
    if (
      node.classList.contains("ap-table-wrapper") ||
      node.classList.contains("table-wrapper") ||
      node.classList.contains("md-table-fig") ||
      node.classList.contains("table-figure")
    ) {
      return true;
    }
    return (
      node.tagName === "FIGURE" &&
      Boolean(node.querySelector("table:not(.md-grid-board)"))
    );
  }

  function detectMode() {
    const body = document.body;
    const hasExportMarker = Boolean(
      (body && body.classList.contains("typora-export")) ||
      document.querySelector(".typora-export-content")
    );
    const hasLiveMarker = Boolean(
      document.getElementById("typora-sidebar") ||
      (typeof window.File === "object" &&
        window.File !== null &&
        "editor" in window.File) ||
      document.querySelector('#write[contenteditable="true"]')
    );
    if (hasExportMarker && !hasLiveMarker) return "export";
    if (hasLiveMarker) return "live";
    return "export";
  }

  function findRoot() {
    return (
      document.getElementById("write") ||
      document.querySelector(".typora-export-content") ||
      document.getElementById("article") ||
      document.body
    );
  }

  function nextId(prefix) {
    let candidate = "";
    do {
      idCounter += 1;
      candidate = `${prefix}-${idCounter}`;
    } while (document.getElementById(candidate));
    return candidate;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function truncateChars(text, maxChars) {
    const chars = Array.from(text);
    if (chars.length <= maxChars) return text;
    return `${chars.slice(0, maxChars).join("").trimEnd()}…`;
  }

  function hasActiveTextSelection() {
    const sel = window.getSelection ? window.getSelection() : null;
    return Boolean(sel && sel.toString().trim());
  }

  function createSvg(viewBox, paths, className) {
    const svg = document.createElementNS(SVG_NS, "svg");
    if (className) svg.setAttribute("class", className);
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.75");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    for (const def of paths) {
      if (typeof def === "string") {
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", def);
        svg.appendChild(path);
      } else {
        const el = document.createElementNS(SVG_NS, def.tag);
        for (const [k, v] of Object.entries(def.attrs)) {
          el.setAttribute(k, v);
        }
        svg.appendChild(el);
      }
    }
    return svg;
  }

  function createChevronSvg(className) {
    return createSvg("0 0 16 16", ["M4 10L8 6L12 10"], className);
  }

  function markNonEditable(el) {
    el.setAttribute("contenteditable", "false");
    el.setAttribute("data-ap-ui", "true");
    return el;
  }

  function setUiLabel(el, text) {
    const val = text ? String(text) : "";
    if (el.getAttribute("data-ap-label") !== val) {
      el.setAttribute("data-ap-label", val);
    }
    if (el.textContent) {
      el.textContent = "";
    }
    return el;
  }

  function getUiLabel(el) {
    if (!(el instanceof Element)) return "";
    return el.getAttribute("data-ap-label") || el.textContent || "";
  }

  async function copyPlainText(text) {
    if (
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to execCommand fallback (e.g., file:// export context).
      }
    }

    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  function clearPendingAnimation(host) {
    const pending = activeAnimations.get(host);
    if (!pending) return;
    window.clearTimeout(pending.timerId);
    if (pending.body && pending.onEnd) {
      pending.body.removeEventListener("transitionend", pending.onEnd);
    }
    activeAnimations.delete(host);
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function slugifyHeading(text) {
    return (
      text
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "") || "section"
    );
  }

  /* ------------------------------------------------------------------------
     1. Code Blocks: Copy, Collapse, file="..." v2 Badge, Shiki Notations
     ------------------------------------------------------------------------ */

  function parseFenceMeta(pre) {
    let rawLang = (
      pre.getAttribute("lang") ||
      pre.getAttribute("data-language") ||
      ""
    ).trim();

    if (!rawLang) {
      const langInput = pre.querySelector(".ty-cm-lang-input");
      if (langInput) {
        rawLang = (langInput.textContent || "").trim();
      }
    }

    if (!rawLang) {
      const code = pre.querySelector(":scope > code");
      if (code) {
        const cls = Array.from(code.classList).find(
          c => c.startsWith("language-") || c.startsWith("lang-")
        );
        if (cls) {
          rawLang = cls.replace(/^(?:language|lang)-/, "").trim();
        }
      }
    }

    let fileName = "";
    const fileMatch = rawLang.match(FILE_META_RE);
    if (fileMatch) {
      fileName = (fileMatch[1] || fileMatch[2] || fileMatch[3] || "").trim();
    }

    const stripped = rawLang.replace(FILE_META_RE, " ").trim();
    const baseLang = stripped ? stripped.split(/\s+/)[0] : "";

    return {
      rawLang,
      baseLang: baseLang || "code",
      hasExplicitLang: Boolean(baseLang),
      fileName,
    };
  }

  function getCodeMirrorInstance(pre) {
    const cmHost = pre.querySelector(".CodeMirror");
    if (cmHost && cmHost.CodeMirror) {
      return cmHost.CodeMirror;
    }
    return null;
  }

  function ensureLiveCodeMirrorMode(pre, baseLang) {
    if (!baseLang || baseLang === "code") return;
    const cm = getCodeMirrorInstance(pre);
    if (!cm || typeof cm.getOption !== "function") return;

    const currentMode = cm.getOption("mode");
    const currentStr = typeof currentMode === "string" ? currentMode : "";
    if (
      currentMode &&
      !FILE_META_RE.test(currentStr) &&
      currentStr !== "null"
    ) {
      return;
    }

    const lower = baseLang.toLowerCase();
    let targetMode = CM_MODE_ALIASES[lower] || lower;
    if (
      window.CodeMirror &&
      typeof window.CodeMirror.findModeByName === "function"
    ) {
      const info = window.CodeMirror.findModeByName(lower);
      if (info && (info.mime || info.mode)) {
        targetMode = info.mime || info.mode;
      }
    }
    try {
      cm.setOption("mode", targetMode);
    } catch {
      // Ignore if mode script is not loaded in Typora build.
    }
  }

  function cleanCodeMirrorText(text) {
    return (text || "").replace(/\u200b/g, "");
  }

  function extractCodeLines(pre) {
    const cm = getCodeMirrorInstance(pre);
    if (cm && typeof cm.getValue === "function") {
      const val = cm.getValue().replace(/\r\n?/g, "\n");
      return val ? val.split("\n") : [];
    }

    const cmLines = pre.querySelectorAll(
      ".CodeMirror-code pre.CodeMirror-line"
    );
    if (cmLines.length > 0) {
      return Array.from(cmLines, el => cleanCodeMirrorText(el.textContent));
    }

    const code = pre.querySelector(":scope > code");
    if (code) {
      const apLines = code.querySelectorAll(
        ":scope > .ap-code-line, :scope > .line"
      );
      if (apLines.length > 0) {
        return Array.from(apLines, el => el.textContent || "");
      }
      const raw = (code.textContent || "").replace(/\r\n?/g, "\n");
      const normalized = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
      return normalized ? normalized.split("\n") : [];
    }

    const raw = (pre.textContent || "").replace(/\r\n?/g, "\n");
    const normalized = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
    return normalized ? normalized.split("\n") : [];
  }

  function extractFirstMeaningfulLine(lines) {
    let fallback = "";
    for (const rawLine of lines) {
      const cleaned = rawLine
        .replace(SHIKI_DIRECTIVE_RE, "")
        .replace(/\s+/g, " ")
        .trim();
      if (!cleaned) continue;
      if (!fallback) fallback = cleaned;
      if (!CODE_DECORATIVE_LINE_RE.test(cleaned)) {
        return truncateChars(cleaned, CODE_PREVIEW_MAX_CHARS);
      }
    }
    return fallback ? truncateChars(fallback, CODE_PREVIEW_MAX_CHARS) : "";
  }

  function wrapWordInElement(container, word) {
    if (!word) return;
    const regex = new RegExp(escapeRegExp(word), "g");
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let current = walker.nextNode();
    while (current) {
      if (
        current.parentElement &&
        !current.parentElement.classList.contains("ap-word-highlight") &&
        regex.test(current.nodeValue || "")
      ) {
        nodes.push(current);
      }
      regex.lastIndex = 0;
      current = walker.nextNode();
    }

    for (const textNode of nodes) {
      const value = textNode.nodeValue || "";
      regex.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let lastIndex = 0;
      let match = regex.exec(value);
      while (match) {
        if (match.index > lastIndex) {
          frag.appendChild(
            document.createTextNode(value.slice(lastIndex, match.index))
          );
        }
        const span = document.createElement("span");
        span.className = "ap-word-highlight";
        span.textContent = match[0];
        frag.appendChild(span);
        lastIndex = match.index + match[0].length;
        match = regex.exec(value);
      }
      if (lastIndex < value.length) {
        frag.appendChild(document.createTextNode(value.slice(lastIndex)));
      }
      if (textNode.parentNode) {
        textNode.parentNode.replaceChild(frag, textNode);
      }
    }
  }

  function stripTrailingDirectiveFromLineEl(lineEl) {
    const commentSpans = lineEl.querySelectorAll(".cm-comment");
    if (commentSpans.length > 0) {
      const lastComment = commentSpans[commentSpans.length - 1];
      const text = lastComment.textContent || "";
      if (SHIKI_DIRECTIVE_RE.test(text)) {
        const cleaned = text.replace(SHIKI_DIRECTIVE_RE, "").trimEnd();
        if (cleaned) {
          lastComment.textContent = cleaned;
        } else {
          const prev = lastComment.previousSibling;
          if (prev && prev.nodeType === Node.TEXT_NODE) {
            prev.nodeValue = (prev.nodeValue || "").replace(/[ \t]+$/, "");
          }
          lastComment.remove();
        }
        return;
      }
    }

    const walker = document.createTreeWalker(lineEl, NodeFilter.SHOW_TEXT);
    let lastText = null;
    let node = walker.nextNode();
    while (node) {
      if ((node.nodeValue || "").trim()) {
        lastText = node;
      }
      node = walker.nextNode();
    }
    if (lastText && SHIKI_DIRECTIVE_RE.test(lastText.nodeValue || "")) {
      lastText.nodeValue = (lastText.nodeValue || "")
        .replace(SHIKI_DIRECTIVE_RE, "")
        .replace(/[ \t]+$/, "");
    }
  }

  function applyShikiNotationsLive(pre) {
    const cm = getCodeMirrorInstance(pre);
    if (
      cm &&
      typeof cm.lineCount === "function" &&
      typeof cm.getLine === "function" &&
      typeof cm.addLineClass === "function"
    ) {
      const prevMarks = cmWordMarks.get(cm);
      if (prevMarks) {
        for (const m of prevMarks) {
          try {
            m.clear();
          } catch {
            // Ignore cleared mark.
          }
        }
        cmWordMarks.delete(cm);
      }

      const globalWords = [];
      const lineWords = new Map();
      const count = cm.lineCount();

      for (let i = 0; i < count; i += 1) {
        cm.removeLineClass(i, "wrap", "ap-line-diff-add");
        cm.removeLineClass(i, "wrap", "ap-line-diff-remove");
        cm.removeLineClass(i, "wrap", "ap-line-highlight");

        const text = cm.getLine(i) || "";
        const match = text.match(SHIKI_DIRECTIVE_RE);
        if (!match) continue;
        const directive = match[1];
        if (directive === "++") {
          cm.addLineClass(i, "wrap", "ap-line-diff-add");
        } else if (directive === "--") {
          cm.addLineClass(i, "wrap", "ap-line-diff-remove");
        } else if (directive === "highlight") {
          cm.addLineClass(i, "wrap", "ap-line-highlight");
        } else if (directive.startsWith("word:")) {
          const word = directive.slice(5).split(":")[0];
          const remaining = text.replace(SHIKI_DIRECTIVE_RE, "").trim();
          if (word) {
            if (!remaining) {
              globalWords.push(word);
            } else {
              lineWords.set(i, word);
            }
          }
        }
      }

      if (
        (globalWords.length > 0 || lineWords.size > 0) &&
        typeof cm.markText === "function"
      ) {
        const nextMarks = [];
        for (let i = 0; i < count; i += 1) {
          const text = cm.getLine(i) || "";
          const wordsToMark = [...globalWords];
          if (lineWords.has(i)) {
            wordsToMark.push(lineWords.get(i));
          }
          for (const word of wordsToMark) {
            const re = new RegExp(escapeRegExp(word), "g");
            let m = re.exec(text);
            while (m) {
              if (!text.slice(0, m.index).includes("[!code")) {
                nextMarks.push(
                  cm.markText(
                    { line: i, ch: m.index },
                    { line: i, ch: m.index + m[0].length },
                    { className: "ap-word-highlight" }
                  )
                );
              }
              m = re.exec(text);
            }
          }
        }
        cmWordMarks.set(cm, nextMarks);
      }
      return;
    }

    // Fallback for static Live-mode DOM (e.g. non-interactive CodeMirror snapshot)
    const cmLines = pre.querySelectorAll(
      ".CodeMirror-code pre.CodeMirror-line"
    );
    for (const lineEl of cmLines) {
      const text = cleanCodeMirrorText(lineEl.textContent);
      lineEl.classList.remove(
        "ap-line-diff-add",
        "ap-line-diff-remove",
        "ap-line-highlight"
      );
      const match = text.match(SHIKI_DIRECTIVE_RE);
      if (!match) continue;
      const directive = match[1];
      if (directive === "++") {
        lineEl.classList.add("ap-line-diff-add");
      } else if (directive === "--") {
        lineEl.classList.add("ap-line-diff-remove");
      } else if (directive === "highlight") {
        lineEl.classList.add("ap-line-highlight");
      }
    }
  }

  function applyShikiNotationsExport(pre) {
    if (pre.dataset.apShikiDone === "true") return;
    pre.dataset.apShikiDone = "true";

    let lineEls = Array.from(
      pre.querySelectorAll(".CodeMirror-code pre.CodeMirror-line")
    );

    if (lineEls.length === 0) {
      const code = pre.querySelector(":scope > code");
      if (!code) return;

      const existingLines = code.querySelectorAll(
        ":scope > .ap-code-line, :scope > .line"
      );
      if (existingLines.length > 0) {
        lineEls = Array.from(existingLines);
      } else {
        const raw = (code.textContent || "").replace(/\r\n?/g, "\n");
        if (!SHIKI_DIRECTIVE_RE.test(raw) && !raw.includes("[!code")) return;
        const normalized = raw.endsWith("\n") ? raw.slice(0, -1) : raw;
        const lines = normalized.split("\n");
        const frag = document.createDocumentFragment();
        const created = [];
        for (const lineText of lines) {
          const span = document.createElement("span");
          span.className = "ap-code-line";
          span.textContent = lineText || " ";
          frag.appendChild(span);
          created.push(span);
        }
        code.replaceChildren(frag);
        lineEls = created;
      }
    }

    const globalWords = [];
    const inlineWords = [];
    const linesToRemove = [];

    for (const lineEl of lineEls) {
      const text = cleanCodeMirrorText(lineEl.textContent);
      const match = text.match(SHIKI_DIRECTIVE_RE);
      if (!match) continue;

      const directive = match[1];
      const remainder = text.replace(SHIKI_DIRECTIVE_RE, "").trim();

      if (directive === "++") {
        lineEl.classList.add("ap-line-diff-add");
        stripTrailingDirectiveFromLineEl(lineEl);
      } else if (directive === "--") {
        lineEl.classList.add("ap-line-diff-remove");
        stripTrailingDirectiveFromLineEl(lineEl);
      } else if (directive === "highlight") {
        lineEl.classList.add("ap-line-highlight");
        stripTrailingDirectiveFromLineEl(lineEl);
      } else if (directive.startsWith("word:")) {
        const word = directive.slice(5).split(":")[0];
        if (word) {
          if (!remainder) {
            globalWords.push(word);
            linesToRemove.push(lineEl);
          } else {
            stripTrailingDirectiveFromLineEl(lineEl);
            inlineWords.push({ lineEl, word });
          }
        }
      }
    }

    for (const el of linesToRemove) {
      el.remove();
    }

    const activeLines = lineEls.filter(el => el.isConnected);
    for (const word of globalWords) {
      for (const lineEl of activeLines) {
        wrapWordInElement(lineEl, word);
      }
    }
    for (const { lineEl, word } of inlineWords) {
      wrapWordInElement(lineEl, word);
    }
  }

  function createCopyButton() {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ap-code-copy";
    btn.setAttribute("data-ap-code-copy", "");
    btn.setAttribute("aria-label", t().copyCodeAria);
    setUiLabel(btn, t().copyCode);
    return markNonEditable(btn);
  }

  function createFileBadge(fileName) {
    const badge = document.createElement("span");
    badge.className = "ap-code-file-badge";
    badge.setAttribute("data-ap-file-badge", "");
    setUiLabel(badge, fileName);
    return markNonEditable(badge);
  }

  function getCodeToggleAria(lang, lineCount, collapsed) {
    return t().codeToggleAria(lang, lineCount, collapsed);
  }

  function setCodeCollapsedState(host, collapsed, options) {
    const toggleBtn = host.querySelector(
      ":scope > .ap-code-chrome [data-ap-code-toggle]"
    );
    const labelEl = toggleBtn
      ? toggleBtn.querySelector("[data-ap-code-label]")
      : null;
    const body = host.querySelector(":scope > .ap-code-body");

    if (!(toggleBtn instanceof HTMLButtonElement)) return;
    const isCurrentlyCollapsed = host.dataset.apCodeState === "collapsed";
    if (isCurrentlyCollapsed === collapsed) return;

    const lang = host.dataset.apCodeLang || "code";
    const lineCount = host.dataset.apCodeLines || "";
    const immediate =
      !body ||
      (options && options.immediate === true) ||
      prefersReducedMotion();

    clearPendingAnimation(host);
    const nextToken = (animationTokens.get(host) || 0) + 1;
    animationTokens.set(host, nextToken);

    if (mode === "live") {
      if (collapsed) {
        releaseSelectionInside(host);
        blockCollapsedAt.set(host, performance.now());
      } else {
        blockCollapsedAt.delete(host);
      }
      blockFocusState.set(host, isCodeBlockFocused(host));
    }

    const prevApplying = isApplying;
    isApplying = true;
    try {
      if (!immediate) {
        host.dataset.apCodeAnimating = "true";
      } else {
        delete host.dataset.apCodeAnimating;
      }

      host.dataset.apCodeState = collapsed ? "collapsed" : "expanded";
      host.classList.toggle("ap-code-collapsed", collapsed);
      toggleBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      toggleBtn.setAttribute(
        "aria-label",
        getCodeToggleAria(lang, lineCount, collapsed)
      );
      if (labelEl) {
        setUiLabel(labelEl, collapsed ? t().expand : t().collapse);
      }

      if (body instanceof HTMLElement) {
        if (collapsed) {
          body.setAttribute("inert", "");
          body.setAttribute("aria-hidden", "true");
        } else {
          body.removeAttribute("inert");
          body.removeAttribute("aria-hidden");
        }
      }
    } finally {
      isApplying = prevApplying;
    }

    if (immediate || !(body instanceof HTMLElement)) return;

    function finish() {
      if (animationTokens.get(host) !== nextToken) return;
      clearPendingAnimation(host);
      delete host.dataset.apCodeAnimating;
    }

    function onEnd(event) {
      if (
        event.target !== body ||
        event.propertyName !== "grid-template-rows"
      ) {
        return;
      }
      finish();
    }

    body.addEventListener("transitionend", onEnd);
    const timerId = window.setTimeout(finish, ANIMATION_FALLBACK_MS);
    activeAnimations.set(host, { timerId, body, onEnd });
  }

  function buildCodeChrome(lang, fileName, lineCount, previewText, bodyId) {
    const chrome = markNonEditable(document.createElement("div"));
    chrome.className = "ap-code-chrome";

    const bar = markNonEditable(document.createElement("div"));
    bar.className = "ap-code-bar";
    bar.setAttribute("data-ap-code-bar", "");
    bar.setAttribute("role", "button");
    bar.setAttribute("tabindex", "0");
    bar.setAttribute("aria-label", getCodeToggleAria(lang, lineCount, true));

    const langEl = document.createElement("span");
    langEl.className = "ap-code-lang";
    setUiLabel(langEl, lang);
    bar.appendChild(langEl);

    const fileEl = document.createElement("span");
    fileEl.className = "ap-code-file";
    fileEl.hidden = !fileName;
    const fileTextEl = document.createElement("span");
    fileTextEl.className = "ap-code-file-text";
    setUiLabel(fileTextEl, fileName);
    fileEl.appendChild(fileTextEl);
    bar.appendChild(fileEl);

    const linesEl = document.createElement("span");
    linesEl.className = "ap-code-lines";
    setUiLabel(linesEl, t().linesCount(lineCount));
    bar.appendChild(linesEl);

    const previewEl = document.createElement("span");
    previewEl.className = "ap-code-preview";
    setUiLabel(previewEl, previewText);
    bar.appendChild(previewEl);

    const actions = markNonEditable(document.createElement("div"));
    actions.className = "ap-code-actions";

    const toggleBtn = markNonEditable(document.createElement("button"));
    toggleBtn.type = "button";
    toggleBtn.className = "ap-code-toggle";
    toggleBtn.setAttribute("data-ap-code-toggle", "");
    toggleBtn.setAttribute("aria-expanded", "true");
    if (bodyId) {
      toggleBtn.setAttribute("aria-controls", bodyId);
    }
    toggleBtn.setAttribute(
      "aria-label",
      getCodeToggleAria(lang, lineCount, false)
    );

    const labelSpan = document.createElement("span");
    labelSpan.setAttribute("data-ap-code-label", "");
    setUiLabel(labelSpan, t().collapse);

    toggleBtn.appendChild(createChevronSvg("ap-code-chevron"));
    toggleBtn.appendChild(labelSpan);

    actions.appendChild(toggleBtn);
    actions.appendChild(createCopyButton());

    chrome.appendChild(bar);
    chrome.appendChild(actions);
    return chrome;
  }

  function isEligibleCodePre(pre) {
    if (!(pre instanceof HTMLElement)) return false;
    if (
      pre.classList.contains("md-meta-block") ||
      pre.classList.contains("md-diagram") ||
      pre.classList.contains("md-math-block") ||
      pre.classList.contains("markdown-alert-ascii-table") ||
      pre.classList.contains("CodeMirror-line")
    ) {
      return false;
    }
    if (
      pre.closest(".markdown-alert-ascii-table, .md-diagram, .md-math-block")
    ) {
      return false;
    }
    if (pre.classList.contains("md-fences")) return true;
    return Boolean(pre.querySelector(":scope > code"));
  }

  function enhanceCodeBlockLive(pre) {
    const meta = parseFenceMeta(pre);
    if (meta.fileName) {
      ensureLiveCodeMirrorMode(pre, meta.baseLang);
    }
    applyShikiNotationsLive(pre);

    const lines = extractCodeLines(pre);
    const lineCount = lines.length;
    const previewText = extractFirstMeaningfulLine(lines);
    const shouldCollapse = lineCount >= CODE_MIN_LINES;

    pre.classList.add("ap-code-live");
    pre.dataset.apCodeBound = "true";
    pre.dataset.apCodeLang = meta.baseLang;
    pre.dataset.apCodeLines = String(lineCount);

    // Sync filename badge
    const existingBadge = pre.querySelector(":scope > [data-ap-file-badge]");
    if (meta.fileName) {
      pre.dataset.apCodeHasFile = "true";
      if (existingBadge) {
        if (getUiLabel(existingBadge) !== meta.fileName) {
          setUiLabel(existingBadge, meta.fileName);
        }
      } else {
        pre.appendChild(createFileBadge(meta.fileName));
      }
    } else {
      delete pre.dataset.apCodeHasFile;
      if (existingBadge) existingBadge.remove();
    }

    const existingChrome = pre.querySelector(":scope > .ap-code-chrome");
    const existingCopyOnly = pre.querySelector(":scope > [data-ap-code-copy]");

    if (shouldCollapse) {
      delete pre.dataset.apCodeCopyOnly;
      if (existingCopyOnly) existingCopyOnly.remove();

      if (!existingChrome) {
        pre.dataset.apCodeState = "expanded";
        pre.appendChild(
          buildCodeChrome(
            meta.baseLang,
            meta.fileName,
            lineCount,
            previewText,
            ""
          )
        );
      } else {
        const langEl = existingChrome.querySelector(".ap-code-lang");
        const fileEl = existingChrome.querySelector(".ap-code-file");
        const fileTextEl = existingChrome.querySelector(".ap-code-file-text");
        const linesEl = existingChrome.querySelector(".ap-code-lines");
        const previewEl = existingChrome.querySelector(".ap-code-preview");
        if (langEl) setUiLabel(langEl, meta.baseLang);
        if (fileEl instanceof HTMLElement) {
          fileEl.hidden = !meta.fileName;
        }
        if (fileTextEl) setUiLabel(fileTextEl, meta.fileName);
        if (linesEl) setUiLabel(linesEl, t().linesCount(lineCount));
        if (previewEl) setUiLabel(previewEl, previewText);
      }

      // Auto-expand only on a genuine unfocused -> focused transition
      const focusedNow = isCodeBlockFocused(pre);
      const wasFocused = blockFocusState.get(pre) === true;
      blockFocusState.set(pre, focusedNow);

      const collapsedTs = blockCollapsedAt.get(pre) || 0;
      const inGraceWindow =
        collapsedTs > 0 &&
        performance.now() - collapsedTs < COLLAPSE_FOCUS_GRACE_MS;

      if (
        pre.dataset.apCodeState === "collapsed" &&
        focusedNow &&
        !wasFocused &&
        !inGraceWindow
      ) {
        setCodeCollapsedState(pre, false, { immediate: true });
      }
    } else {
      if (existingChrome) existingChrome.remove();
      pre.classList.remove("ap-code-collapsed");
      delete pre.dataset.apCodeState;
      pre.dataset.apCodeCopyOnly = "true";
      if (!existingCopyOnly) {
        pre.appendChild(createCopyButton());
      }
    }
  }

  function enhanceCodeBlockExport(pre) {
    if (pre.dataset.apCodeBound === "true") return;

    const meta = parseFenceMeta(pre);
    applyShikiNotationsExport(pre);

    const lines = extractCodeLines(pre);
    const lineCount = lines.length;
    const previewText = extractFirstMeaningfulLine(lines);
    const shouldCollapse = lineCount >= CODE_MIN_LINES;

    const wrapper = document.createElement("div");
    if (pre.parentNode) {
      pre.parentNode.insertBefore(wrapper, pre);
    }

    pre.dataset.apCodeBound = "true";
    wrapper.dataset.apCodeBound = "true";
    wrapper.dataset.apCodeLang = meta.baseLang;
    wrapper.dataset.apCodeLines = String(lineCount);

    if (meta.fileName) {
      wrapper.dataset.apCodeHasFile = "true";
      wrapper.appendChild(createFileBadge(meta.fileName));
    }

    if (shouldCollapse) {
      const bodyId = nextId("ap-code-body");
      const body = document.createElement("div");
      body.id = bodyId;
      body.className = "ap-code-body";

      const bodyInner = document.createElement("div");
      bodyInner.className = "ap-code-body-inner";
      bodyInner.appendChild(pre);
      body.appendChild(bodyInner);

      wrapper.className = "ap-code-wrapper";
      wrapper.dataset.apCodeState = "expanded";
      wrapper.appendChild(
        buildCodeChrome(
          meta.baseLang,
          meta.fileName,
          lineCount,
          previewText,
          bodyId
        )
      );
      wrapper.appendChild(body);
    } else {
      wrapper.className = "ap-code-copy-only-wrapper";
      wrapper.appendChild(createCopyButton());
      wrapper.appendChild(pre);
    }
  }

  function enhanceAllCodeBlocks(root) {
    const pres = Array.from(root.querySelectorAll("pre"));
    for (const pre of pres) {
      if (!isEligibleCodePre(pre)) continue;
      if (mode === "live") {
        enhanceCodeBlockLive(pre);
      } else {
        enhanceCodeBlockExport(pre);
      }
    }
  }

  function markCodeCopied(host, button) {
    const prevTimer = copiedTimers.get(host);
    if (prevTimer) {
      window.clearTimeout(prevTimer.holdId);
      window.clearTimeout(prevTimer.labelId);
    }
    host.dataset.apCodeCopied = "true";
    setUiLabel(button, t().copiedCode);

    const labelId = window.setTimeout(() => {
      setUiLabel(button, t().copyCode);
    }, COPY_FEEDBACK_MS);

    const holdId = window.setTimeout(() => {
      copiedTimers.delete(host);
      delete host.dataset.apCodeCopied;
    }, COPY_HOLD_MS);

    copiedTimers.set(host, { holdId, labelId });
  }

  /* ------------------------------------------------------------------------
     2. Inline-Subtitle Alert Bridge, ASCII Table & Quote/Alert Collapse
     ------------------------------------------------------------------------ */

  function getParagraphPlainTextWithBreaks(el) {
    const parts = [];
    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.nodeValue) parts.push(node.nodeValue);
        return;
      }
      if (!(node instanceof Element)) return;
      if (node.tagName === "BR") {
        parts.push("\n");
        return;
      }
      for (const child of node.childNodes) {
        walk(child);
      }
    }
    walk(el);
    return parts.join("");
  }

  function isBoxDrawingAsciiTable(text) {
    const lines = text.split(/\r?\n/u).filter(line => line.trim());
    if (lines.length < 3) return false;
    const count = lines.filter(line => BOX_DRAWING_RE.test(line)).length;
    return count >= 3;
  }

  function findFirstTextNode(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (node.nodeValue && node.nodeValue.length > 0) {
        return node;
      }
      node = walker.nextNode();
    }
    return null;
  }

  function enhanceAlertBridge(root) {
    const blockquotes = Array.from(root.querySelectorAll("blockquote"));
    for (const bq of blockquotes) {
      if (bq.classList.contains("md-alert")) continue;

      const firstP = Array.from(bq.children).find(
        child =>
          child.tagName === "P" &&
          !child.classList.contains("markdown-alert-title") &&
          !child.hasAttribute("data-ap-ui")
      );

      if (mode === "live") {
        const firstText = firstP ? (firstP.textContent || "").trimStart() : "";
        const match = firstText.match(ALERT_MARKER_RE);
        const existingTitle = bq.querySelector(":scope > .ap-alert-live-title");

        if (match) {
          const kind = match[1].toLowerCase();
          const title = ALERT_TITLES[kind];
          bq.dataset.apAlert = kind;
          bq.classList.add("markdown-alert", `markdown-alert-${kind}`);
          if (existingTitle) {
            setUiLabel(existingTitle, title);
          } else {
            const titleEl = markNonEditable(document.createElement("p"));
            titleEl.className = "markdown-alert-title ap-alert-live-title";
            setUiLabel(titleEl, title);
            bq.insertBefore(titleEl, bq.firstChild);
          }
        } else if (bq.dataset.apAlert) {
          const oldKind = bq.dataset.apAlert;
          delete bq.dataset.apAlert;
          bq.classList.remove("markdown-alert", `markdown-alert-${oldKind}`);
          if (existingTitle) existingTitle.remove();
        }
      } else {
        if (bq.dataset.apAlert || bq.classList.contains("markdown-alert")) {
          continue;
        }
        if (!firstP) continue;
        const firstTextNode = findFirstTextNode(firstP);
        if (!firstTextNode) continue;

        const match = (firstTextNode.nodeValue || "").match(ALERT_MARKER_RE);
        if (!match) continue;

        const kind = match[1].toLowerCase();
        const title = ALERT_TITLES[kind];

        firstTextNode.nodeValue = (firstTextNode.nodeValue || "")
          .slice(match[0].length)
          .replace(/^\r?\n/, "")
          .replace(/^[\t ]+/, "");

        while (firstP.firstChild) {
          const first = firstP.firstChild;
          if (
            (first.nodeType === Node.TEXT_NODE &&
              /^\s*$/.test(first.nodeValue || "")) ||
            (first instanceof Element && first.tagName === "BR")
          ) {
            first.remove();
          } else {
            break;
          }
        }

        if (
          !(firstP.textContent || "").trim() &&
          !firstP.querySelector("img, code, svg")
        ) {
          firstP.remove();
        }

        const alertDiv = document.createElement("div");
        for (const cls of bq.classList) {
          alertDiv.classList.add(cls);
        }
        alertDiv.classList.add("markdown-alert", `markdown-alert-${kind}`);
        alertDiv.dataset.apAlert = kind;
        alertDiv.dataset.alert = kind;

        const titleEl = document.createElement("p");
        titleEl.className = "markdown-alert-title";
        titleEl.textContent = title;
        alertDiv.appendChild(titleEl);

        while (bq.firstChild) {
          alertDiv.appendChild(bq.firstChild);
        }
        bq.replaceWith(alertDiv);
      }
    }

    // Preserve box-drawing ASCII tables inside any alert
    const alerts = Array.from(
      root.querySelectorAll(".md-alert, .markdown-alert, [data-ap-alert]")
    );
    for (const alertEl of alerts) {
      const paragraphs = Array.from(alertEl.querySelectorAll(":scope > p"));
      for (const p of paragraphs) {
        if (
          p.classList.contains("markdown-alert-title") ||
          p.classList.contains("md-alert-text") ||
          p.hasAttribute("data-ap-ui")
        ) {
          continue;
        }
        const text = getParagraphPlainTextWithBreaks(p).trimEnd();
        if (!isBoxDrawingAsciiTable(text)) continue;

        if (mode === "live") {
          p.classList.add("markdown-alert-ascii-table");
          p.dataset.apAsciiTable = "true";
        } else {
          const pre = document.createElement("pre");
          pre.className = "markdown-alert-ascii-table";
          const code = document.createElement("code");
          code.textContent = text;
          pre.appendChild(code);
          p.replaceWith(pre);
        }
      }
    }
  }

  function isMeaningfulNode(node) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      return !node.hasAttribute("data-ap-ui");
    }
    if (node.nodeType === Node.TEXT_NODE) {
      return Boolean(node.nodeValue && node.nodeValue.trim());
    }
    return false;
  }

  function hasRichBlockContent(bodyNodes) {
    for (const node of bodyNodes) {
      if (!(node instanceof Element)) continue;
      if (
        isTableContainerElement(node) ||
        node.matches(
          "table, pre, img, blockquote, .md-alert, .markdown-alert"
        ) ||
        node.querySelector(
          "table, figure.md-table-fig, figure.table-figure, .ap-table-wrapper, .table-wrapper, pre, img, blockquote, .md-alert, .markdown-alert"
        )
      ) {
        return true;
      }
    }
    return false;
  }

  function resolveQuoteLineHeight(block, bodyNodes) {
    const sample =
      bodyNodes.find(
        n => n instanceof HTMLElement && /^(P|LI|DIV|SPAN)$/i.test(n.tagName)
      ) ||
      bodyNodes.find(n => n instanceof HTMLElement) ||
      block;
    const style = getComputedStyle(sample);
    const lh = Number.parseFloat(style.lineHeight);
    if (Number.isFinite(lh) && lh > 0) return lh;
    const fs = Number.parseFloat(style.fontSize);
    return Number.isFinite(fs) && fs > 0 ? fs * 1.65 : 26;
  }

  function measureBodyContentHeight(bodyNodes) {
    let minTop = Infinity;
    let maxBottom = -Infinity;
    for (const node of bodyNodes) {
      if (node instanceof Element) {
        const rect = node.getBoundingClientRect();
        if (rect.height > 0 || rect.width > 0) {
          if (rect.top < minTop) minTop = rect.top;
          if (rect.bottom > maxBottom) maxBottom = rect.bottom;
        }
      } else if (
        node.nodeType === Node.TEXT_NODE &&
        node.nodeValue &&
        node.nodeValue.trim()
      ) {
        const range = document.createRange();
        range.selectNodeContents(node);
        const rect = range.getBoundingClientRect();
        if (rect.height > 0 || rect.width > 0) {
          if (rect.top < minTop) minTop = rect.top;
          if (rect.bottom > maxBottom) maxBottom = rect.bottom;
        }
      }
    }
    if (!Number.isFinite(minTop) || !Number.isFinite(maxBottom)) return 0;
    return Math.max(0, maxBottom - minTop);
  }

  function isSingleCodeOrTableNode(node) {
    if (!(node instanceof Element)) return false;
    if (node.tagName === "PRE") {
      return !node.classList.contains("markdown-alert-ascii-table");
    }
    if (
      node.classList.contains("ap-code-wrapper") ||
      node.classList.contains("ap-code-copy-only-wrapper") ||
      isTableContainerElement(node)
    ) {
      return true;
    }
    if (node.tagName === "TABLE" && !isTyporaUiTable(node)) return true;
    return false;
  }

  function shouldEnhanceQuoteBlock(block, bodyNodes, isAlert) {
    const meaningful = bodyNodes.filter(isMeaningfulNode);
    if (meaningful.length === 0) return false;
    if (
      !isAlert &&
      meaningful.length === 1 &&
      isSingleCodeOrTableNode(meaningful[0])
    ) {
      return false;
    }
    if (hasRichBlockContent(meaningful)) return true;
    const height = measureBodyContentHeight(meaningful);
    if (height <= 0) return false;
    const lineHeight = resolveQuoteLineHeight(block, meaningful);
    return height > lineHeight * (QUOTE_MIN_LINES + QUOTE_LINE_TOLERANCE);
  }

  function collectReadableQuoteText(node, parts) {
    collectReadableText(node, parts);
  }

  function extractQuotePreview(bodyNodes, isAlert) {
    const parts = [];
    for (const node of bodyNodes) {
      collectReadableQuoteText(node, parts);
    }
    const normalized = parts
      .join("")
      .replace(ALERT_MARKER_RE, "")
      .replace(/\s+/g, " ")
      .trim();
    if (normalized) {
      return truncateChars(normalized, QUOTE_PREVIEW_MAX_CHARS);
    }

    const hasMatch = selector =>
      bodyNodes.some(
        n =>
          n instanceof Element &&
          (n.matches(selector) || Boolean(n.querySelector(selector)))
      );

    if (hasMatch("img")) {
      return isAlert ? t().quoteAlertImagePreview : t().quoteImagePreview;
    }
    if (hasMatch("pre")) {
      return isAlert ? t().quoteAlertCodePreview : t().quoteCodePreview;
    }
    if (hasMatch("table, .markdown-alert-ascii-table")) {
      return isAlert ? t().quoteAlertTablePreview : t().quoteTablePreview;
    }
    return isAlert ? "" : t().quoteCollapsedFallback;
  }

  function getQuoteAriaLabel(block, collapsed) {
    const alertTitle = block.getAttribute("data-ap-quote-title");
    return t().quoteAria(alertTitle, collapsed);
  }

  function setQuoteCollapsedState(block, collapsed, options) {
    const toggleBtn = block.querySelector(":scope > [data-ap-quote-toggle]");
    const labelEl = toggleBtn
      ? toggleBtn.querySelector("[data-ap-quote-label]")
      : null;
    const bodyWrap = block.querySelector(":scope > [data-ap-quote-body]");

    if (!(toggleBtn instanceof HTMLButtonElement)) return;
    const isCurrentlyCollapsed = block.dataset.apQuoteState === "collapsed";
    if (isCurrentlyCollapsed === collapsed) return;

    clearPendingAnimation(block);
    const nextToken = (animationTokens.get(block) || 0) + 1;
    animationTokens.set(block, nextToken);

    const immediate =
      !bodyWrap ||
      (options && options.immediate === true) ||
      prefersReducedMotion();

    if (mode === "live") {
      if (collapsed) {
        releaseSelectionInside(block);
        blockCollapsedAt.set(block, performance.now());
      } else {
        blockCollapsedAt.delete(block);
      }
      blockFocusState.set(block, isQuoteBlockFocused(block));
    }

    const prevApplying = isApplying;
    isApplying = true;
    try {
      if (!immediate) {
        block.dataset.apQuoteAnimating = "true";
      } else {
        delete block.dataset.apQuoteAnimating;
      }

      block.dataset.apQuoteState = collapsed ? "collapsed" : "expanded";
      block.classList.toggle("ap-quote-collapsed", collapsed);
      toggleBtn.setAttribute("aria-expanded", collapsed ? "false" : "true");
      toggleBtn.setAttribute("aria-label", getQuoteAriaLabel(block, collapsed));
      if (labelEl) {
        setUiLabel(labelEl, collapsed ? t().expand : t().collapse);
      }

      if (bodyWrap instanceof HTMLElement) {
        if (collapsed) {
          bodyWrap.setAttribute("inert", "");
          bodyWrap.setAttribute("aria-hidden", "true");
        } else {
          bodyWrap.removeAttribute("inert");
          bodyWrap.removeAttribute("aria-hidden");
        }
      }
    } finally {
      isApplying = prevApplying;
    }

    if (immediate || !(bodyWrap instanceof HTMLElement)) return;

    function finish() {
      if (animationTokens.get(block) !== nextToken) return;
      clearPendingAnimation(block);
      delete block.dataset.apQuoteAnimating;
    }

    function onEnd(event) {
      if (
        event.target !== bodyWrap ||
        event.propertyName !== "grid-template-rows"
      ) {
        return;
      }
      finish();
    }

    bodyWrap.addEventListener("transitionend", onEnd);
    const timerId = window.setTimeout(finish, ANIMATION_FALLBACK_MS);
    activeAnimations.set(block, { timerId, body: bodyWrap, onEnd });
  }

  function enhanceQuoteBlock(block) {
    if (block.dataset.apQuoteBound === "true") {
      if (mode === "live") {
        const focusedNow = isQuoteBlockFocused(block);
        const wasFocused = blockFocusState.get(block) === true;
        blockFocusState.set(block, focusedNow);

        const collapsedTs = blockCollapsedAt.get(block) || 0;
        const inGraceWindow =
          collapsedTs > 0 &&
          performance.now() - collapsedTs < COLLAPSE_FOCUS_GRACE_MS;

        if (
          block.dataset.apQuoteState === "collapsed" &&
          focusedNow &&
          !wasFocused &&
          !inGraceWindow
        ) {
          setQuoteCollapsedState(block, false, { immediate: true });
        }
      }
      return;
    }

    const isAlert = Boolean(
      block.classList.contains("md-alert") ||
      block.classList.contains("markdown-alert") ||
      block.hasAttribute("data-ap-alert")
    );

    const titleEl = isAlert
      ? Array.from(block.children).find(
          child =>
            child.classList.contains("markdown-alert-title") ||
            child.classList.contains("md-alert-text")
        ) || null
      : null;

    const bodyNodes = Array.from(block.childNodes).filter(
      node =>
        node !== titleEl &&
        !(node instanceof Element && node.hasAttribute("data-ap-ui"))
    );

    if (!shouldEnhanceQuoteBlock(block, bodyNodes, isAlert)) return;

    const alertTitleText = titleEl
      ? getUiLabel(titleEl).trim()
      : isAlert && block.dataset.apAlert
        ? ALERT_TITLES[block.dataset.apAlert] || "Note"
        : "";

    const previewText = extractQuotePreview(bodyNodes, isAlert);

    const bar = markNonEditable(document.createElement("div"));
    bar.className = "ap-quote-bar";
    bar.setAttribute("data-ap-quote-bar", "");

    if (mode === "export" && titleEl) {
      bar.appendChild(titleEl);
    } else if (isAlert) {
      const alertTitleSpan = document.createElement("span");
      alertTitleSpan.className = "ap-quote-alert-title";
      setUiLabel(alertTitleSpan, alertTitleText || t().alertFallbackTitle);
      bar.appendChild(alertTitleSpan);
    } else {
      const tag = document.createElement("span");
      tag.className = "ap-quote-tag";
      tag.setAttribute("aria-hidden", "true");
      setUiLabel(tag, t().quoteTag);
      bar.appendChild(tag);
    }

    const preview = document.createElement("span");
    preview.className = "ap-quote-preview";
    preview.setAttribute("aria-hidden", "true");
    setUiLabel(preview, previewText);
    bar.appendChild(preview);

    const toggleBtn = markNonEditable(document.createElement("button"));
    toggleBtn.type = "button";
    toggleBtn.className = "ap-quote-toggle";
    toggleBtn.setAttribute("data-ap-quote-toggle", "");
    toggleBtn.setAttribute("aria-expanded", "true");

    if (alertTitleText) {
      block.setAttribute("data-ap-quote-title", alertTitleText);
    }
    toggleBtn.setAttribute("aria-label", getQuoteAriaLabel(block, false));

    const labelSpan = document.createElement("span");
    labelSpan.setAttribute("data-ap-quote-label", "");
    setUiLabel(labelSpan, t().collapse);

    toggleBtn.appendChild(createChevronSvg("ap-quote-chevron"));
    toggleBtn.appendChild(labelSpan);

    block.classList.add("ap-quote-block");
    block.dataset.apQuoteBound = "true";
    block.dataset.apQuoteKind = isAlert ? "alert" : "quote";
    block.dataset.apQuoteState = "expanded";

    if (mode === "live") {
      block.classList.add("ap-quote-live");
      block.insertBefore(toggleBtn, block.firstChild);
      block.insertBefore(bar, block.firstChild);
      blockFocusState.set(block, isQuoteBlockFocused(block));
    } else {
      const bodyId = nextId("ap-quote-body");
      toggleBtn.setAttribute("aria-controls", bodyId);

      const bodyWrap = document.createElement("div");
      bodyWrap.id = bodyId;
      bodyWrap.className = "ap-quote-body-wrap";
      bodyWrap.setAttribute("data-ap-quote-body", "");

      const bodyInner = document.createElement("div");
      bodyInner.className = "ap-quote-body-inner";
      for (const node of bodyNodes) {
        bodyInner.appendChild(node);
      }
      bodyWrap.appendChild(bodyInner);

      block.appendChild(bar);
      block.appendChild(toggleBtn);
      block.appendChild(bodyWrap);
    }
  }

  function enhanceAllQuotes(root) {
    const candidates = Array.from(
      root.querySelectorAll(
        "blockquote, .md-alert, .markdown-alert, [data-ap-alert]"
      )
    ).reverse();

    for (const el of candidates) {
      if (!(el instanceof HTMLElement)) continue;
      enhanceQuoteBlock(el);
    }
  }

  function expandHashTargetAncestors() {
    if (!rootEl) return;
    const rawHash = window.location.hash;
    if (!rawHash || rawHash.length < 2) return;
    let targetId = rawHash.slice(1);
    try {
      targetId = decodeURIComponent(targetId);
    } catch {
      // Keep raw hash fragment.
    }
    const target = document.getElementById(targetId);
    if (!(target instanceof HTMLElement) || !rootEl.contains(target)) return;

    let collapsed = target.closest(
      '[data-ap-quote-bound][data-ap-quote-state="collapsed"]'
    );
    while (collapsed instanceof HTMLElement && rootEl.contains(collapsed)) {
      setQuoteCollapsedState(collapsed, false, { immediate: true });
      collapsed = collapsed.parentElement
        ? collapsed.parentElement.closest(
            '[data-ap-quote-bound][data-ap-quote-state="collapsed"]'
          )
        : null;
    }
  }

  /* ------------------------------------------------------------------------
     3. Image Lightbox (#ap-image-lightbox, 1:1 with ImageLightbox.astro)
     ------------------------------------------------------------------------ */

  function isZoomableImage(img) {
    if (!(img instanceof HTMLImageElement)) return false;
    if (!rootEl || !rootEl.contains(img)) return false;
    if (img.closest("a, [data-ap-ui], .md-alert-text-icon")) return false;
    const noZoom = img.closest("[data-no-zoom]");
    if (noZoom && noZoom.getAttribute("data-no-zoom") !== "false") return false;
    const rawSrc = img.getAttribute("src") || "";
    if (rawSrc.endsWith("#no-zoom")) return false;
    return Boolean(img.currentSrc || rawSrc || img.src);
  }

  function extractCleanCaption(img) {
    const rawAlt = (img.getAttribute("alt") || "").trim();
    if (rawAlt && !NOISE_ALT_RE.test(rawAlt)) {
      return rawAlt;
    }
    const figure = img.closest("figure");
    const figcaption = figure ? figure.querySelector("figcaption") : null;
    const figText = figcaption ? (figcaption.textContent || "").trim() : "";
    if (figText && !NOISE_ALT_RE.test(figText)) {
      return figText;
    }
    return "";
  }

  function createLightbox(signal) {
    const existing = document.getElementById("ap-image-lightbox");
    if (existing) existing.remove();

    const lightbox = document.createElement("div");
    lightbox.id = "ap-image-lightbox";
    lightbox.setAttribute("role", "dialog");
    lightbox.setAttribute("aria-modal", "true");
    lightbox.setAttribute("aria-label", t().lightboxDialogAria);
    lightbox.dataset.zoomed = "false";
    lightbox.dataset.dragging = "false";
    lightbox.dataset.animating = "false";
    lightbox.dataset.hasCaption = "false";
    lightbox.hidden = true;

    const topbar = document.createElement("div");
    topbar.className = "ap-lightbox-topbar";
    topbar.setAttribute("data-lightbox-backdrop", "");

    const controls = document.createElement("div");
    controls.className = "ap-lightbox-controls";

    const pillGroup = document.createElement("div");
    pillGroup.className = "ap-pill-group";

    const zoomOutBtn = document.createElement("button");
    zoomOutBtn.type = "button";
    zoomOutBtn.className = "ap-pill-icon-btn";
    zoomOutBtn.setAttribute("data-lightbox-zoom-out", "");
    zoomOutBtn.setAttribute("aria-label", t().lightboxZoomOutAria);
    zoomOutBtn.disabled = true;
    zoomOutBtn.appendChild(createSvg("0 0 24 24", ["M5 12h14"]));

    const scalePill = document.createElement("span");
    scalePill.className = "ap-pill-scale";
    scalePill.setAttribute("data-lightbox-scale", "");
    scalePill.setAttribute("aria-live", "polite");
    scalePill.textContent = "100%";

    const zoomInBtn = document.createElement("button");
    zoomInBtn.type = "button";
    zoomInBtn.className = "ap-pill-icon-btn";
    zoomInBtn.setAttribute("data-lightbox-zoom-in", "");
    zoomInBtn.setAttribute("aria-label", t().lightboxZoomInAria);
    zoomInBtn.appendChild(createSvg("0 0 24 24", ["M12 5v14", "M5 12h14"]));

    pillGroup.appendChild(zoomOutBtn);
    pillGroup.appendChild(scalePill);
    pillGroup.appendChild(zoomInBtn);

    const zoomToggleBtn = document.createElement("button");
    zoomToggleBtn.type = "button";
    zoomToggleBtn.className = "ap-pill-action-btn";
    zoomToggleBtn.setAttribute("data-lightbox-zoom-toggle", "");
    zoomToggleBtn.setAttribute("aria-pressed", "false");
    zoomToggleBtn.setAttribute("aria-label", t().lightboxZoom1to1Aria);

    const iconZoomIn = createSvg("0 0 24 24", [
      { tag: "circle", attrs: { cx: "11", cy: "11", r: "7" } },
      "m20 20-3.5-3.5",
      "M11 8v6",
      "M8 11h6",
    ]);
    const iconReset = createSvg(
      "0 0 24 24",
      ["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5"],
      "ap-hidden"
    );
    const zoomLabel = document.createElement("span");
    zoomLabel.textContent = t().lightboxZoom1to1Label;

    zoomToggleBtn.appendChild(iconZoomIn);
    zoomToggleBtn.appendChild(iconReset);
    zoomToggleBtn.appendChild(zoomLabel);

    controls.appendChild(pillGroup);
    controls.appendChild(zoomToggleBtn);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ap-pill-close-btn";
    closeBtn.setAttribute("data-lightbox-close", "");
    closeBtn.setAttribute("aria-label", t().lightboxCloseAria);
    const closeGlyph = document.createElement("span");
    closeGlyph.setAttribute("aria-hidden", "true");
    closeGlyph.textContent = "×";
    closeBtn.appendChild(closeGlyph);

    topbar.appendChild(controls);
    topbar.appendChild(closeBtn);

    const stage = document.createElement("div");
    stage.className = "ap-lightbox-stage";
    stage.setAttribute("data-lightbox-backdrop", "");

    const frame = document.createElement("div");
    frame.className = "ap-lightbox-frame";

    const lightboxImg = document.createElement("img");
    lightboxImg.className = "ap-lightbox-img";
    lightboxImg.alt = "";
    lightboxImg.decoding = "async";
    lightboxImg.draggable = false;

    frame.appendChild(lightboxImg);
    stage.appendChild(frame);

    const captionBar = document.createElement("div");
    captionBar.className = "ap-lightbox-caption-bar";
    captionBar.setAttribute("data-lightbox-backdrop", "");
    captionBar.hidden = true;

    const captionEl = document.createElement("p");
    captionEl.className = "ap-lightbox-caption";
    captionBar.appendChild(captionEl);

    lightbox.appendChild(topbar);
    lightbox.appendChild(stage);
    lightbox.appendChild(captionBar);
    document.body.appendChild(lightbox);

    let isOpen = false;
    let overflowLocked = false;
    let prevOverflow = "";
    let lastFocused = null;
    let sourceNaturalWidth = 0;

    let scale = LIGHTBOX_MIN_SCALE;
    let tx = 0;
    let ty = 0;

    let isDragging = false;
    let dragPointerId = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragOriginTx = 0;
    let dragOriginTy = 0;
    let dragMoved = false;
    let suppressClickUntil = 0;
    let lastClickZoomTime = 0;
    let ignoreNextBackdropClick = false;
    let animateTimerId = 0;

    function lockBodyScroll() {
      if (overflowLocked) return;
      prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      overflowLocked = true;
    }

    function restoreBodyScroll() {
      if (!overflowLocked) return;
      document.body.style.overflow = prevOverflow;
      overflowLocked = false;
    }

    function clearAnimateTimer() {
      if (animateTimerId) {
        window.clearTimeout(animateTimerId);
        animateTimerId = 0;
      }
    }

    function clampPan(nextScale, nextTx, nextTy) {
      if (nextScale <= LIGHTBOX_MIN_SCALE + 0.001) {
        return { tx: 0, ty: 0 };
      }
      const baseW = frame.offsetWidth;
      const baseH = frame.offsetHeight;
      const stageW = stage.clientWidth;
      const stageH = stage.clientHeight;
      if (!baseW || !baseH || !stageW || !stageH) {
        return { tx: nextTx, ty: nextTy };
      }
      const scaledW = baseW * nextScale;
      const scaledH = baseH * nextScale;
      const pad = LIGHTBOX_PAN_PAD_PX;

      const maxTx =
        scaledW > stageW - pad * 2
          ? (scaledW - stageW) / 2 + pad
          : Math.max(0, (stageW - scaledW) / 2 - pad);
      const maxTy =
        scaledH > stageH - pad * 2
          ? (scaledH - stageH) / 2 + pad
          : Math.max(0, (stageH - scaledH) / 2 - pad);

      return {
        tx: clamp(nextTx, -maxTx, maxTx),
        ty: clamp(nextTy, -maxTy, maxTy),
      };
    }

    function updateZoomUI() {
      const isZoomed = scale > LIGHTBOX_MIN_SCALE + 0.001;
      const pct = Math.round(scale * 100);
      lightbox.dataset.zoomed = isZoomed ? "true" : "false";
      scalePill.textContent = `${pct}%`;
      zoomOutBtn.disabled = !isZoomed;
      zoomInBtn.disabled = scale >= LIGHTBOX_MAX_SCALE - 0.001;
      zoomToggleBtn.setAttribute("aria-pressed", isZoomed ? "true" : "false");
      zoomToggleBtn.setAttribute(
        "aria-label",
        isZoomed ? t().lightboxResetAria : t().lightboxZoom1to1Aria
      );
      zoomLabel.textContent = isZoomed
        ? t().lightboxResetLabel
        : t().lightboxZoom1to1Label;
      iconZoomIn.classList.toggle("ap-hidden", isZoomed);
      iconReset.classList.toggle("ap-hidden", !isZoomed);
    }

    function syncLocale() {
      lightbox.setAttribute("aria-label", t().lightboxDialogAria);
      zoomOutBtn.setAttribute("aria-label", t().lightboxZoomOutAria);
      zoomInBtn.setAttribute("aria-label", t().lightboxZoomInAria);
      closeBtn.setAttribute("aria-label", t().lightboxCloseAria);
      updateZoomUI();
    }

    function applyTransform(nextScale, nextTx, nextTy, options) {
      const clamped = clamp(nextScale, LIGHTBOX_MIN_SCALE, LIGHTBOX_MAX_SCALE);
      const snapped =
        clamped <= LIGHTBOX_MIN_SCALE + 0.001 ? LIGHTBOX_MIN_SCALE : clamped;
      const clampedPan = clampPan(snapped, nextTx, nextTy);

      scale = snapped;
      tx = clampedPan.tx;
      ty = clampedPan.ty;

      const animate = Boolean(options && options.animate) && !isDragging;
      clearAnimateTimer();
      lightbox.dataset.animating = animate ? "true" : "false";
      if (animate) {
        animateTimerId = window.setTimeout(() => {
          lightbox.dataset.animating = "false";
          animateTimerId = 0;
        }, 180);
      }

      frame.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
      updateZoomUI();
    }

    function resetTransform(options) {
      applyTransform(LIGHTBOX_MIN_SCALE, 0, 0, options);
    }

    function zoomAt(nextScale, clientX, clientY, options) {
      const targetScale = clamp(
        nextScale,
        LIGHTBOX_MIN_SCALE,
        LIGHTBOX_MAX_SCALE
      );
      if (targetScale <= LIGHTBOX_MIN_SCALE + 0.001) {
        resetTransform(options);
        return;
      }

      const rect = frame.getBoundingClientRect();
      const cx = rect.left + rect.width / 2 - tx;
      const cy = rect.top + rect.height / 2 - ty;
      const anchorX = typeof clientX === "number" ? clientX : cx;
      const anchorY = typeof clientY === "number" ? clientY : cy;
      const dx = anchorX - cx;
      const dy = anchorY - cy;
      const ratio = targetScale / scale;

      applyTransform(
        targetScale,
        dx - ratio * (dx - tx),
        dy - ratio * (dy - ty),
        options
      );
    }

    function getTargetToggleScale() {
      const fitWidth = lightboxImg.offsetWidth || 0;
      const naturalWidth = lightboxImg.naturalWidth || sourceNaturalWidth || 0;
      const nativeScale =
        fitWidth > 0 && naturalWidth > 0 ? naturalWidth / fitWidth : 1.75;
      return clamp(Math.max(1.75, nativeScale), 1.75, LIGHTBOX_MAX_SCALE);
    }

    function stopDrag() {
      if (!isDragging) return;
      const activeId = dragPointerId;
      isDragging = false;
      dragPointerId = null;
      lightbox.dataset.dragging = "false";
      if (activeId !== null) {
        try {
          if (frame.hasPointerCapture(activeId)) {
            frame.releasePointerCapture(activeId);
          }
        } catch {
          // Ignore synthetic pointer capture error.
        }
      }
    }

    function open(img) {
      const src = img.currentSrc || img.getAttribute("src") || img.src;
      if (!src) return;

      lastFocused =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : img;
      sourceNaturalWidth = img.naturalWidth || 0;

      const caption = extractCleanCaption(img);
      lightboxImg.src = src;
      lightboxImg.alt = caption || img.alt || "";

      if (caption) {
        captionEl.textContent = caption;
        captionBar.hidden = false;
        lightbox.dataset.hasCaption = "true";
      } else {
        captionEl.textContent = "";
        captionBar.hidden = true;
        lightbox.dataset.hasCaption = "false";
      }

      stopDrag();
      suppressClickUntil = 0;
      lastClickZoomTime = 0;
      ignoreNextBackdropClick = false;
      resetTransform({ animate: false });
      lockBodyScroll();
      isOpen = true;
      lightbox.hidden = false;
      closeBtn.focus({ preventScroll: true });
    }

    function close(options) {
      const shouldRestore = !options || options.restoreFocus !== false;
      if (!isOpen && !overflowLocked) return;

      stopDrag();
      clearAnimateTimer();
      isOpen = false;
      lightbox.hidden = true;
      resetTransform({ animate: false });
      lightboxImg.removeAttribute("src");
      lightboxImg.alt = "";
      restoreBodyScroll();

      if (shouldRestore && lastFocused && lastFocused.isConnected) {
        lastFocused.focus({ preventScroll: true });
      }
      lastFocused = null;
    }

    function isBackdropTarget(event) {
      const target = event.target;
      if (target === lightbox) return true;
      return (
        target instanceof HTMLElement &&
        target.hasAttribute("data-lightbox-backdrop")
      );
    }

    lightbox.addEventListener(
      "pointerdown",
      event => {
        ignoreNextBackdropClick = !isBackdropTarget(event);
      },
      { signal }
    );

    lightbox.addEventListener(
      "click",
      event => {
        if (performance.now() < suppressClickUntil) {
          ignoreNextBackdropClick = false;
          return;
        }
        if (ignoreNextBackdropClick) {
          ignoreNextBackdropClick = false;
          return;
        }
        if (isBackdropTarget(event)) {
          close();
        }
      },
      { signal }
    );

    lightbox.addEventListener(
      "wheel",
      event => {
        if (!isOpen) return;
        event.preventDefault();

        let deltaY = event.deltaY;
        if (event.deltaMode === 1) deltaY *= 16;
        else if (event.deltaMode === 2) deltaY *= 120;
        if (deltaY === 0) return;

        const clampedDelta = clamp(deltaY, -240, 240);
        const sensitivity = event.ctrlKey ? 0.006 : 0.0018;
        let nextScale = scale * Math.exp(-clampedDelta * sensitivity);
        if (deltaY > 0 && nextScale < 1.03) nextScale = LIGHTBOX_MIN_SCALE;
        zoomAt(nextScale, event.clientX, event.clientY, { animate: false });
      },
      { passive: false, signal }
    );

    frame.addEventListener(
      "pointerdown",
      event => {
        if (!isOpen || scale <= LIGHTBOX_MIN_SCALE + 0.001) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;

        isDragging = true;
        dragPointerId = event.pointerId;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        dragOriginTx = tx;
        dragOriginTy = ty;
        dragMoved = false;
        ignoreNextBackdropClick = true;
        clearAnimateTimer();
        lightbox.dataset.animating = "false";
        lightbox.dataset.dragging = "true";

        try {
          frame.setPointerCapture(event.pointerId);
        } catch {
          // Ignore synthetic pointer capture error.
        }
        event.preventDefault();
      },
      { signal }
    );

    frame.addEventListener(
      "pointermove",
      event => {
        if (!isDragging || event.pointerId !== dragPointerId) return;
        const dx = event.clientX - dragStartX;
        const dy = event.clientY - dragStartY;
        if (!dragMoved && Math.hypot(dx, dy) > LIGHTBOX_DRAG_PX) {
          dragMoved = true;
        }
        if (dragMoved) {
          applyTransform(scale, dragOriginTx + dx, dragOriginTy + dy, {
            animate: false,
          });
        }
      },
      { signal }
    );

    function handlePointerEnd(event) {
      if (!isDragging || event.pointerId !== dragPointerId) return;
      const didMove = dragMoved;
      dragMoved = false;
      stopDrag();
      if (didMove) {
        suppressClickUntil = performance.now() + 250;
        ignoreNextBackdropClick = true;
      }
    }

    frame.addEventListener("pointerup", handlePointerEnd, { signal });
    frame.addEventListener("pointercancel", handlePointerEnd, { signal });

    frame.addEventListener(
      "click",
      event => {
        event.stopPropagation();
        ignoreNextBackdropClick = false;
        if (!isOpen || performance.now() < suppressClickUntil) return;
        if (scale <= LIGHTBOX_MIN_SCALE + 0.001) {
          lastClickZoomTime = performance.now();
          zoomAt(getTargetToggleScale(), event.clientX, event.clientY, {
            animate: true,
          });
        }
      },
      { signal }
    );

    frame.addEventListener(
      "dblclick",
      event => {
        event.stopPropagation();
        if (!isOpen || performance.now() < suppressClickUntil) return;
        if (performance.now() - lastClickZoomTime < 350) return;
        if (scale > LIGHTBOX_MIN_SCALE + 0.001) {
          resetTransform({ animate: true });
        } else {
          zoomAt(getTargetToggleScale(), event.clientX, event.clientY, {
            animate: true,
          });
        }
      },
      { signal }
    );

    zoomInBtn.addEventListener(
      "click",
      event => {
        event.stopPropagation();
        zoomAt(scale * LIGHTBOX_STEP, null, null, { animate: true });
      },
      { signal }
    );

    zoomOutBtn.addEventListener(
      "click",
      event => {
        event.stopPropagation();
        const next = scale / LIGHTBOX_STEP;
        zoomAt(next < 1.05 ? LIGHTBOX_MIN_SCALE : next, null, null, {
          animate: true,
        });
      },
      { signal }
    );

    zoomToggleBtn.addEventListener(
      "click",
      event => {
        event.stopPropagation();
        if (!isOpen) return;
        if (scale > LIGHTBOX_MIN_SCALE + 0.001) {
          resetTransform({ animate: true });
        } else {
          zoomAt(getTargetToggleScale(), null, null, { animate: true });
        }
      },
      { signal }
    );

    closeBtn.addEventListener(
      "click",
      event => {
        event.stopPropagation();
        close();
      },
      { signal }
    );

    window.addEventListener(
      "resize",
      () => {
        if (isOpen) applyTransform(scale, tx, ty, { animate: false });
      },
      { signal }
    );

    document.addEventListener(
      "keydown",
      event => {
        if (!isOpen) return;
        if (event.key === "Escape") {
          event.preventDefault();
          close();
          return;
        }
        if (event.key === "+" || event.key === "=") {
          event.preventDefault();
          zoomAt(scale * LIGHTBOX_STEP, null, null, { animate: true });
          return;
        }
        if (event.key === "-" || event.key === "_") {
          event.preventDefault();
          const next = scale / LIGHTBOX_STEP;
          zoomAt(next < 1.05 ? LIGHTBOX_MIN_SCALE : next, null, null, {
            animate: true,
          });
          return;
        }
        if (event.key === "0") {
          event.preventDefault();
          resetTransform({ animate: true });
          return;
        }
        if (event.key === "Tab") {
          const focusables = [
            zoomOutBtn,
            zoomInBtn,
            zoomToggleBtn,
            closeBtn,
          ].filter(btn => !btn.disabled);
          if (!focusables.length) return;
          const idx = focusables.indexOf(document.activeElement);
          event.preventDefault();
          const nextIdx = event.shiftKey
            ? (idx - 1 + focusables.length) % focusables.length
            : (idx + 1) % focusables.length;
          focusables[nextIdx].focus({ preventScroll: true });
        }
      },
      { signal }
    );

    return {
      open,
      close,
      syncLocale,
      destroy() {
        close({ restoreFocus: false });
        lightbox.remove();
      },
    };
  }

  function createLiveImageZoomOverlay(root, signal) {
    document
      .querySelectorAll(".ap-image-zoom-live-overlay")
      .forEach(el => el.remove());

    const btn = markNonEditable(document.createElement("button"));
    btn.type = "button";
    btn.className = "ap-image-zoom-btn ap-image-zoom-live-overlay";
    btn.setAttribute("data-ap-image-zoom", "");
    btn.setAttribute("aria-label", t().imageZoomBtnAria);
    btn.dataset.apVisible = "false";
    btn.hidden = true;
    btn.appendChild(
      createSvg("0 0 24 24", [
        { tag: "circle", attrs: { cx: "11", cy: "11", r: "7" } },
        "m20 20-3.5-3.5",
        "M11 8v6",
        "M8 11h6",
      ])
    );
    const labelSpan = document.createElement("span");
    setUiLabel(labelSpan, t().imageZoomBtnLabel);
    btn.appendChild(labelSpan);
    document.body.appendChild(btn);

    const boundLoadImages = new WeakSet();
    let activeImg = null;
    let pointerOverImg = false;
    let pointerOverBtn = false;
    let hideTimerId = 0;
    let syncRafId = 0;

    function clearHideTimer() {
      if (hideTimerId) {
        window.clearTimeout(hideTimerId);
        hideTimerId = 0;
      }
    }

    function clearSyncRaf() {
      if (syncRafId && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(syncRafId);
        syncRafId = 0;
      }
    }

    function isEligibleLiveImage(img) {
      if (!isZoomableImage(img)) return false;
      const mdImage = img.closest(".md-image");
      if (
        mdImage &&
        (mdImage.classList.contains("md-expand") ||
          mdImage.classList.contains("md-focus") ||
          mdImage.classList.contains("md-img-error"))
      ) {
        return false;
      }
      if (
        img.closest('.ap-quote-collapsed, [data-ap-quote-state="collapsed"]')
      ) {
        return false;
      }
      const lb = document.getElementById("ap-image-lightbox");
      if (lb && !lb.hidden) return false;
      const tm = document.getElementById("ap-table-expand-modal");
      if (tm && !tm.hidden) return false;
      return true;
    }

    function getVisibleViewportClip() {
      let top = 0;
      let left = 0;
      let right =
        window.innerWidth || document.documentElement.clientWidth || 0;
      let bottom =
        window.innerHeight || document.documentElement.clientHeight || 0;

      if (typeof window.getComputedStyle === "function") {
        let anc = root.parentElement;
        while (
          anc &&
          anc !== document.body &&
          anc !== document.documentElement
        ) {
          const cs = window.getComputedStyle(anc);
          if (
            /(auto|scroll|hidden|clip)/.test(
              `${cs.overflow}${cs.overflowX}${cs.overflowY}`
            )
          ) {
            const rect = anc.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              top = Math.max(top, rect.top);
              left = Math.max(left, rect.left);
              right = Math.min(right, rect.right);
              bottom = Math.min(bottom, rect.bottom);
            }
          }
          anc = anc.parentElement;
        }
      }

      return { top, left, right, bottom };
    }

    function hideImmediate() {
      clearHideTimer();
      clearSyncRaf();
      activeImg = null;
      pointerOverImg = false;
      pointerOverBtn = false;
      btn.dataset.apVisible = "false";
      btn.hidden = true;
    }

    function syncPosition() {
      syncRafId = 0;
      if (
        !(activeImg instanceof HTMLImageElement) ||
        !activeImg.isConnected ||
        !isEligibleLiveImage(activeImg)
      ) {
        hideImmediate();
        return;
      }

      const imgRect = activeImg.getBoundingClientRect();
      if (imgRect.width < 24 || imgRect.height < 24) {
        btn.dataset.apVisible = "false";
        return;
      }

      if (btn.hidden) {
        btn.hidden = false;
      }

      const inset = 8;
      const btnW = btn.offsetWidth || 64;
      const btnH = btn.offsetHeight || 26;
      const x = Math.round(
        Math.max(imgRect.left + inset, imgRect.right - btnW - inset)
      );
      const y = Math.round(imgRect.top + inset);

      const clip = getVisibleViewportClip();
      if (
        clip.right > clip.left &&
        clip.bottom > clip.top &&
        (y < clip.top ||
          y + btnH > clip.bottom ||
          x < clip.left ||
          x + btnW > clip.right)
      ) {
        btn.dataset.apVisible = "false";
        return;
      }

      btn.style.setProperty("--ap-img-zoom-x", `${x}px`);
      btn.style.setProperty("--ap-img-zoom-y", `${y}px`);
      btn.dataset.apVisible = "true";
    }

    function scheduleSync() {
      if (!activeImg) return;
      if (typeof window.requestAnimationFrame === "function") {
        if (syncRafId) return;
        syncRafId = window.requestAnimationFrame(syncPosition);
      } else {
        syncPosition();
      }
    }

    function scheduleHide() {
      clearHideTimer();
      hideTimerId = window.setTimeout(() => {
        hideTimerId = 0;
        if (
          !pointerOverImg &&
          !pointerOverBtn &&
          document.activeElement !== btn
        ) {
          hideImmediate();
        }
      }, 45);
    }

    function showForImage(img) {
      clearHideTimer();
      activeImg = img;
      if (!img.complete && !boundLoadImages.has(img)) {
        boundLoadImages.add(img);
        img.addEventListener("load", scheduleSync, { once: true, signal });
      }
      syncPosition();
    }

    root.addEventListener(
      "pointerover",
      event => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const img = target.closest("img");
        if (!(img instanceof HTMLImageElement) || !isEligibleLiveImage(img)) {
          return;
        }
        pointerOverImg = true;
        showForImage(img);
      },
      { passive: true, signal }
    );

    root.addEventListener(
      "pointerout",
      event => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const fromImg = target.closest("img");
        if (!fromImg || fromImg !== activeImg) return;
        const rel = event.relatedTarget;
        if (
          rel instanceof Node &&
          (btn.contains(rel) || activeImg.contains(rel))
        ) {
          return;
        }
        pointerOverImg = false;
        scheduleHide();
      },
      { passive: true, signal }
    );

    btn.addEventListener(
      "pointerenter",
      () => {
        pointerOverBtn = true;
        clearHideTimer();
        syncPosition();
      },
      { passive: true, signal }
    );

    btn.addEventListener(
      "pointerleave",
      event => {
        pointerOverBtn = false;
        const rel = event.relatedTarget;
        if (rel instanceof Node && activeImg && activeImg.contains(rel)) {
          return;
        }
        scheduleHide();
      },
      { passive: true, signal }
    );

    btn.addEventListener(
      "focus",
      () => {
        clearHideTimer();
        syncPosition();
      },
      { signal }
    );

    btn.addEventListener(
      "blur",
      () => {
        if (!pointerOverImg && !pointerOverBtn) {
          scheduleHide();
        }
      },
      { signal }
    );

    function guardOverlayPress(event) {
      if (event.type === "mousedown" && event.button !== 0) return;
      if (
        event.type === "pointerdown" &&
        event.pointerType === "mouse" &&
        event.button !== 0
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    }

    btn.addEventListener("pointerdown", guardOverlayPress, {
      capture: true,
      signal,
    });
    btn.addEventListener("mousedown", guardOverlayPress, {
      capture: true,
      signal,
    });

    btn.addEventListener(
      "click",
      event => {
        event.preventDefault();
        event.stopPropagation();
        const targetImg = activeImg;
        hideImmediate();
        if (targetImg && lightboxApi && isZoomableImage(targetImg)) {
          lightboxApi.open(targetImg);
        }
      },
      { signal }
    );

    window.addEventListener("scroll", scheduleSync, {
      capture: true,
      passive: true,
      signal,
    });
    window.addEventListener("resize", scheduleSync, {
      passive: true,
      signal,
    });
    document.addEventListener(
      "selectionchange",
      () => {
        if (activeImg) scheduleSync();
      },
      { signal }
    );
    root.addEventListener(
      "keydown",
      () => {
        if (activeImg) scheduleSync();
      },
      { passive: true, signal }
    );

    return {
      refresh() {
        if (activeImg) {
          syncPosition();
        }
      },
      syncLocale() {
        btn.setAttribute("aria-label", t().imageZoomBtnAria);
        setUiLabel(labelSpan, t().imageZoomBtnLabel);
        if (activeImg) {
          syncPosition();
        }
      },
      destroy() {
        hideImmediate();
        btn.remove();
      },
    };
  }

  function enhanceAllImages(root) {
    if (mode === "live") {
      // Never inject DOM elements or text nodes inside #write/.md-image in live mode:
      // Typora's inline paragraph serializer parses child nodes of <p>/.md-image into Markdown text.
      root
        .querySelectorAll(".ap-image-zoom-btn")
        .forEach(legacyBtn => legacyBtn.remove());
      root
        .querySelectorAll(".ap-image-live-host")
        .forEach(host => host.classList.remove("ap-image-live-host"));
      if (liveImageZoomApi) {
        liveImageZoomApi.refresh();
      }
      return;
    }

    const images = Array.from(root.querySelectorAll("img"));
    for (const img of images) {
      if (!isZoomableImage(img)) continue;
      if (!img.hasAttribute("tabindex")) {
        img.setAttribute("tabindex", "0");
        img.dataset.apTabindex = "true";
      }
    }
  }

  /* ------------------------------------------------------------------------
     4. Tables: Classification (rehype-table-wrapper) & Expand Modal
     ------------------------------------------------------------------------ */

  function syncTableScrollOffset(fig) {
    if (!(fig instanceof HTMLElement) || !fig.isConnected) return;
    const maxScroll = Math.max(0, fig.scrollWidth - fig.clientWidth);
    const scrollX = clamp(fig.scrollLeft, 0, maxScroll);
    const nextVal = `${scrollX}px`;
    const prevVal = fig.style.getPropertyValue("--ap-table-scroll-x");
    if (scrollX === 0 && !prevVal) return;
    if (prevVal !== nextVal) {
      fig.style.setProperty("--ap-table-scroll-x", nextVal);
    }
  }

  function syncAllTableScrollOffsets() {
    for (const fig of Array.from(tableScrollFigs)) {
      if (!fig.isConnected) {
        tableScrollFigs.delete(fig);
        continue;
      }
      syncTableScrollOffset(fig);
    }
  }

  function bindLiveTableScroll(fig) {
    if (!(fig instanceof HTMLElement)) return;
    syncTableScrollOffset(fig);
    if (fig.dataset.apTableScrollBound === "true") return;
    fig.dataset.apTableScrollBound = "true";
    tableScrollFigs.add(fig);
    if (controller) {
      fig.addEventListener("scroll", () => syncTableScrollOffset(fig), {
        passive: true,
        signal: controller.signal,
      });
    }
  }

  function classifyTableElement(table) {
    const rows = Array.from(table.querySelectorAll("tr"));
    let colCount = 0;
    for (const row of rows) {
      const cells = Array.from(row.children).filter(
        el => el.tagName === "TH" || el.tagName === "TD"
      );
      if (cells.length > colCount) colCount = cells.length;
    }

    if (colCount <= 1) {
      return { colCount, kind: "single" };
    }

    if (colCount === 2) {
      let maxFirstCol = 0;
      for (const row of rows) {
        const firstCell = Array.from(row.children).find(
          el => el.tagName === "TH" || el.tagName === "TD"
        );
        if (firstCell) {
          const len = extractReadablePlainText(firstCell).length;
          if (len > maxFirstCol) maxFirstCol = len;
        }
      }
      return {
        colCount,
        kind: maxFirstCol <= 20 ? "kv" : "two-col",
      };
    }

    return { colCount, kind: "grid" };
  }

  function createTableExpandButton() {
    const btn = markNonEditable(document.createElement("button"));
    btn.type = "button";
    btn.className = "ap-table-expand-btn";
    btn.setAttribute("data-ap-table-expand", "");
    btn.setAttribute("aria-label", t().tableExpandBtnAria);
    btn.appendChild(
      createSvg("0 0 16 16", [
        "M10 2.5H13.5V6",
        "M13.5 2.5L9.25 6.75",
        "M6 13.5H2.5V10",
        "M2.5 13.5L6.75 9.25",
      ])
    );
    const label = document.createElement("span");
    setUiLabel(label, t().tableExpandBtnLabel);
    btn.appendChild(label);
    return btn;
  }

  function enhanceAllTables(root) {
    const tables = Array.from(root.querySelectorAll("table"));
    for (const table of tables) {
      if (table.closest("#ap-table-expand-modal") || isTyporaUiTable(table)) {
        continue;
      }

      const { colCount, kind } = classifyTableElement(table);
      if (table.dataset.tableKind !== kind) {
        table.dataset.tableKind = kind;
        table.dataset.apTableClassified = "true";
      }
      if (table.dataset.cols !== String(colCount)) {
        table.dataset.cols = String(colCount);
        table.dataset.apTableClassified = "true";
      }

      const fig = table.closest("figure.md-table-fig");
      if (fig instanceof HTMLElement) {
        if (fig.dataset.apTableBound !== "true") {
          fig.dataset.apTableBound = "true";
          fig.appendChild(createTableExpandButton());
        }
        bindLiveTableScroll(fig);
        continue;
      }

      if (mode === "export") {
        let wrapper = table.closest(".ap-table-wrapper, .table-wrapper");
        if (!wrapper) {
          const parent = table.parentElement;
          const canReuseFigure =
            parent instanceof HTMLElement &&
            parent.tagName === "FIGURE" &&
            !parent.classList.contains("md-table-fig") &&
            (parent.classList.contains("table-figure") ||
              Array.from(parent.children).every(
                child => child === table || child.tagName === "FIGCAPTION"
              ));

          if (canReuseFigure) {
            wrapper = parent;
            wrapper.classList.add("ap-table-wrapper");
          } else {
            wrapper = document.createElement("div");
            wrapper.className = "ap-table-wrapper";
            wrapper.dataset.apTableCreated = "true";
            if (table.parentNode) {
              table.parentNode.insertBefore(wrapper, table);
            }
            wrapper.appendChild(table);
          }
        } else if (!wrapper.classList.contains("ap-table-wrapper")) {
          wrapper.classList.add("ap-table-wrapper");
        }

        if (!table.closest(".ap-table-scroll, .table-scroll")) {
          const scroll = document.createElement("div");
          scroll.className = "ap-table-scroll";
          if (table.parentNode) {
            table.parentNode.insertBefore(scroll, table);
          }
          scroll.appendChild(table);
        }

        if (wrapper.dataset.apTableBound !== "true") {
          wrapper.dataset.apTableBound = "true";
          wrapper.insertBefore(createTableExpandButton(), wrapper.firstChild);
        }
      }
    }
  }

  function createTableExpandModal(signal) {
    const existing = document.getElementById("ap-table-expand-modal");
    if (existing) existing.remove();

    const modal = document.createElement("div");
    modal.id = "ap-table-expand-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "ap-table-expand-title");
    modal.hidden = true;

    const dialog = document.createElement("div");
    dialog.className = "ap-table-dialog";

    const header = document.createElement("div");
    header.className = "ap-table-modal-header";

    const title = document.createElement("p");
    title.id = "ap-table-expand-title";
    title.className = "ap-table-modal-title";
    title.textContent = t().tableModalTitle;

    const actions = document.createElement("div");
    actions.className = "ap-table-modal-actions";

    const pillGroup = document.createElement("div");
    pillGroup.className = "ap-pill-group";

    const zoomOutBtn = document.createElement("button");
    zoomOutBtn.type = "button";
    zoomOutBtn.className = "ap-pill-icon-btn";
    zoomOutBtn.setAttribute("data-ap-table-zoom-out", "");
    zoomOutBtn.setAttribute("aria-label", t().tableZoomOutAria);
    zoomOutBtn.appendChild(createSvg("0 0 24 24", ["M5 12h14"]));

    const scaleEl = document.createElement("span");
    scaleEl.className = "ap-pill-scale";
    scaleEl.setAttribute("data-ap-table-scale", "");
    scaleEl.setAttribute("aria-live", "polite");
    scaleEl.textContent = "100%";

    const zoomInBtn = document.createElement("button");
    zoomInBtn.type = "button";
    zoomInBtn.className = "ap-pill-icon-btn";
    zoomInBtn.setAttribute("data-ap-table-zoom-in", "");
    zoomInBtn.setAttribute("aria-label", t().tableZoomInAria);
    zoomInBtn.appendChild(createSvg("0 0 24 24", ["M12 5v14", "M5 12h14"]));

    pillGroup.appendChild(zoomOutBtn);
    pillGroup.appendChild(scaleEl);
    pillGroup.appendChild(zoomInBtn);

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "ap-pill-action-btn";
    resetBtn.setAttribute("data-ap-table-zoom-reset", "");
    resetBtn.setAttribute("aria-label", t().tableResetAria);
    resetBtn.disabled = true;
    resetBtn.appendChild(
      createSvg("0 0 24 24", ["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5"])
    );
    const resetSpan = document.createElement("span");
    resetSpan.textContent = t().tableResetLabel;
    resetBtn.appendChild(resetSpan);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "ap-pill-close-btn";
    closeBtn.setAttribute("data-ap-table-close", "");
    closeBtn.setAttribute("aria-label", t().tableCloseAria);
    const closeGlyph = document.createElement("span");
    closeGlyph.setAttribute("aria-hidden", "true");
    closeGlyph.textContent = "×";
    closeBtn.appendChild(closeGlyph);

    actions.appendChild(pillGroup);
    actions.appendChild(resetBtn);
    actions.appendChild(closeBtn);

    header.appendChild(title);
    header.appendChild(actions);

    const bodyEl = document.createElement("div");
    bodyEl.className = "ap-table-modal-body";
    bodyEl.style.setProperty("--ap-table-modal-zoom", "1");

    dialog.appendChild(header);
    dialog.appendChild(bodyEl);
    modal.appendChild(dialog);
    document.body.appendChild(modal);

    let isOpen = false;
    let currentScale = 1;
    let prevOverflow = "";
    let lastFocused = null;
    let pointerDownOnBackdrop = false;

    function updateZoomUI() {
      const pct = Math.round(currentScale * 100);
      scaleEl.textContent = `${pct}%`;
      zoomOutBtn.disabled = currentScale <= TABLE_MIN_SCALE + 0.001;
      zoomInBtn.disabled = currentScale >= TABLE_MAX_SCALE - 0.001;
      resetBtn.disabled = Math.abs(currentScale - 1) < 0.005;
    }

    function applyScale(nextScale, anchor) {
      const clamped = clamp(nextScale, TABLE_MIN_SCALE, TABLE_MAX_SCALE);
      const rounded = Math.round(clamped * 1000) / 1000;
      const prevScrollW = bodyEl.scrollWidth;
      const prevScrollH = bodyEl.scrollHeight;
      const hasAnchor = Boolean(anchor && prevScrollW > 0 && prevScrollH > 0);
      const ratioX = hasAnchor
        ? (bodyEl.scrollLeft + anchor.x) / prevScrollW
        : 0;
      const ratioY = hasAnchor
        ? (bodyEl.scrollTop + anchor.y) / prevScrollH
        : 0;

      currentScale = rounded;
      bodyEl.style.setProperty("--ap-table-modal-zoom", String(currentScale));
      bodyEl.dataset.tableZoom = String(Math.round(currentScale * 100));
      updateZoomUI();

      if (hasAnchor) {
        const nextW = bodyEl.scrollWidth;
        const nextH = bodyEl.scrollHeight;
        if (nextW > bodyEl.clientWidth) {
          bodyEl.scrollLeft = Math.max(0, ratioX * nextW - anchor.x);
        }
        if (nextH > bodyEl.clientHeight) {
          bodyEl.scrollTop = Math.max(0, ratioY * nextH - anchor.y);
        }
      }
    }

    function stepScale(dir) {
      const snapped = Math.round((currentScale + dir * TABLE_STEP) * 10) / 10;
      applyScale(snapped);
    }

    function open(table, trigger) {
      const clone = table.cloneNode(true);
      clone.removeAttribute("id");
      clone.removeAttribute("contenteditable");
      clone.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
      clone
        .querySelectorAll("[contenteditable]")
        .forEach(el => el.removeAttribute("contenteditable"));
      clone
        .querySelectorAll(
          ".md-table-edit, .md-table-resize-popover, .md-meta, [data-ap-ui]"
        )
        .forEach(el => el.remove());
      clone
        .querySelectorAll(".md-expand")
        .forEach(el => el.classList.remove("md-expand"));

      const kind = table.dataset.tableKind || "";
      if (kind) {
        dialog.dataset.tableKind = kind;
      } else {
        delete dialog.dataset.tableKind;
      }

      bodyEl.replaceChildren(clone);
      bodyEl.scrollTop = 0;
      bodyEl.scrollLeft = 0;
      applyScale(1);

      if (!isOpen) {
        prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        lastFocused =
          trigger instanceof HTMLElement
            ? trigger
            : document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        isOpen = true;
      }

      modal.hidden = false;
      closeBtn.focus({ preventScroll: true });
    }

    function close(restoreFocus = true) {
      if (!isOpen) return;
      isOpen = false;
      pointerDownOnBackdrop = false;
      modal.hidden = true;
      bodyEl.replaceChildren();
      document.body.style.overflow = prevOverflow;
      prevOverflow = "";

      if (
        restoreFocus &&
        lastFocused instanceof HTMLElement &&
        lastFocused.isConnected
      ) {
        lastFocused.focus({ preventScroll: true });
      }
      lastFocused = null;
    }

    closeBtn.addEventListener("click", () => close(), { signal });
    zoomOutBtn.addEventListener("click", () => stepScale(-1), { signal });
    zoomInBtn.addEventListener("click", () => stepScale(1), { signal });
    resetBtn.addEventListener(
      "click",
      () => {
        applyScale(1);
        bodyEl.scrollTop = 0;
        bodyEl.scrollLeft = 0;
      },
      { signal }
    );

    modal.addEventListener(
      "wheel",
      event => {
        if (!isOpen) return;
        if (
          event.shiftKey ||
          (!event.ctrlKey && Math.abs(event.deltaX) > Math.abs(event.deltaY))
        ) {
          return;
        }
        if (event.deltaY === 0) return;

        event.preventDefault();
        const unitFactor =
          event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 240 : 1;
        const deltaPx = clamp(event.deltaY * unitFactor, -180, 180);
        const sensitivity = event.ctrlKey ? 0.008 : 0.0012;
        const nextScale = currentScale * Math.exp(-deltaPx * sensitivity);

        const bodyRect = bodyEl.getBoundingClientRect();
        const inBody =
          event.clientX >= bodyRect.left &&
          event.clientX <= bodyRect.right &&
          event.clientY >= bodyRect.top &&
          event.clientY <= bodyRect.bottom;
        const anchor = inBody
          ? {
              x: event.clientX - bodyRect.left,
              y: event.clientY - bodyRect.top,
            }
          : null;

        applyScale(nextScale, anchor);
      },
      { passive: false, signal }
    );

    modal.addEventListener(
      "pointerdown",
      event => {
        pointerDownOnBackdrop = event.target === modal;
      },
      { signal }
    );

    modal.addEventListener(
      "click",
      event => {
        if (event.target === modal && pointerDownOnBackdrop) {
          close();
        }
        pointerDownOnBackdrop = false;
      },
      { signal }
    );

    document.addEventListener(
      "keydown",
      event => {
        if (!isOpen) return;
        if (event.key === "Escape") {
          event.preventDefault();
          close();
          return;
        }
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === "+" || event.key === "=") {
          event.preventDefault();
          stepScale(1);
        } else if (event.key === "-" || event.key === "_") {
          event.preventDefault();
          stepScale(-1);
        } else if (event.key === "0") {
          event.preventDefault();
          applyScale(1);
        }
      },
      { signal }
    );

    function syncLocale() {
      title.textContent = t().tableModalTitle;
      zoomOutBtn.setAttribute("aria-label", t().tableZoomOutAria);
      zoomInBtn.setAttribute("aria-label", t().tableZoomInAria);
      resetBtn.setAttribute("aria-label", t().tableResetAria);
      resetSpan.textContent = t().tableResetLabel;
      closeBtn.setAttribute("aria-label", t().tableCloseAria);
    }

    return {
      open,
      close,
      syncLocale,
      destroy() {
        close(false);
        modal.remove();
      },
    };
  }

  /* ------------------------------------------------------------------------
     5. Export-Mode Page Parity: Progress Bar, Sticky TOC, YAML Post Header
     ------------------------------------------------------------------------ */

  function parseSimpleYamlFrontmatter(text) {
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    const result = {
      title: "",
      date: "",
      tags: [],
      localOnly: false,
    };

    let currentListKey = "";
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed === "---" || trimmed.startsWith("#")) continue;

      if (currentListKey === "tags" && /^-\s+/.test(trimmed)) {
        const val = trimmed
          .replace(/^-\s+/, "")
          .replace(/^["']|["']$/g, "")
          .trim();
        if (val) result.tags.push(val);
        continue;
      }

      const kv = rawLine.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
      if (!kv) {
        currentListKey = "";
        continue;
      }

      const key = kv[1];
      const rawVal = kv[2].trim();
      const unquoted = rawVal.replace(/^["']|["']$/g, "").trim();

      if (key === "title") {
        result.title = unquoted;
        currentListKey = "";
      } else if (key === "pubDatetime" || key === "date") {
        if (!result.date || key === "pubDatetime") {
          result.date = unquoted;
        }
        currentListKey = "";
      } else if (key === "localOnly") {
        result.localOnly = unquoted.toLowerCase() === "true";
        currentListKey = "";
      } else if (key === "tags") {
        if (rawVal.startsWith("[") && rawVal.endsWith("]")) {
          const items = rawVal
            .slice(1, -1)
            .split(",")
            .map(s => s.replace(/^["'\s]+|["'\s]+$/g, ""))
            .filter(Boolean);
          result.tags.push(...items);
          currentListKey = "";
        } else if (!rawVal) {
          currentListKey = "tags";
        } else {
          result.tags.push(unquoted);
          currentListKey = "";
        }
      } else {
        currentListKey = "";
      }
    }
    return result;
  }

  function formatDisplayDate(rawDate) {
    if (!rawDate) return "";
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return rawDate;
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    return `${parsed.getDate()} ${months[parsed.getMonth()]}, ${parsed.getFullYear()}`;
  }

  function enhanceExportFrontmatterHeader(root) {
    if (root.querySelector(":scope > .ap-post-header")) return;
    const metaBlock = root.querySelector(":scope > pre.md-meta-block");
    if (!(metaBlock instanceof HTMLElement)) return;

    const meta = parseSimpleYamlFrontmatter(metaBlock.textContent || "");
    if (!meta.title) return;

    const existingH1 = root.querySelector("h1");
    if (
      existingH1 &&
      (existingH1.textContent || "").trim().toLowerCase() ===
        meta.title.trim().toLowerCase()
    ) {
      return;
    }

    const header = document.createElement("div");
    header.className = "ap-post-header";
    header.setAttribute("role", "banner");

    const h1 = document.createElement("h1");
    h1.className = "ap-post-title";
    h1.textContent = meta.title;
    header.appendChild(h1);

    const formattedDate = formatDisplayDate(meta.date);
    if (formattedDate || meta.localOnly) {
      const metaRow = document.createElement("div");
      metaRow.className = "ap-post-meta";

      if (formattedDate) {
        const dateSpan = document.createElement("span");
        dateSpan.className = "ap-post-date";
        dateSpan.appendChild(
          createSvg("0 0 24 24", [
            {
              tag: "rect",
              attrs: { x: "3", y: "4", width: "18", height: "18", rx: "2" },
            },
            "M16 2v4",
            "M8 2v4",
            "M3 10h18",
          ])
        );
        const time = document.createElement("time");
        time.dateTime = meta.date;
        time.textContent = formattedDate;
        dateSpan.appendChild(time);
        metaRow.appendChild(dateSpan);
      }

      if (meta.localOnly) {
        const badge = document.createElement("span");
        badge.className = "ap-post-badge";
        badge.textContent = t().localOnlyBadge;
        metaRow.appendChild(badge);
      }
      header.appendChild(metaRow);
    }

    if (meta.tags.length > 0) {
      const tagList = document.createElement("ul");
      tagList.className = "ap-post-tags";
      for (const tag of meta.tags) {
        const li = document.createElement("li");
        li.className = "ap-post-tag";
        li.textContent = tag;
        tagList.appendChild(li);
      }
      header.appendChild(tagList);
    }

    metaBlock.classList.add("ap-meta-hidden");
    metaBlock.insertAdjacentElement("afterend", header);
  }

  function setupExportProgressBar(signal) {
    if (progressContainerEl) progressContainerEl.remove();

    const container = document.createElement("div");
    container.className = "ap-progress-container";
    container.setAttribute("aria-hidden", "true");

    const bar = document.createElement("div");
    bar.id = "ap-progress-bar";
    bar.className = "ap-progress-bar";
    container.appendChild(bar);
    document.body.appendChild(container);
    progressContainerEl = container;

    function updateProgress() {
      const winScroll =
        document.documentElement.scrollTop || document.body.scrollTop || 0;
      const height =
        document.documentElement.scrollHeight -
        document.documentElement.clientHeight;
      const pct = height > 0 ? clamp((winScroll / height) * 100, 0, 100) : 0;
      bar.style.width = `${pct}%`;
    }

    updateProgress();
    window.addEventListener("scroll", updateProgress, {
      passive: true,
      signal,
    });
    window.addEventListener("resize", updateProgress, {
      passive: true,
      signal,
    });
  }

  function setupExportTocSidebar(root, signal) {
    if (tocObserver) {
      tocObserver.disconnect();
      tocObserver = null;
    }
    if (tocSidebarEl) {
      tocSidebarEl.remove();
      tocSidebarEl = null;
    }

    const headings = Array.from(root.querySelectorAll("h2, h3, h4")).filter(
      h => !h.closest(".ap-post-header, .md-toc")
    );
    if (headings.length === 0) return;

    const usedIds = new Set();
    const headingTexts = new Map();
    for (const h of headings) {
      const readableText = extractReadablePlainText(h);
      headingTexts.set(h, readableText);
      let id = (h.getAttribute("id") || "").trim();
      if (!id) {
        const base = slugifyHeading(readableText);
        id = base;
        let suffix = 2;
        while (usedIds.has(id) || document.getElementById(id)) {
          id = `${base}-${suffix}`;
          suffix += 1;
        }
        h.id = id;
      }
      usedIds.add(id);
    }

    const aside = document.createElement("aside");
    aside.className = "ap-toc-sidebar";
    aside.setAttribute("aria-label", t().tocAsideAria);

    const card = document.createElement("nav");
    card.className = "ap-toc-card";
    card.setAttribute("aria-label", t().tocNavAria);

    const title = document.createElement("p");
    title.className = "ap-toc-title";
    title.textContent = t().tocTitle;

    const list = document.createElement("ul");
    list.className = "ap-toc-list";

    const links = [];
    for (const h of headings) {
      const depth = Number.parseInt(h.tagName.slice(1), 10);
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.className = "ap-toc-link";
      a.href = `#${h.id}`;
      a.dataset.tocSlug = h.id;
      a.dataset.depth = String(depth);
      a.textContent = headingTexts.get(h) || "";
      li.appendChild(a);
      list.appendChild(li);
      links.push(a);
    }

    card.appendChild(title);
    card.appendChild(list);
    aside.appendChild(card);
    document.body.appendChild(aside);
    tocSidebarEl = aside;

    function setActive(activeId) {
      for (const link of links) {
        link.classList.toggle("is-active", link.dataset.tocSlug === activeId);
      }
    }

    setActive(headings[0].id);

    if (typeof IntersectionObserver === "function") {
      tocObserver = new IntersectionObserver(
        entries => {
          for (const entry of entries) {
            if (entry.isIntersecting && entry.target.id) {
              setActive(entry.target.id);
              break;
            }
          }
        },
        { rootMargin: "0px 0px -70% 0px", threshold: 0 }
      );
      for (const h of headings) {
        tocObserver.observe(h);
      }
    }

    aside.addEventListener(
      "click",
      event => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const link = target.closest(".ap-toc-link");
        if (link instanceof HTMLAnchorElement && link.dataset.tocSlug) {
          setActive(link.dataset.tocSlug);
        }
      },
      { signal }
    );
  }

  /* ------------------------------------------------------------------------
     6. Delegated Event Handlers & Lifecycle
     ------------------------------------------------------------------------ */

  function bindRootEvents(root, signal) {
    function guardInteractivePointerDown(event) {
      if (event.type === "mousedown" && event.button !== 0) return;
      if (
        event.type === "pointerdown" &&
        event.pointerType === "mouse" &&
        event.button !== 0
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest(
        `${INTERACTIVE_UI_SELECTOR}, [data-ap-quote-bound][data-ap-quote-state="collapsed"]`
      );
      if (control && root.contains(control)) {
        event.preventDefault();
        event.stopPropagation();
      }
    }

    root.addEventListener("pointerdown", guardInteractivePointerDown, {
      capture: true,
      signal,
    });
    root.addEventListener("mousedown", guardInteractivePointerDown, {
      capture: true,
      signal,
    });

    root.addEventListener(
      "click",
      event => {
        const target = event.target;
        if (!(target instanceof Element)) return;

        // 1. Copy code button
        const copyBtn = target.closest("[data-ap-code-copy]");
        if (copyBtn instanceof HTMLButtonElement && root.contains(copyBtn)) {
          event.preventDefault();
          event.stopPropagation();
          const host = copyBtn.closest(
            ".ap-code-wrapper, .ap-code-copy-only-wrapper, pre.md-fences.ap-code-live"
          );
          if (host instanceof HTMLElement) {
            const pre = host.matches("pre") ? host : host.querySelector("pre");
            if (pre) {
              const lines = extractCodeLines(pre);
              void copyPlainText(lines.join("\n"));
              markCodeCopied(host, copyBtn);
            }
          }
          return;
        }

        // 2. Code collapse toggle button
        const codeToggle = target.closest("[data-ap-code-toggle]");
        if (
          codeToggle instanceof HTMLButtonElement &&
          root.contains(codeToggle)
        ) {
          event.preventDefault();
          event.stopPropagation();
          const host = codeToggle.closest(
            ".ap-code-wrapper, pre.md-fences.ap-code-live"
          );
          if (host instanceof HTMLElement) {
            setCodeCollapsedState(
              host,
              host.dataset.apCodeState !== "collapsed"
            );
          }
          return;
        }

        // 3. Collapsed code bar click -> expand
        const codeBar = target.closest("[data-ap-code-bar]");
        if (codeBar instanceof HTMLElement && root.contains(codeBar)) {
          if (hasActiveTextSelection()) return;
          const host = codeBar.closest(
            ".ap-code-wrapper, pre.md-fences.ap-code-live"
          );
          if (
            host instanceof HTMLElement &&
            host.dataset.apCodeState === "collapsed"
          ) {
            event.preventDefault();
            event.stopPropagation();
            setCodeCollapsedState(host, false);
          }
          return;
        }

        // 4. Quote/Alert collapse toggle button
        const quoteToggle = target.closest("[data-ap-quote-toggle]");
        if (
          quoteToggle instanceof HTMLButtonElement &&
          root.contains(quoteToggle)
        ) {
          event.preventDefault();
          event.stopPropagation();
          const block = quoteToggle.closest("[data-ap-quote-bound]");
          if (block instanceof HTMLElement && root.contains(block)) {
            setQuoteCollapsedState(
              block,
              block.dataset.apQuoteState !== "collapsed"
            );
          }
          return;
        }

        // 5. Collapsed quote/alert click -> expand
        const collapsedQuote = target.closest(
          '[data-ap-quote-bound][data-ap-quote-state="collapsed"]'
        );
        if (
          collapsedQuote instanceof HTMLElement &&
          root.contains(collapsedQuote)
        ) {
          if (hasActiveTextSelection()) return;
          event.preventDefault();
          event.stopPropagation();
          setQuoteCollapsedState(collapsedQuote, false);
          return;
        }

        // 6. Table expand modal trigger
        const tableBtn = target.closest("[data-ap-table-expand]");
        if (tableBtn instanceof HTMLButtonElement && root.contains(tableBtn)) {
          event.preventDefault();
          event.stopPropagation();
          const container = tableBtn.closest(
            "figure.md-table-fig, .ap-table-wrapper, .table-wrapper"
          );
          const table = container
            ? container.querySelector("table:not(.md-grid-board)")
            : null;
          if (table && !isTyporaUiTable(table) && tableModalApi) {
            tableModalApi.open(table, tableBtn);
          }
          return;
        }

        // 7. Image click (plain click in Export; Alt+Click in Live Typora)
        if (target instanceof HTMLImageElement && isZoomableImage(target)) {
          if (mode === "export" || event.altKey) {
            event.preventDefault();
            event.stopPropagation();
            if (lightboxApi) {
              lightboxApi.open(target);
            }
          }
        }
      },
      { capture: true, signal }
    );

    root.addEventListener(
      "keydown",
      event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const target = event.target;
        if (!(target instanceof Element)) return;

        if (target.matches("[data-ap-code-bar]")) {
          const host = target.closest(
            ".ap-code-wrapper, pre.md-fences.ap-code-live"
          );
          if (
            host instanceof HTMLElement &&
            host.dataset.apCodeState === "collapsed"
          ) {
            event.preventDefault();
            setCodeCollapsedState(host, false);
          }
          return;
        }

        if (
          mode === "export" &&
          target instanceof HTMLImageElement &&
          isZoomableImage(target)
        ) {
          event.preventDefault();
          if (lightboxApi) {
            lightboxApi.open(target);
          }
        }
      },
      { signal }
    );
  }

  function runEnhancements() {
    if (!rootEl || isApplying) return;
    if (!isAstraPageThemeActive()) {
      teardownEnhancements();
      return;
    }
    isApplying = true;
    try {
      const nextLocale = detectLocale(rootEl);
      const localeChanged = nextLocale !== currentLocale;
      currentLocale = nextLocale;

      enhanceAlertBridge(rootEl);
      enhanceAllTables(rootEl);
      enhanceAllCodeBlocks(rootEl);
      enhanceAllQuotes(rootEl);
      enhanceAllImages(rootEl);
      if (mode === "export") {
        enhanceExportFrontmatterHeader(rootEl);
      }
      if (localeChanged) {
        syncBoundLabels(rootEl);
      }
      expandHashTargetAncestors();
    } finally {
      isApplying = false;
    }
  }

  function scheduleRefresh() {
    if (!initialized || isApplying) return;
    if (refreshTimerId) {
      window.clearTimeout(refreshTimerId);
    }
    refreshTimerId = window.setTimeout(() => {
      refreshTimerId = 0;
      runEnhancements();
    }, 120);
  }

  function startLiveObserver(root) {
    if (mutationObserver) {
      mutationObserver.disconnect();
    }
    if (typeof MutationObserver !== "function") return;

    mutationObserver = new MutationObserver(mutations => {
      if (isApplying) return;
      for (const m of mutations) {
        if (
          m.target instanceof Element &&
          (m.target.hasAttribute("data-ap-ui") ||
            m.target.closest("[data-ap-ui]"))
        ) {
          continue;
        }
        scheduleRefresh();
        return;
      }
    });

    mutationObserver.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "lang"],
    });
  }

  function syncBoundLabels(root) {
    if (!(root instanceof Element)) return;

    root.querySelectorAll("[data-ap-code-copy]").forEach(btn => {
      btn.setAttribute("aria-label", t().copyCodeAria);
      const host = btn.closest(
        ".ap-code-wrapper, .ap-code-copy-only-wrapper, pre.md-fences.ap-code-live"
      );
      if (
        !(host instanceof HTMLElement) ||
        host.dataset.apCodeCopied !== "true"
      ) {
        setUiLabel(btn, t().copyCode);
      }
    });

    root
      .querySelectorAll(".ap-code-wrapper, pre.md-fences.ap-code-live")
      .forEach(host => {
        if (!(host instanceof HTMLElement)) return;
        const collapsed = host.dataset.apCodeState === "collapsed";
        const lang = host.dataset.apCodeLang || "code";
        const lineCount = host.dataset.apCodeLines || "";
        const toggleBtn = host.querySelector(
          ":scope > .ap-code-chrome [data-ap-code-toggle]"
        );
        const labelEl = toggleBtn
          ? toggleBtn.querySelector("[data-ap-code-label]")
          : null;
        const linesEl = host.querySelector(
          ":scope > .ap-code-chrome .ap-code-lines"
        );
        const barEl = host.querySelector(
          ":scope > .ap-code-chrome [data-ap-code-bar]"
        );
        if (toggleBtn) {
          toggleBtn.setAttribute(
            "aria-label",
            getCodeToggleAria(lang, lineCount, collapsed)
          );
        }
        if (labelEl) {
          setUiLabel(labelEl, collapsed ? t().expand : t().collapse);
        }
        if (linesEl && lineCount) {
          setUiLabel(linesEl, t().linesCount(Number(lineCount)));
        }
        if (barEl) {
          barEl.setAttribute(
            "aria-label",
            getCodeToggleAria(lang, lineCount, true)
          );
        }
      });

    root.querySelectorAll("[data-ap-quote-bound]").forEach(block => {
      if (!(block instanceof HTMLElement)) return;
      const collapsed = block.dataset.apQuoteState === "collapsed";
      const toggleBtn = block.querySelector(":scope > [data-ap-quote-toggle]");
      const labelEl = toggleBtn
        ? toggleBtn.querySelector("[data-ap-quote-label]")
        : null;
      const tagEl = block.querySelector(
        ":scope > .ap-quote-bar > .ap-quote-tag"
      );
      if (toggleBtn) {
        toggleBtn.setAttribute(
          "aria-label",
          getQuoteAriaLabel(block, collapsed)
        );
      }
      if (labelEl) {
        setUiLabel(labelEl, collapsed ? t().expand : t().collapse);
      }
      if (tagEl) {
        setUiLabel(tagEl, t().quoteTag);
      }
    });

    root.querySelectorAll("[data-ap-table-expand]").forEach(btn => {
      btn.setAttribute("aria-label", t().tableExpandBtnAria);
      const span = btn.querySelector("span");
      if (span) setUiLabel(span, t().tableExpandBtnLabel);
    });

    if (liveImageZoomApi) liveImageZoomApi.syncLocale();
    if (lightboxApi) lightboxApi.syncLocale();
    if (tableModalApi) tableModalApi.syncLocale();
  }

  function cleanupDomEnhancements(root) {
    if (!(root instanceof Element)) return;

    // 1. Restore export frontmatter header
    root.querySelectorAll(".ap-post-header").forEach(el => el.remove());
    root
      .querySelectorAll("pre.md-meta-block.ap-meta-hidden")
      .forEach(el => el.classList.remove("ap-meta-hidden"));

    // 2. Unwrap export code wrappers
    root
      .querySelectorAll(".ap-code-wrapper, .ap-code-copy-only-wrapper")
      .forEach(wrapper => {
        const pre = wrapper.querySelector("pre");
        if (pre && wrapper.parentNode) {
          wrapper.parentNode.insertBefore(pre, wrapper);
        }
        wrapper.remove();
      });

    // 3. Unwrap export quote wrappers
    root
      .querySelectorAll(".ap-quote-block:not(.ap-quote-live)")
      .forEach(block => {
        const bar = block.querySelector(":scope > .ap-quote-bar");
        if (bar) {
          const movedTitle = bar.querySelector(
            ":scope > .markdown-alert-title:not([data-ap-ui])"
          );
          if (movedTitle) {
            block.insertBefore(movedTitle, block.firstChild);
          }
        }
        const bodyWrap = block.querySelector(":scope > .ap-quote-body-wrap");
        const bodyInner = bodyWrap
          ? bodyWrap.querySelector(":scope > .ap-quote-body-inner")
          : null;
        if (bodyInner) {
          while (bodyInner.firstChild) {
            block.insertBefore(bodyInner.firstChild, bodyWrap);
          }
        }
        if (bodyWrap) bodyWrap.remove();
      });

    // 4. Unwrap export table wrappers & scroll containers
    root.querySelectorAll(".ap-table-scroll").forEach(scroll => {
      if (scroll.parentNode) {
        while (scroll.firstChild) {
          scroll.parentNode.insertBefore(scroll.firstChild, scroll);
        }
      }
      scroll.remove();
    });

    root.querySelectorAll(".ap-table-wrapper").forEach(wrapper => {
      if (
        wrapper instanceof HTMLElement &&
        wrapper.dataset.apTableCreated === "true" &&
        wrapper.parentNode
      ) {
        while (wrapper.firstChild) {
          const child = wrapper.firstChild;
          if (child instanceof Element && child.hasAttribute("data-ap-ui")) {
            child.remove();
          } else {
            wrapper.parentNode.insertBefore(child, wrapper);
          }
        }
        wrapper.remove();
      } else {
        wrapper.classList.remove("ap-table-wrapper");
      }
    });

    // 5. Clear CodeMirror marks & line classes
    root.querySelectorAll("pre").forEach(pre => {
      const cm = getCodeMirrorInstance(pre);
      if (cm) {
        const prevMarks = cmWordMarks.get(cm);
        if (prevMarks) {
          for (const m of prevMarks) {
            try {
              m.clear();
            } catch {
              // Ignore cleared mark.
            }
          }
          cmWordMarks.delete(cm);
        }
        if (
          typeof cm.lineCount === "function" &&
          typeof cm.removeLineClass === "function"
        ) {
          const count = cm.lineCount();
          for (let i = 0; i < count; i += 1) {
            cm.removeLineClass(i, "wrap", "ap-line-diff-add");
            cm.removeLineClass(i, "wrap", "ap-line-diff-remove");
            cm.removeLineClass(i, "wrap", "ap-line-highlight");
          }
        }
      }
    });

    // 6. Remove all injected [data-ap-ui] controls/bars/badges/titles
    root.querySelectorAll("[data-ap-ui]").forEach(el => el.remove());

    // 7. Revert live alert bridge, ASCII table, image tabindex, and table classifications
    root.querySelectorAll("blockquote[data-ap-alert]").forEach(bq => {
      const kind = bq.getAttribute("data-ap-alert");
      bq.classList.remove("markdown-alert");
      if (kind) bq.classList.remove(`markdown-alert-${kind}`);
    });

    root.querySelectorAll("[data-ap-ascii-table]").forEach(el => {
      el.classList.remove("markdown-alert-ascii-table");
    });

    root.querySelectorAll("img[data-ap-tabindex]").forEach(img => {
      img.removeAttribute("tabindex");
    });

    root.querySelectorAll("table[data-ap-table-classified]").forEach(table => {
      table.removeAttribute("data-table-kind");
      table.removeAttribute("data-cols");
    });

    root.querySelectorAll("figure.md-table-fig").forEach(fig => {
      if (fig instanceof HTMLElement) {
        fig.style.removeProperty("--ap-table-scroll-x");
      }
    });

    // 8. Final safety sweep: strip every ap-* class and data-ap-* attribute
    const allEls = [root, ...Array.from(root.querySelectorAll("*"))];
    for (const el of allEls) {
      if (el.classList && el.classList.length > 0) {
        const toRemove = Array.from(el.classList).filter(cls =>
          cls.startsWith("ap-")
        );
        if (toRemove.length > 0) {
          el.classList.remove(...toRemove);
        }
      }
      if (el.attributes && el.attributes.length > 0) {
        const attrsToRemove = [];
        for (const attr of Array.from(el.attributes)) {
          if (attr.name.startsWith("data-ap-")) {
            attrsToRemove.push(attr.name);
          }
        }
        for (const attrName of attrsToRemove) {
          el.removeAttribute(attrName);
        }
      }
    }
  }

  function clearThemeCheckTimers() {
    if (themeCheckRafId && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(themeCheckRafId);
      themeCheckRafId = 0;
    }
    if (themeCheckTimerId) {
      window.clearTimeout(themeCheckTimerId);
      themeCheckTimerId = 0;
    }
    if (themeCheckFollowupId) {
      window.clearTimeout(themeCheckFollowupId);
      themeCheckFollowupId = 0;
    }
  }

  function scheduleThemeCheck() {
    clearThemeCheckTimers();
    if (typeof window.requestAnimationFrame === "function") {
      themeCheckRafId = window.requestAnimationFrame(() => {
        themeCheckRafId = 0;
        syncThemeActivation();
      });
    } else {
      syncThemeActivation();
    }
    themeCheckTimerId = window.setTimeout(() => {
      themeCheckTimerId = 0;
      syncThemeActivation();
    }, 120);
    themeCheckFollowupId = window.setTimeout(() => {
      themeCheckFollowupId = 0;
      syncThemeActivation();
    }, 350);
  }

  function ensureThemeWatcher() {
    if (themeWatcherActive) return;
    themeWatcherActive = true;
    themeWatcherController = new AbortController();
    const { signal } = themeWatcherController;

    const head = document.head || document.documentElement;
    if (head && typeof MutationObserver === "function") {
      themeHeadObserver = new MutationObserver(() => {
        scheduleThemeCheck();
      });
      themeHeadObserver.observe(head, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["href", "disabled", "media", "rel"],
      });
    }

    if (head) {
      head.addEventListener("load", scheduleThemeCheck, {
        capture: true,
        signal,
      });
      head.addEventListener("error", scheduleThemeCheck, {
        capture: true,
        signal,
      });
    }

    window.addEventListener("load", scheduleThemeCheck, { signal });

    if (colorSchemeQuery) {
      if (typeof colorSchemeQuery.addEventListener === "function") {
        colorSchemeQuery.addEventListener("change", scheduleThemeCheck, {
          signal,
        });
      } else if (typeof colorSchemeQuery.addListener === "function") {
        colorSchemeQuery.addListener(scheduleThemeCheck);
      }
    }
  }

  function stopThemeWatcher() {
    themeWatcherActive = false;
    clearThemeCheckTimers();
    if (themeHeadObserver) {
      themeHeadObserver.disconnect();
      themeHeadObserver = null;
    }
    if (themeWatcherController) {
      themeWatcherController.abort();
      themeWatcherController = null;
    }
    if (
      colorSchemeQuery &&
      typeof colorSchemeQuery.addEventListener !== "function" &&
      typeof colorSchemeQuery.removeListener === "function"
    ) {
      colorSchemeQuery.removeListener(scheduleThemeCheck);
    }
  }

  function activateEnhancements() {
    if (initialized) {
      const nextRoot = findRoot();
      if (nextRoot && nextRoot !== rootEl) {
        teardownEnhancements();
      } else {
        runEnhancements();
        if (mode === "export" && controller) {
          setupExportTocSidebar(rootEl, controller.signal);
        }
        return;
      }
    }

    mode = detectMode();
    rootEl = findRoot();
    if (!(rootEl instanceof HTMLElement)) return;

    currentLocale = detectLocale(rootEl);
    initialized = true;
    controller = new AbortController();
    const { signal } = controller;

    lightboxApi = createLightbox(signal);
    if (mode === "live") {
      liveImageZoomApi = createLiveImageZoomOverlay(rootEl, signal);
    }
    tableModalApi = createTableExpandModal(signal);

    bindRootEvents(rootEl, signal);
    window.addEventListener("hashchange", expandHashTargetAncestors, {
      signal,
    });
    window.addEventListener(
      "resize",
      () => {
        syncAllTableScrollOffsets();
      },
      {
        passive: true,
        signal,
      }
    );

    runEnhancements();

    if (mode === "export") {
      setupExportProgressBar(signal);
      setupExportTocSidebar(rootEl, signal);
    } else {
      startLiveObserver(rootEl);
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (
          initialized &&
          rootEl &&
          rootEl.isConnected &&
          isAstraPageThemeActive()
        ) {
          runEnhancements();
        }
      });
    }
  }

  function teardownEnhancements() {
    const targetRoot = rootEl || findRoot();
    initialized = false;

    if (refreshTimerId) {
      window.clearTimeout(refreshTimerId);
      refreshTimerId = 0;
    }

    if (mutationObserver) {
      mutationObserver.disconnect();
      mutationObserver = null;
    }

    if (tocObserver) {
      tocObserver.disconnect();
      tocObserver = null;
    }

    for (const host of Array.from(activeAnimations.keys())) {
      clearPendingAnimation(host);
    }

    for (const [host, timers] of copiedTimers.entries()) {
      window.clearTimeout(timers.holdId);
      window.clearTimeout(timers.labelId);
      delete host.dataset.apCodeCopied;
    }
    copiedTimers.clear();

    for (const fig of tableScrollFigs) {
      delete fig.dataset.apTableScrollBound;
      fig.style.removeProperty("--ap-table-scroll-x");
    }
    tableScrollFigs.clear();

    if (controller) {
      controller.abort();
      controller = null;
    }

    if (liveImageZoomApi) {
      liveImageZoomApi.destroy();
      liveImageZoomApi = null;
    }

    if (lightboxApi) {
      lightboxApi.destroy();
      lightboxApi = null;
    }

    if (tableModalApi) {
      tableModalApi.destroy();
      tableModalApi = null;
    }

    if (progressContainerEl) {
      progressContainerEl.remove();
      progressContainerEl = null;
    }

    if (tocSidebarEl) {
      tocSidebarEl.remove();
      tocSidebarEl = null;
    }

    const prevApplying = isApplying;
    isApplying = true;
    try {
      cleanupDomEnhancements(targetRoot);
    } finally {
      isApplying = prevApplying;
    }

    rootEl = null;
  }

  function syncThemeActivation() {
    if (isAstraPageThemeActive()) {
      activateEnhancements();
    } else if (
      initialized ||
      document.querySelector(
        "[data-ap-ui], [data-ap-quote-bound], [data-ap-code-bound], [data-ap-table-bound], .ap-image-live-host, .ap-image-zoom-live-overlay, #ap-image-lightbox, #ap-table-expand-modal, .ap-progress-container, .ap-toc-sidebar"
      )
    ) {
      teardownEnhancements();
    }
  }

  function init() {
    ensureThemeWatcher();
    syncThemeActivation();
  }

  function refresh() {
    ensureThemeWatcher();
    syncThemeActivation();
  }

  function destroy(options) {
    teardownEnhancements();
    if (options && options.permanent === true) {
      stopThemeWatcher();
    }
  }

  window[API_KEY] = { init, refresh, destroy };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
