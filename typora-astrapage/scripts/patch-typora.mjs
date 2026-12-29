#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PATCH_VERSION = "v1";
export const PIFONT_MAP_FILENAME = "pifont-map.json";
export const SIDECAR_FILENAME = "astrapage-enhance.js";

export function resolveBundledAssetPath(
  fileName,
  { baseDir = __dirname, existsSync = fs.existsSync } = {}
) {
  const siblingPath = path.join(baseDir, fileName);
  if (existsSync(siblingPath)) {
    return siblingPath;
  }
  const repoFallbackPath = path.resolve(baseDir, "..", "enhance", fileName);
  if (existsSync(repoFallbackPath)) {
    return repoFallbackPath;
  }
  return siblingPath;
}

export function resolveDefaultPifontMapPath(options = {}) {
  return resolveBundledAssetPath(PIFONT_MAP_FILENAME, options);
}

export function resolveDefaultEnhanceScriptPath(options = {}) {
  return resolveBundledAssetPath(SIDECAR_FILENAME, options);
}

export const DEFAULT_PIFONT_MAP_PATH = resolveDefaultPifontMapPath();
export const DEFAULT_ENHANCE_SCRIPT_PATH = resolveDefaultEnhanceScriptPath();

function getCliHintCommand() {
  return fs.existsSync(path.join(__dirname, PIFONT_MAP_FILENAME))
    ? `node "${__filename}"`
    : "node typora-astrapage/scripts/patch-typora.mjs";
}

export const PIFONT_START_MARKER = `/* astrapage-patch:pifont:start ${PATCH_VERSION} */`;
export const PIFONT_END_MARKER = "/* astrapage-patch:pifont:end */";
export const ENHANCE_START_MARKER = `<!-- astrapage-patch:enhance:start ${PATCH_VERSION} -->`;
export const ENHANCE_END_MARKER = "<!-- astrapage-patch:enhance:end -->";
export const ENHANCE_SCRIPT_TAG = `<script src="./${SIDECAR_FILENAME}" defer></script>`;

const PIFONT_MANAGED_LINE_RE =
  /^[ \t]*\/\* astrapage-patch:pifont:start(?: (v\d+))? \*\/[\s\S]*?\/\* astrapage-patch:pifont:end \*\/[ \t]*(?:\r?\n)?/m;
const PIFONT_MANAGED_INLINE_RE =
  /\/\* astrapage-patch:pifont:start(?: (v\d+))? \*\/[\s\S]*?\/\* astrapage-patch:pifont:end \*\//;
const ENHANCE_MANAGED_LINE_RE =
  /^[ \t]*<!-- astrapage-patch:enhance:start(?: (v\d+))? -->[\s\S]*?<!-- astrapage-patch:enhance:end -->[ \t]*(?:\r?\n)?/m;
const ENHANCE_MANAGED_INLINE_RE =
  /<!-- astrapage-patch:enhance:start(?: (v\d+))? -->[\s\S]*?<!-- astrapage-patch:enhance:end -->/;

const LEGACY_CONFIG_RE = /Configuration\.create\(\s*['"]pifont['"]/;
const LEGACY_MATH_PACKAGES_RE =
  /(mathPackages\s*=\s*\[)([^\]]*['"]pifont['"][^\]]*)(\])/;
const LEGACY_STATEMENT_HINT_RE =
  /\b(?:pifont|DING_MAP|dingMap|ding_map|CommandMap|TokenMap|SymbolMap|Configuration|GetArgument|mathPackages)\b|['"]pifont['"]|['"]ding['"]|['"]Ding['"]|\\ding|[①-⑩❶-❿➀-➉➊-➓✓✔✕✖✗✘]/iu;
const LEGACY_COMMENT_HINT_RE = /pifont|\\?ding|圈号|带圈/i;

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function detectEol(text) {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

export function computeSha256(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function computeFileSha256(filePath) {
  return computeSha256(fs.readFileSync(filePath));
}

function sanitizeVersionSlug(versionText) {
  const cleaned = String(versionText || "unknown")
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "unknown";
}

function formatPermissionError(error, targetPath, platform = process.platform) {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error.code === "EACCES" || error.code === "EPERM")
  ) {
    let hint = `Re-run with elevated privileges (for example, \`sudo ${getCliHintCommand()} ...\`).`;
    if (platform === "darwin") {
      hint =
        "On macOS, grant your terminal App Management permission (System Settings -> Privacy & Security -> App Management) or re-run with `sudo`.";
    } else if (platform === "win32") {
      hint =
        "On Windows, open an Administrator PowerShell/Terminal and re-run the command.";
    }
    return new Error(
      `Permission denied (${error.code}) accessing ${targetPath}. ${hint}`
    );
  }
  return error instanceof Error ? error : new Error(String(error));
}

function atomicWriteFile(destPath, content, platform = process.platform) {
  const dir = path.dirname(destPath);
  const base = path.basename(destPath);
  const rand = crypto.randomBytes(6).toString("hex");
  const tmpPath = path.join(
    dir,
    `.${base}.astrapage-tmp-${process.pid}-${rand}`
  );

  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(tmpPath, content);
    fs.renameSync(tmpPath, destPath);
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore cleanup failure after write error.
    }
    throw formatPermissionError(error, destPath, platform);
  }
}

function safeUnlink(targetPath, platform = process.platform) {
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
      return true;
    }
    return false;
  } catch (error) {
    throw formatPermissionError(error, targetPath, platform);
  }
}

export function loadPifontMap(mapPath = resolveDefaultPifontMapPath()) {
  if (!fs.existsSync(mapPath)) {
    throw new Error(`Shared pifont glyph map not found: ${mapPath}`);
  }
  const raw = fs.readFileSync(mapPath, "utf8");
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Invalid pifont glyph map JSON object: ${mapPath}`);
  }

  const keys = Object.keys(parsed).sort((a, b) => Number(a) - Number(b));
  if (keys.length === 0) {
    throw new Error(`Empty pifont glyph map: ${mapPath}`);
  }

  const canonical = {};
  for (const key of keys) {
    if (!/^\d+$/.test(key)) {
      throw new Error(`Non-numeric pifont code "${key}" in ${mapPath}`);
    }
    const glyph = parsed[key];
    if (typeof glyph !== "string" || glyph.length === 0) {
      throw new Error(`Invalid glyph for pifont code "${key}" in ${mapPath}`);
    }
    canonical[key] = glyph;
  }

  return canonical;
}

export function parseInfoPlistVersion(plistXml) {
  const readKey = key => {
    const re = new RegExp(
      `<key>\\s*${escapeRegExp(key)}\\s*</key>\\s*<string>([^<]*)</string>`,
      "i"
    );
    const match = plistXml.match(re);
    return match ? match[1].trim() : "";
  };

  const shortVersion = readKey("CFBundleShortVersionString");
  const bundleVersion = readKey("CFBundleVersion");

  if (shortVersion && bundleVersion && bundleVersion !== shortVersion) {
    return {
      shortVersion,
      bundleVersion,
      displayVersion: `${shortVersion} (${bundleVersion})`,
      slug: sanitizeVersionSlug(`${shortVersion}-${bundleVersion}`),
    };
  }

  const single = shortVersion || bundleVersion || "unknown";
  return {
    shortVersion: shortVersion || single,
    bundleVersion: bundleVersion || "",
    displayVersion: single,
    slug: sanitizeVersionSlug(single),
  };
}

function readInfoPlistVersion(plistPath, platform = process.platform) {
  if (!fs.existsSync(plistPath)) {
    return {
      shortVersion: "unknown",
      bundleVersion: "",
      displayVersion: "unknown",
      slug: "unknown",
    };
  }

  const rawBuf = fs.readFileSync(plistPath);
  let plistText = rawBuf.toString("utf8");
  if (rawBuf.subarray(0, 6).toString("ascii") === "bplist") {
    if (platform === "darwin") {
      try {
        plistText = execFileSync(
          "plutil",
          ["-convert", "xml1", "-o", "-", plistPath],
          { encoding: "utf8", timeout: 5000 }
        );
      } catch {
        return {
          shortVersion: "unknown",
          bundleVersion: "",
          displayVersion: "unknown",
          slug: "unknown",
        };
      }
    } else {
      return {
        shortVersion: "unknown",
        bundleVersion: "",
        displayVersion: "unknown",
        slug: "unknown",
      };
    }
  }

  return parseInfoPlistVersion(plistText);
}

function readElectronVersion(targetPath, appPath) {
  const targetDir = path.dirname(targetPath);
  const candidates = [
    path.join(targetDir, "package.json"),
    path.join(targetDir, "app", "package.json"),
    path.join(targetDir, "appsrc", "package.json"),
    path.join(path.dirname(targetDir), "package.json"),
  ];
  if (appPath) {
    candidates.push(
      path.join(appPath, "resources", "app", "package.json"),
      path.join(appPath, "resources", "package.json"),
      path.join(appPath, "package.json")
    );
  }

  const seen = new Set();
  for (const pkgPath of candidates) {
    const resolved = path.resolve(pkgPath);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    if (!fs.existsSync(resolved)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(resolved, "utf8"));
      if (
        parsed &&
        typeof parsed.version === "string" &&
        parsed.version.trim()
      ) {
        const ver = parsed.version.trim();
        return {
          shortVersion: ver,
          bundleVersion: "",
          displayVersion: ver,
          slug: sanitizeVersionSlug(ver),
        };
      }
    } catch {
      // Ignore malformed package.json and continue probing.
    }
  }

  return {
    shortVersion: "unknown",
    bundleVersion: "",
    displayVersion: "unknown",
    slug: "unknown",
  };
}

export function getDefaultBackupDir({
  platform = process.platform,
  env = process.env,
  homedir = os.homedir(),
} = {}) {
  if (platform === "darwin") {
    return path.join(
      homedir,
      "Library",
      "Application Support",
      "abnerworks.Typora",
      "astrapage-patches"
    );
  }
  if (platform === "win32") {
    const appData = env.APPDATA || path.join(homedir, "AppData", "Roaming");
    return path.join(appData, "Typora", "astrapage-patches");
  }
  return path.join(homedir, ".config", "Typora", "astrapage-patches");
}

function getPlatformCandidates({
  platform = process.platform,
  env = process.env,
  homedir = os.homedir(),
} = {}) {
  if (platform === "darwin") {
    return [
      {
        platformKind: "macos",
        appPath: "/Applications/Typora.app",
        targetPath:
          "/Applications/Typora.app/Contents/Resources/TypeMark/index.html",
      },
      {
        platformKind: "macos",
        appPath: path.join(homedir, "Applications", "Typora.app"),
        targetPath: path.join(
          homedir,
          "Applications",
          "Typora.app",
          "Contents",
          "Resources",
          "TypeMark",
          "index.html"
        ),
      },
    ];
  }

  if (platform === "win32") {
    const programFiles = env.ProgramFiles || "C:\\Program Files";
    const localAppData =
      env.LOCALAPPDATA || path.join(homedir, "AppData", "Local");
    const candidates = [
      {
        platformKind: "windows",
        appPath: path.join(programFiles, "Typora"),
        targetPath: path.join(
          programFiles,
          "Typora",
          "resources",
          "window.html"
        ),
      },
      {
        platformKind: "windows",
        appPath: path.join(programFiles, "Typora"),
        targetPath: path.join(
          programFiles,
          "Typora",
          "resources",
          "app",
          "window.html"
        ),
      },
      {
        platformKind: "windows",
        appPath: path.join(localAppData, "Programs", "Typora"),
        targetPath: path.join(
          localAppData,
          "Programs",
          "Typora",
          "resources",
          "window.html"
        ),
      },
      {
        platformKind: "windows",
        appPath: path.join(localAppData, "Programs", "Typora"),
        targetPath: path.join(
          localAppData,
          "Programs",
          "Typora",
          "resources",
          "app",
          "window.html"
        ),
      },
    ];
    return candidates;
  }

  return [
    {
      platformKind: "linux",
      appPath: "/usr/share/typora",
      targetPath: "/usr/share/typora/resources/window.html",
    },
    {
      platformKind: "linux",
      appPath: "/usr/share/typora",
      targetPath: "/usr/share/typora/resources/app/window.html",
    },
    {
      platformKind: "linux",
      appPath: "/opt/typora",
      targetPath: "/opt/typora/resources/window.html",
    },
    {
      platformKind: "linux",
      appPath: "/opt/typora",
      targetPath: "/opt/typora/resources/app/window.html",
    },
  ];
}

export function detectTyporaInstallation({
  appPath = "",
  targetPath = "",
  backupDir = "",
  platform = process.platform,
  env = process.env,
  homedir = os.homedir(),
  existsSync = fs.existsSync,
} = {}) {
  const resolvedBackupDir = backupDir
    ? path.resolve(backupDir)
    : getDefaultBackupDir({ platform, env, homedir });

  let resolvedTarget = "";
  let resolvedApp = "";
  let platformKind =
    platform === "darwin"
      ? "macos"
      : platform === "win32"
        ? "windows"
        : "linux";

  if (targetPath) {
    resolvedTarget = path.resolve(targetPath);
    if (!existsSync(resolvedTarget)) {
      throw new Error(`Target entry HTML not found: ${resolvedTarget}`);
    }
    const normalized = resolvedTarget.replace(/\\/g, "/");
    if (normalized.endsWith("/Contents/Resources/TypeMark/index.html")) {
      platformKind = "macos";
      resolvedApp = path.resolve(resolvedTarget, "..", "..", "..", "..");
    } else {
      const parentDir = path.dirname(resolvedTarget);
      if (path.basename(parentDir) === "app") {
        resolvedApp = path.resolve(parentDir, "..", "..");
      } else if (path.basename(parentDir) === "resources") {
        resolvedApp = path.resolve(parentDir, "..");
      } else {
        resolvedApp = parentDir;
      }
      if (platformKind === "macos") {
        platformKind = "electron";
      }
    }
  } else if (appPath) {
    resolvedApp = path.resolve(appPath);
    const macCandidate = path.join(
      resolvedApp,
      "Contents",
      "Resources",
      "TypeMark",
      "index.html"
    );
    const winLinuxModern = path.join(resolvedApp, "resources", "window.html");
    const winLinuxLegacy = path.join(
      resolvedApp,
      "resources",
      "app",
      "window.html"
    );

    if (
      resolvedApp.endsWith(".app") ||
      existsSync(macCandidate) ||
      existsSync(path.join(resolvedApp, "Contents", "Info.plist"))
    ) {
      platformKind = "macos";
      resolvedTarget = macCandidate;
      if (!existsSync(resolvedTarget)) {
        throw new Error(
          `macOS Typora entry HTML not found inside app bundle: ${resolvedTarget}`
        );
      }
    } else if (existsSync(winLinuxModern)) {
      platformKind = platform === "win32" ? "windows" : "linux";
      resolvedTarget = winLinuxModern;
    } else if (existsSync(winLinuxLegacy)) {
      platformKind = platform === "win32" ? "windows" : "linux";
      resolvedTarget = winLinuxLegacy;
    } else {
      throw new Error(
        `Could not locate Typora entry HTML under --app ${resolvedApp} (checked Contents/Resources/TypeMark/index.html, resources/window.html, and resources/app/window.html)`
      );
    }
  } else {
    const candidates = getPlatformCandidates({ platform, env, homedir });
    const found = candidates.find(candidate =>
      existsSync(candidate.targetPath)
    );
    if (!found) {
      const checkedList = candidates.map(c => `  - ${c.targetPath}`).join("\n");
      throw new Error(
        `Could not auto-detect Typora installation. Checked:\n${checkedList}\nPass --app <path> or --target <htmlPath> to specify it manually.`
      );
    }
    platformKind = found.platformKind;
    resolvedApp = found.appPath;
    resolvedTarget = found.targetPath;
  }

  const versionInfo =
    platformKind === "macos"
      ? readInfoPlistVersion(
          path.join(resolvedApp, "Contents", "Info.plist"),
          platform
        )
      : readElectronVersion(resolvedTarget, resolvedApp);

  const sidecarPath = path.join(path.dirname(resolvedTarget), SIDECAR_FILENAME);

  return {
    platformKind,
    appPath: resolvedApp,
    targetPath: resolvedTarget,
    sidecarPath,
    backupDir: resolvedBackupDir,
    manifestPath: path.join(resolvedBackupDir, "manifest.json"),
    versionInfo,
  };
}

export function buildPifontBlock(
  dingMap = loadPifontMap(),
  { indent = "", eol = "\n" } = {}
) {
  const mapJson = JSON.stringify(dingMap);
  const lines = [
    PIFONT_START_MARKER,
    "(function () {",
    `  var DING_MAP = ${mapJson};`,
    '  if (typeof MathJax === "undefined" || !MathJax) return;',
    "  MathJax.config = MathJax.config || {};",
    "  MathJax.config.tex = MathJax.config.tex || {};",
    "  var pkgs = MathJax.config.tex.packages;",
    "  if (Array.isArray(pkgs)) {",
    '    if (pkgs.indexOf("pifont") === -1) pkgs.push("pifont");',
    '  } else if (pkgs && typeof pkgs === "object") {',
    '    if (Array.isArray(pkgs["[+]"])) {',
    '      if (pkgs["[+]"].indexOf("pifont") === -1) pkgs["[+]"].push("pifont");',
    "    } else {",
    '      pkgs["[+]"] = ["pifont"];',
    "    }",
    "  } else {",
    '    MathJax.config.tex.packages = { "[+]": ["pifont"] };',
    "  }",
    "  var texInput = MathJax._ && MathJax._.input && MathJax._.input.tex;",
    "  var mapMod = texInput && (texInput.TokenMap || texInput.SymbolMap);",
    "  var CommandMap = mapMod && mapMod.CommandMap;",
    "  var configMod = texInput && texInput.Configuration;",
    "  var Configuration =",
    "    configMod &&",
    '    (typeof configMod.create === "function"',
    "      ? configMod",
    "      : configMod.Configuration);",
    "  if (",
    "    !CommandMap ||",
    "    !Configuration ||",
    '    typeof Configuration.create !== "function"',
    "  ) {",
    "    return;",
    "  }",
    "  var handlerMod = texInput.ConfigurationHandler;",
    "  var handler =",
    "    handlerMod &&",
    '    (typeof handlerMod.get === "function"',
    "      ? handlerMod",
    "      : handlerMod.ConfigurationHandler);",
    '  if (handler && typeof handler.get === "function" && handler.get("pifont")) {',
    "    return;",
    "  }",
    '  new CommandMap("pifont", { ding: "Ding" }, {',
    "    Ding: function (parser, name) {",
    '      var raw = "";',
    "      try {",
    "        var arg = parser.GetArgument(name);",
    '        raw = arg === null || arg === undefined ? "" : String(arg);',
    "      } catch (_err) {",
    "        parser.Push(",
    "          parser.create(",
    '            "token",',
    '            "mtext",',
    '            { mathcolor: "#cc0000" },',
    '            "\\\\ding{" + raw + "}"',
    "          )",
    "        );",
    "        return;",
    "      }",
    "      var key = raw.trim();",
    "      if (",
    "        /^\\d+$/.test(key) &&",
    "        Object.prototype.hasOwnProperty.call(DING_MAP, key)",
    "      ) {",
    '        parser.Push(parser.create("token", "mtext", {}, DING_MAP[key]));',
    "        return;",
    "      }",
    "      parser.Push(",
    "        parser.create(",
    '          "token",',
    '          "mtext",',
    '          { mathcolor: "#cc0000" },',
    '          "\\\\ding{" + raw + "}"',
    "        )",
    "      );",
    "    },",
    "  });",
    '  Configuration.create("pifont", { handler: { macro: ["pifont"] } });',
    "})();",
    PIFONT_END_MARKER,
  ];
  return lines.map(line => `${indent}${line}`).join(eol);
}

export function buildEnhanceBlock({ indent = "" } = {}) {
  return `${indent}${ENHANCE_START_MARKER}${ENHANCE_SCRIPT_TAG}${ENHANCE_END_MARKER}`;
}

export function detectManagedPatches(html) {
  const pifontMatch =
    html.match(PIFONT_MANAGED_LINE_RE) || html.match(PIFONT_MANAGED_INLINE_RE);
  const enhanceMatch =
    html.match(ENHANCE_MANAGED_LINE_RE) ||
    html.match(ENHANCE_MANAGED_INLINE_RE);

  return {
    pifont: {
      present: Boolean(pifontMatch),
      version: pifontMatch ? pifontMatch[1] || "unknown" : null,
      block: pifontMatch ? pifontMatch[0] : "",
    },
    enhance: {
      present: Boolean(enhanceMatch),
      version: enhanceMatch ? enhanceMatch[1] || "unknown" : null,
      block: enhanceMatch ? enhanceMatch[0] : "",
    },
  };
}

export function stripPifontFromHtml(html) {
  if (PIFONT_MANAGED_LINE_RE.test(html)) {
    return html.replace(PIFONT_MANAGED_LINE_RE, "");
  }
  if (PIFONT_MANAGED_INLINE_RE.test(html)) {
    return html.replace(PIFONT_MANAGED_INLINE_RE, "");
  }
  return html;
}

export function stripEnhanceFromHtml(html) {
  if (ENHANCE_MANAGED_LINE_RE.test(html)) {
    return html.replace(ENHANCE_MANAGED_LINE_RE, "");
  }
  if (ENHANCE_MANAGED_INLINE_RE.test(html)) {
    return html.replace(ENHANCE_MANAGED_INLINE_RE, "");
  }
  return html;
}

const REGEX_PRECEDING_KEYWORDS = new Set([
  "return",
  "case",
  "throw",
  "in",
  "instanceof",
  "typeof",
  "void",
  "delete",
  "new",
  "of",
  "else",
  "do",
  "yield",
  "await",
]);
const REGEX_PRECEDING_CHARS = new Set([
  "(",
  "[",
  "{",
  ",",
  ";",
  ":",
  "?",
  "=",
  "!",
  "&",
  "|",
  "^",
  "~",
  "+",
  "-",
  "*",
  "/",
  "%",
  "<",
  ">",
]);

function canStartRegex(prevToken) {
  if (!prevToken) return true;
  if (prevToken.type === "punct") {
    return REGEX_PRECEDING_CHARS.has(prevToken.value);
  }
  if (prevToken.type === "word") {
    return REGEX_PRECEDING_KEYWORDS.has(prevToken.value);
  }
  return false;
}

function skipRegexLiteral(src, startIdx) {
  let i = startIdx + 1;
  let inCharClass = false;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "\n" || ch === "\r") {
      return -1;
    }
    if (ch === "\\") {
      if (i + 1 >= src.length || src[i + 1] === "\n" || src[i + 1] === "\r") {
        return -1;
      }
      i += 2;
      continue;
    }
    if (ch === "[") {
      inCharClass = true;
      i += 1;
      continue;
    }
    if (ch === "]") {
      inCharClass = false;
      i += 1;
      continue;
    }
    if (ch === "/" && !inCharClass) {
      i += 1;
      while (i < src.length && /[a-zA-Z]/.test(src[i])) {
        i += 1;
      }
      return i;
    }
    i += 1;
  }
  return -1;
}

function extractScriptBodies(html) {
  const scripts = [];
  let i = 0;

  while (i < html.length) {
    if (html.startsWith("<!--", i)) {
      const endComment = html.indexOf("-->", i + 4);
      i = endComment === -1 ? html.length : endComment + 3;
      continue;
    }

    if (html[i] === "<" && /^<script(?=[\s/>])/i.test(html.slice(i, i + 8))) {
      let tagEnd = i + 7;
      let attrQuote = "";
      while (tagEnd < html.length) {
        const ch = html[tagEnd];
        if (attrQuote) {
          if (ch === attrQuote) attrQuote = "";
        } else if (ch === '"' || ch === "'") {
          attrQuote = ch;
        } else if (ch === ">") {
          break;
        }
        tagEnd += 1;
      }
      if (tagEnd >= html.length) break;

      const openTag = html.slice(i, tagEnd + 1);
      const isSelfClosing = /\/\s*>$/.test(openTag);
      const typeMatch = openTag.match(
        /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i
      );
      const scriptType = (
        (typeMatch && (typeMatch[1] || typeMatch[2] || typeMatch[3])) ||
        ""
      )
        .trim()
        .toLowerCase();
      const isJsScript =
        !scriptType ||
        scriptType === "text/javascript" ||
        scriptType === "application/javascript" ||
        scriptType === "application/ecmascript" ||
        scriptType === "text/ecmascript" ||
        scriptType === "module";

      const bodyStart = tagEnd + 1;
      if (isSelfClosing) {
        i = bodyStart;
        continue;
      }

      const closeMatch = /<\/script\s*>/i.exec(html.slice(bodyStart));
      const bodyEnd = closeMatch ? bodyStart + closeMatch.index : html.length;
      if (isJsScript) {
        scripts.push({
          tagStart: i,
          bodyStart,
          bodyEnd,
          body: html.slice(bodyStart, bodyEnd),
        });
      }
      i = closeMatch ? bodyEnd + closeMatch[0].length : html.length;
      continue;
    }

    i += 1;
  }

  return scripts;
}

export function detectLegacyPifontPatch(html) {
  const withoutManaged = stripPifontFromHtml(html);
  const scripts = extractScriptBodies(withoutManaged);
  const sources =
    scripts.length > 0 ? scripts.map(s => s.body) : [withoutManaged];
  const hasLegacyConfig = sources.some(src =>
    Boolean(
      findCodeAnchorOutsideComments(
        src,
        new RegExp(LEGACY_CONFIG_RE.source, "g")
      )
    )
  );
  const hasLegacyMathPackage = sources.some(src =>
    Boolean(
      findCodeAnchorOutsideComments(
        src,
        new RegExp(LEGACY_MATH_PACKAGES_RE.source, "g")
      )
    )
  );
  return {
    detected: hasLegacyConfig || hasLegacyMathPackage,
    hasLegacyConfig,
    hasLegacyMathPackage,
  };
}

function findCodeAnchorOutsideComments(src, regex) {
  let i = 0;
  let inLineComment = false;
  let inBlockComment = false;
  let quote = "";
  let prevToken = null;

  while (i < src.length) {
    const ch = src[i];
    const next = src[i + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      i += 1;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }
    if (quote) {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = "";
        prevToken = { type: "literal" };
      }
      i += 1;
      continue;
    }
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      inLineComment = true;
      i += 2;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === "/" && canStartRegex(prevToken)) {
      const regexEnd = skipRegexLiteral(src, i);
      if (regexEnd !== -1) {
        i = regexEnd;
        prevToken = { type: "literal" };
        continue;
      }
    }

    regex.lastIndex = i;
    const match = regex.exec(src);
    if (match && match.index === i) {
      return match;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      let end = i + 1;
      while (end < src.length && /[A-Za-z0-9_$]/.test(src[end])) {
        end += 1;
      }
      prevToken = { type: "word", value: src.slice(i, end) };
      i = end;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let end = i + 1;
      while (end < src.length && /[0-9a-zA-Z._]/.test(src[end])) {
        end += 1;
      }
      prevToken = { type: "literal" };
      i = end;
      continue;
    }

    prevToken = { type: "punct", value: ch };
    i += 1;
  }

  return null;
}

function findMathJaxDefaultReady(html) {
  const scripts = extractScriptBodies(html);
  for (const script of scripts) {
    const anchorRe = /MathJax\.startup\.defaultReady\(\s*\)\s*;?/g;
    const match = findCodeAnchorOutsideComments(script.body, anchorRe);
    if (!match) continue;

    const index = script.bodyStart + match.index;
    const lineStart = html.lastIndexOf("\n", index - 1) + 1;
    const prefixOnLine = html.slice(lineStart, index);
    const onOwnLine = /^[ \t]*$/.test(prefixOnLine);

    return {
      index,
      length: match[0].length,
      lineStart,
      indent: onOwnLine ? prefixOnLine : "",
      onOwnLine,
      script,
    };
  }

  return null;
}

function findLastClosingBodyTag(html) {
  let lastIndex = -1;
  let i = 0;

  while (i < html.length) {
    if (html.startsWith("<!--", i)) {
      const endComment = html.indexOf("-->", i + 4);
      i = endComment === -1 ? html.length : endComment + 3;
      continue;
    }
    if (html[i] === "<" && /^<script(?=[\s/>])/i.test(html.slice(i, i + 8))) {
      let tagEnd = i + 7;
      let attrQuote = "";
      while (tagEnd < html.length) {
        const ch = html[tagEnd];
        if (attrQuote) {
          if (ch === attrQuote) attrQuote = "";
        } else if (ch === '"' || ch === "'") {
          attrQuote = ch;
        } else if (ch === ">") {
          break;
        }
        tagEnd += 1;
      }
      if (tagEnd >= html.length) break;
      const openTag = html.slice(i, tagEnd + 1);
      const bodyStart = tagEnd + 1;
      if (/\/\s*>$/.test(openTag)) {
        i = bodyStart;
        continue;
      }
      const closeMatch = /<\/script\s*>/i.exec(html.slice(bodyStart));
      i = closeMatch
        ? bodyStart + closeMatch.index + closeMatch[0].length
        : html.length;
      continue;
    }
    if (html[i] === "<" && /^<\/body\s*>/i.test(html.slice(i, i + 16))) {
      lastIndex = i;
      const closeEnd = html.indexOf(">", i);
      i = closeEnd === -1 ? html.length : closeEnd + 1;
      continue;
    }
    i += 1;
  }

  if (lastIndex === -1) return null;

  const index = lastIndex;
  const lineStart = html.lastIndexOf("\n", index - 1) + 1;
  const prefixOnLine = html.slice(lineStart, index);
  const onOwnLine = /^[ \t]*$/.test(prefixOnLine);

  return {
    index,
    lineStart,
    indent: onOwnLine ? prefixOnLine : "",
    onOwnLine,
  };
}

function scanTopLevelChunks(src) {
  const rawChunks = [];
  let i = 0;

  const skipWhitespace = pos => {
    let p = pos;
    while (p < src.length && /\s/.test(src[p])) p += 1;
    return p;
  };

  while (i < src.length) {
    i = skipWhitespace(i);
    if (i >= src.length) break;

    if (src[i] === "/" && src[i + 1] === "/") {
      const start = i;
      const nl = src.indexOf("\n", i + 2);
      const end = nl === -1 ? src.length : nl;
      rawChunks.push({
        kind: "comment",
        start,
        end,
        text: src.slice(start, end),
      });
      i = end;
      continue;
    }

    if (src[i] === "/" && src[i + 1] === "*") {
      const start = i;
      const close = src.indexOf("*/", i + 2);
      const end = close === -1 ? src.length : close + 2;
      rawChunks.push({
        kind: "comment",
        start,
        end,
        text: src.slice(start, end),
      });
      i = end;
      continue;
    }

    const start = i;
    let braceDepth = 0;
    let parenDepth = 0;
    let bracketDepth = 0;
    let quote = "";
    let prevToken = null;
    let sawBlockCloseAtZero = false;

    while (i < src.length) {
      const ch = src[i];
      const next = src[i + 1];

      if (quote) {
        if (ch === "\\") {
          i += 2;
          continue;
        }
        if (ch === quote) {
          quote = "";
          prevToken = { type: "literal" };
        }
        i += 1;
        continue;
      }

      if (ch === "/" && next === "/") {
        const nl = src.indexOf("\n", i + 2);
        i = nl === -1 ? src.length : nl + 1;
        continue;
      }
      if (ch === "/" && next === "*") {
        const close = src.indexOf("*/", i + 2);
        i = close === -1 ? src.length : close + 2;
        continue;
      }

      if (ch === "'" || ch === '"' || ch === "`") {
        quote = ch;
        i += 1;
        continue;
      }

      if (ch === "/" && canStartRegex(prevToken)) {
        const regexEnd = skipRegexLiteral(src, i);
        if (regexEnd !== -1) {
          i = regexEnd;
          prevToken = { type: "literal" };
          continue;
        }
      }

      if (ch === "{") {
        braceDepth += 1;
        prevToken = { type: "punct", value: "{" };
        i += 1;
        continue;
      }
      if (ch === "}") {
        braceDepth = Math.max(0, braceDepth - 1);
        prevToken = { type: "punct", value: "}" };
        i += 1;
        if (braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
          const lookahead = skipWhitespace(i);
          if (src[lookahead] === ";") {
            i = lookahead + 1;
            break;
          }
          const rest = src.slice(lookahead);
          if (/^(?:catch|finally|else)\b/.test(rest)) {
            continue;
          }
          sawBlockCloseAtZero = true;
          break;
        }
        continue;
      }
      if (ch === "(") {
        parenDepth += 1;
        prevToken = { type: "punct", value: "(" };
        i += 1;
        continue;
      }
      if (ch === ")") {
        parenDepth = Math.max(0, parenDepth - 1);
        prevToken = { type: "punct", value: ")" };
        i += 1;
        continue;
      }
      if (ch === "[") {
        bracketDepth += 1;
        prevToken = { type: "punct", value: "[" };
        i += 1;
        continue;
      }
      if (ch === "]") {
        bracketDepth = Math.max(0, bracketDepth - 1);
        prevToken = { type: "punct", value: "]" };
        i += 1;
        continue;
      }

      if (
        ch === ";" &&
        braceDepth === 0 &&
        parenDepth === 0 &&
        bracketDepth === 0
      ) {
        i += 1;
        break;
      }

      if (
        ch === "\n" &&
        braceDepth === 0 &&
        parenDepth === 0 &&
        bracketDepth === 0
      ) {
        const lookahead = skipWhitespace(i + 1);
        const curText = src.slice(start, i).trim();
        const nextWord = src.slice(lookahead);
        if (
          curText.length > 0 &&
          !/[=+\-*/.,:?&|(]$/.test(curText) &&
          !/^[.?:[()]/.test(nextWord) &&
          /^(?:const|let|var|new|Configuration|MathJax|try|if|for|while|function|\(\s*(?:function|\()|\/\/|\/\*)/.test(
            nextWord
          )
        ) {
          break;
        }
      }

      if (/[A-Za-z_$]/.test(ch)) {
        let end = i + 1;
        while (end < src.length && /[A-Za-z0-9_$]/.test(src[end])) {
          end += 1;
        }
        prevToken = { type: "word", value: src.slice(i, end) };
        i = end;
        continue;
      }
      if (/[0-9]/.test(ch)) {
        let end = i + 1;
        while (end < src.length && /[0-9a-zA-Z._]/.test(src[end])) {
          end += 1;
        }
        prevToken = { type: "literal" };
        i = end;
        continue;
      }
      if (!/\s/.test(ch)) {
        prevToken = { type: "punct", value: ch };
      }

      i += 1;
    }

    if (sawBlockCloseAtZero || i > start) {
      rawChunks.push({
        kind: "statement",
        start,
        end: i,
        text: src.slice(start, i),
      });
    }
  }

  return rawChunks;
}

function findEnclosingBraceStart(scriptText, targetOffset) {
  const braceStack = [];
  let i = 0;
  let quote = "";
  let prevToken = null;

  while (i < targetOffset && i < scriptText.length) {
    const ch = scriptText[i];
    const next = scriptText[i + 1];

    if (quote) {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = "";
        prevToken = { type: "literal" };
      }
      i += 1;
      continue;
    }
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      const nl = scriptText.indexOf("\n", i + 2);
      i = nl === -1 ? targetOffset : nl + 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      const close = scriptText.indexOf("*/", i + 2);
      i = close === -1 ? targetOffset : close + 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === "/" && canStartRegex(prevToken)) {
      const regexEnd = skipRegexLiteral(scriptText, i);
      if (regexEnd !== -1) {
        i = regexEnd;
        prevToken = { type: "literal" };
        continue;
      }
    }
    if (ch === "{") {
      braceStack.push(i);
      prevToken = { type: "punct", value: "{" };
      i += 1;
      continue;
    }
    if (ch === "}") {
      braceStack.pop();
      prevToken = { type: "punct", value: "}" };
      i += 1;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let end = i + 1;
      while (end < targetOffset && /[A-Za-z0-9_$]/.test(scriptText[end])) {
        end += 1;
      }
      prevToken = { type: "word", value: scriptText.slice(i, end) };
      i = end;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let end = i + 1;
      while (end < targetOffset && /[0-9a-zA-Z._]/.test(scriptText[end])) {
        end += 1;
      }
      prevToken = { type: "literal" };
      i = end;
      continue;
    }
    prevToken = { type: "punct", value: ch };
    i += 1;
  }

  return braceStack.length > 0 ? braceStack[braceStack.length - 1] : -1;
}

function removeLegacyMathPackage(html) {
  const scripts = extractScriptBodies(html);
  if (scripts.length === 0) {
    return { html, changed: false };
  }

  let changed = false;
  let result = "";
  let cursor = 0;

  for (const script of scripts) {
    result += html.slice(cursor, script.bodyStart);
    const updatedBody = script.body.replace(
      /(mathPackages\s*=\s*\[)([^\]]*)(\])/g,
      (full, prefix, inner, suffix) => {
        if (!/['"]pifont['"]/.test(inner)) {
          return full;
        }
        let nextInner = inner.replace(/,\s*['"]pifont['"]/g, "");
        if (nextInner === inner) {
          nextInner = inner.replace(/['"]pifont['"]\s*,\s*/g, "");
        }
        if (nextInner === inner) {
          nextInner = inner.replace(/\s*['"]pifont['"]\s*/g, "");
        }
        if (nextInner !== inner) {
          changed = true;
        }
        return `${prefix}${nextInner}${suffix}`;
      }
    );
    result += updatedBody;
    cursor = script.bodyEnd;
  }

  result += html.slice(cursor);
  return { html: result, changed };
}

export function stripLegacyPifontPatch(html) {
  let working = stripPifontFromHtml(html);
  const pkgResult = removeLegacyMathPackage(working);
  working = pkgResult.html;

  let removedLegacyBlock = false;
  const anchor = findMathJaxDefaultReady(working);
  const configMatch =
    anchor && anchor.script
      ? findCodeAnchorOutsideComments(
          anchor.script.body,
          new RegExp(LEGACY_CONFIG_RE.source, "g")
        )
      : null;

  if (!anchor && detectLegacyPifontPatch(working).hasLegacyConfig) {
    throw new Error(
      "Found unmanaged legacy `pifont` patch, but could not locate `MathJax.startup.defaultReady();` to strip it safely. Restore your pristine backup manually first."
    );
  }

  if (anchor && configMatch) {
    const scriptTagEndIdx = anchor.script.bodyStart;
    const scriptBody = anchor.script.body;
    const relAnchor = anchor.index - scriptTagEndIdx;
    const relConfig = configMatch.index;

    if (relConfig > relAnchor) {
      throw new Error(
        "Unmanaged legacy `pifont` patch is not located before `MathJax.startup.defaultReady();`. Restore your pristine backup manually before running apply."
      );
    }

    const enclosingBrace = findEnclosingBraceStart(scriptBody, relAnchor);
    const regionStart = enclosingBrace === -1 ? 0 : enclosingBrace + 1;
    const relAnchorLineStart = Math.max(
      regionStart,
      anchor.lineStart - scriptTagEndIdx
    );
    const regionText = scriptBody.slice(regionStart, relAnchorLineStart);
    const chunks = scanTopLevelChunks(regionText);

    const relConfigInRegion = relConfig - regionStart;
    const targetIdx = chunks.findIndex(
      chunk =>
        relConfigInRegion >= chunk.start && relConfigInRegion <= chunk.end
    );

    if (targetIdx === -1) {
      throw new Error(
        "Unable to safely isolate the legacy `pifont` statement block. Restore your pristine backup manually before running apply."
      );
    }

    let firstIdx = targetIdx;
    let lastIdx = targetIdx;

    while (firstIdx > 0) {
      const prev = chunks[firstIdx - 1];
      const matches =
        prev.kind === "comment"
          ? LEGACY_COMMENT_HINT_RE.test(prev.text)
          : LEGACY_STATEMENT_HINT_RE.test(prev.text);
      if (!matches) break;
      firstIdx -= 1;
    }

    while (lastIdx + 1 < chunks.length) {
      const next = chunks[lastIdx + 1];
      const matches =
        next.kind === "comment"
          ? LEGACY_COMMENT_HINT_RE.test(next.text)
          : LEGACY_STATEMENT_HINT_RE.test(next.text);
      if (!matches) break;
      lastIdx += 1;
    }

    let cutStart = scriptTagEndIdx + regionStart + chunks[firstIdx].start;
    let cutEnd = scriptTagEndIdx + regionStart + chunks[lastIdx].end;

    const firstLineStart = working.lastIndexOf("\n", cutStart - 1) + 1;
    if (/^[ \t]*$/.test(working.slice(firstLineStart, cutStart))) {
      cutStart = firstLineStart;
    }

    const trailingBetween = working.slice(cutEnd, anchor.lineStart);
    if (/^[ \t\r\n]*$/.test(trailingBetween)) {
      cutEnd = anchor.lineStart;
    } else {
      const afterEnd = working.slice(cutEnd);
      const eolMatch = afterEnd.match(/^[ \t]*\r?\n/);
      if (eolMatch) {
        cutEnd += eolMatch[0].length;
      }
    }

    working = working.slice(0, cutStart) + working.slice(cutEnd);
    removedLegacyBlock = true;
  }

  const remaining = detectLegacyPifontPatch(working);
  if (remaining.detected) {
    throw new Error(
      "Legacy `pifont` patch could not be stripped completely. Please restore your pristine Typora HTML backup manually first."
    );
  }

  if (!findMathJaxDefaultReady(working)) {
    throw new Error(
      "Internal safety check failed: `MathJax.startup.defaultReady();` disappeared during legacy migration. Aborting without modifying disk."
    );
  }

  return {
    html: working,
    removedLegacyMathPackage: pkgResult.changed,
    removedLegacyBlock,
  };
}

export function applyPifontToHtml(html, dingMap = loadPifontMap()) {
  const eol = detectEol(html);
  const managedLineMatch = html.match(PIFONT_MANAGED_LINE_RE);
  if (managedLineMatch) {
    const indentMatch = managedLineMatch[0].match(/^([ \t]*)/);
    const indent = indentMatch ? indentMatch[1] : "";
    const hadTrailingNewline = /\r?\n$/.test(managedLineMatch[0]);
    const replacement = `${buildPifontBlock(dingMap, { indent, eol })}${hadTrailingNewline ? eol : ""}`;
    return html.replace(PIFONT_MANAGED_LINE_RE, replacement);
  }

  const managedInlineMatch = html.match(PIFONT_MANAGED_INLINE_RE);
  if (managedInlineMatch) {
    const replacement = buildPifontBlock(dingMap, { indent: "", eol });
    return html.replace(PIFONT_MANAGED_INLINE_RE, replacement);
  }

  const anchor = findMathJaxDefaultReady(html);
  if (!anchor) {
    throw new Error(
      "Could not find `MathJax.startup.defaultReady();` anchor in Typora entry HTML. Typora may have changed its MathJax initialization layout."
    );
  }

  if (anchor.onOwnLine) {
    const block = buildPifontBlock(dingMap, { indent: anchor.indent, eol });
    return (
      html.slice(0, anchor.lineStart) +
      block +
      eol +
      html.slice(anchor.lineStart)
    );
  }

  const block = buildPifontBlock(dingMap, { indent: "", eol });
  return html.slice(0, anchor.index) + block + eol + html.slice(anchor.index);
}

export function applyEnhanceToHtml(html) {
  const eol = detectEol(html);
  const managedLineMatch = html.match(ENHANCE_MANAGED_LINE_RE);
  if (managedLineMatch) {
    const indentMatch = managedLineMatch[0].match(/^([ \t]*)/);
    const indent = indentMatch ? indentMatch[1] : "";
    const hadTrailingNewline = /\r?\n$/.test(managedLineMatch[0]);
    const replacement = `${buildEnhanceBlock({ indent })}${hadTrailingNewline ? eol : ""}`;
    return html.replace(ENHANCE_MANAGED_LINE_RE, replacement);
  }

  const managedInlineMatch = html.match(ENHANCE_MANAGED_INLINE_RE);
  if (managedInlineMatch) {
    const replacement = buildEnhanceBlock({ indent: "" });
    return html.replace(ENHANCE_MANAGED_INLINE_RE, replacement);
  }

  const bodyTag = findLastClosingBodyTag(html);
  if (!bodyTag) {
    throw new Error(
      "Could not find closing `</body>` tag in Typora entry HTML."
    );
  }

  if (bodyTag.onOwnLine) {
    const block = buildEnhanceBlock({ indent: bodyTag.indent });
    return (
      html.slice(0, bodyTag.lineStart) +
      block +
      eol +
      html.slice(bodyTag.lineStart)
    );
  }

  const block = buildEnhanceBlock({ indent: "" });
  return html.slice(0, bodyTag.index) + block + html.slice(bodyTag.index);
}

function readManifest(manifestPath) {
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    return null;
  }
}

function writeManifest(manifestPath, manifest, platform = process.platform) {
  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  atomicWriteFile(manifestPath, Buffer.from(json, "utf8"), platform);
}

function checkMacOsCodesign(install, hostPlatform = process.platform) {
  if (install.platformKind !== "macos") {
    return { status: "not-applicable", detail: "non-macOS installation" };
  }
  if (hostPlatform !== "darwin") {
    return { status: "unavailable", detail: "non-macOS host" };
  }
  if (!install.appPath || !fs.existsSync(install.appPath)) {
    return { status: "unavailable", detail: "app bundle path not found" };
  }
  try {
    execFileSync(
      "codesign",
      ["--verify", "--deep", "--strict", install.appPath],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 8000,
      }
    );
    return { status: "valid", detail: "signature intact" };
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return { status: "unavailable", detail: "codesign CLI not found" };
    }
    const stderr =
      error && typeof error === "object" && "stderr" in error
        ? String(error.stderr || "").trim()
        : "";
    const firstLine = stderr.split(/\r?\n/)[0] || "signature modified/invalid";
    return { status: "invalid", detail: firstLine };
  }
}

export function createSimpleDiff(beforeText, afterText, label = "target.html") {
  if (beforeText === afterText) return "(no HTML changes)";
  const beforeLines = beforeText.replace(/\r\n?/g, "\n").split("\n");
  const afterLines = afterText.replace(/\r\n?/g, "\n").split("\n");

  let prefix = 0;
  while (
    prefix < beforeLines.length &&
    prefix < afterLines.length &&
    beforeLines[prefix] === afterLines[prefix]
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < beforeLines.length - prefix &&
    suffix < afterLines.length - prefix &&
    beforeLines[beforeLines.length - 1 - suffix] ===
      afterLines[afterLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const contextStart = Math.max(0, prefix - 2);
  const removedEnd = beforeLines.length - suffix;
  const addedEnd = afterLines.length - suffix;
  const contextAfterEnd = Math.min(afterLines.length, addedEnd + 2);

  const lines = [
    `--- a/${label}`,
    `+++ b/${label}`,
    `@@ -${contextStart + 1},${Math.max(0, removedEnd - contextStart + Math.min(2, suffix))} +${contextStart + 1},${Math.max(0, addedEnd - contextStart + Math.min(2, suffix))} @@`,
  ];

  for (let i = contextStart; i < prefix; i += 1) {
    lines.push(` ${beforeLines[i]}`);
  }
  const removedCount = removedEnd - prefix;
  for (let i = prefix; i < removedEnd; i += 1) {
    if (i - prefix < 16 || removedCount <= 20) {
      lines.push(`-${beforeLines[i]}`);
    } else if (i - prefix === 16) {
      lines.push(`-... (${removedCount - 16} more removed lines)`);
    }
  }
  const addedCount = addedEnd - prefix;
  for (let i = prefix; i < addedEnd; i += 1) {
    if (i - prefix < 16 || addedCount <= 20) {
      lines.push(`+${afterLines[i]}`);
    } else if (i - prefix === 16) {
      lines.push(`+... (${addedCount - 16} more added lines)`);
    }
  }
  for (let i = addedEnd; i < contextAfterEnd; i += 1) {
    lines.push(` ${afterLines[i]}`);
  }

  return lines.join("\n");
}

function getBackupIntegrity(manifest) {
  if (!manifest || !manifest.backupPath) {
    return { status: "none", detail: "no backup recorded yet" };
  }
  if (!fs.existsSync(manifest.backupPath)) {
    return { status: "missing", detail: `missing ${manifest.backupPath}` };
  }
  const actualSha = computeFileSha256(manifest.backupPath);
  if (manifest.originalSha256 && actualSha !== manifest.originalSha256) {
    return {
      status: "corrupted",
      detail: `expected ${manifest.originalSha256.slice(0, 12)}, got ${actualSha.slice(0, 12)}`,
    };
  }
  return {
    status: "ok",
    detail: `${manifest.backupPath} (sha256:${actualSha.slice(0, 12)})`,
  };
}

function isWipedByUpgrade(manifest, currentVersion, currentSha256, managed) {
  if (!manifest) return false;
  const previouslyEnabled = Boolean(
    manifest.patches &&
    ((manifest.patches.pifont && manifest.patches.pifont.enabled) ||
      (manifest.patches.enhance && manifest.patches.enhance.enabled))
  );
  if (!previouslyEnabled) return false;
  if (managed.pifont.present || managed.enhance.present) return false;

  const versionChanged =
    Boolean(manifest.typoraVersion) &&
    manifest.typoraVersion !== "unknown" &&
    currentVersion !== "unknown" &&
    manifest.typoraVersion !== currentVersion;
  const hashChangedFromPatched =
    Boolean(manifest.patchedSha256) && currentSha256 !== manifest.patchedSha256;

  return versionChanged || hashChangedFromPatched;
}

function buildScopeSummaryLines(install) {
  return [
    "Modification Scope & Mechanism:",
    `  - Target HTML : ${install.targetPath}`,
    `  - --pifont    : Injects ${PIFONT_START_MARKER} ... ${PIFONT_END_MARKER} immediately before MathJax.startup.defaultReady(); (dynamic MathJax.config.tex.packages + 46-entry pifont-map.json)`,
    `  - --enhance   : Copies ${SIDECAR_FILENAME} sidecar to ${install.sidecarPath} and injects ${ENHANCE_START_MARKER}${ENHANCE_SCRIPT_TAG}${ENHANCE_END_MARKER} before </body>`,
    `  - Backups     : Version-stamped pristine HTML + manifest.json under ${install.backupDir}`,
    "  - Untouched   : All other Typora files, themes, preferences, and repository docs are never modified.",
  ];
}

export function inspectTyporaState({
  appPath = "",
  targetPath = "",
  backupDir = "",
  pifontMapPath = resolveDefaultPifontMapPath(),
  enhanceScriptPath = resolveDefaultEnhanceScriptPath(),
  platform = process.platform,
  env = process.env,
  homedir = os.homedir(),
} = {}) {
  const install = detectTyporaInstallation({
    appPath,
    targetPath,
    backupDir,
    platform,
    env,
    homedir,
  });

  const dingMap = loadPifontMap(pifontMapPath);
  const currentBuf = fs.readFileSync(install.targetPath);
  const currentHtml = currentBuf.toString("utf8");
  const currentSha256 = computeSha256(currentBuf);
  const managed = detectManagedPatches(currentHtml);
  const legacy = detectLegacyPifontPatch(currentHtml);
  const manifest = readManifest(install.manifestPath);
  const wipedByUpgrade = isWipedByUpgrade(
    manifest,
    install.versionInfo.displayVersion,
    currentSha256,
    managed
  );

  const expectedPifontHtml = (() => {
    try {
      return applyPifontToHtml(currentHtml, dingMap);
    } catch {
      return null;
    }
  })();

  let pifontState = "not-installed";
  let pifontDetail = "not installed";
  if (legacy.detected) {
    pifontState = "legacy-unmanaged";
    pifontDetail =
      "unmanaged legacy pifont patch detected outside AstraPage sentinels";
  } else if (managed.pifont.present) {
    if (expectedPifontHtml !== null && expectedPifontHtml === currentHtml) {
      pifontState = "installed";
      pifontDetail = `managed (${managed.pifont.version}, ${Object.keys(dingMap).length} glyphs, up to date)`;
    } else {
      pifontState = "stale";
      pifontDetail = `managed (${managed.pifont.version}), differs from current pifont-map.json/template — re-run apply --pifont`;
    }
  } else if (
    wipedByUpgrade &&
    manifest &&
    manifest.patches &&
    manifest.patches.pifont &&
    manifest.patches.pifont.enabled
  ) {
    pifontState = "wiped-by-upgrade";
    pifontDetail = `wiped by Typora upgrade (${manifest.typoraVersion} -> ${install.versionInfo.displayVersion}) — re-run apply --pifont`;
  }

  const repoSidecarExists = fs.existsSync(enhanceScriptPath);
  const repoSidecarSha256 = repoSidecarExists
    ? computeFileSha256(enhanceScriptPath)
    : null;
  const installedSidecarExists = fs.existsSync(install.sidecarPath);
  const installedSidecarSha256 = installedSidecarExists
    ? computeFileSha256(install.sidecarPath)
    : null;

  let sidecarStatus = "not-installed";
  if (installedSidecarExists) {
    if (!repoSidecarSha256) {
      sidecarStatus = "present";
    } else if (installedSidecarSha256 === repoSidecarSha256) {
      sidecarStatus = "fresh";
    } else {
      sidecarStatus = "outdated";
    }
  } else if (managed.enhance.present) {
    sidecarStatus = "missing";
  }

  const expectedEnhanceHtml = (() => {
    try {
      return applyEnhanceToHtml(currentHtml);
    } catch {
      return null;
    }
  })();

  let enhanceState = "not-installed";
  let enhanceDetail = "not installed";
  if (managed.enhance.present) {
    if (sidecarStatus === "missing") {
      enhanceState = "stale";
      enhanceDetail = `HTML tag present (${managed.enhance.version}), but sidecar ${SIDECAR_FILENAME} is missing — re-run apply --enhance`;
    } else if (sidecarStatus === "outdated") {
      enhanceState = "stale";
      enhanceDetail = `HTML tag present (${managed.enhance.version}), but sidecar ${SIDECAR_FILENAME} SHA-256 is outdated — re-run apply --enhance`;
    } else if (
      expectedEnhanceHtml !== null &&
      expectedEnhanceHtml !== currentHtml
    ) {
      enhanceState = "stale";
      enhanceDetail = `HTML tag (${managed.enhance.version}) differs from current template — re-run apply --enhance`;
    } else {
      enhanceState = "installed";
      enhanceDetail = `managed (${managed.enhance.version}), sidecar fresh (sha256:${installedSidecarSha256 ? installedSidecarSha256.slice(0, 12) : "n/a"})`;
    }
  } else if (
    wipedByUpgrade &&
    manifest &&
    manifest.patches &&
    manifest.patches.enhance &&
    manifest.patches.enhance.enabled
  ) {
    enhanceState = "wiped-by-upgrade";
    enhanceDetail = `wiped by Typora upgrade (${manifest.typoraVersion} -> ${install.versionInfo.displayVersion}) — re-run apply --enhance`;
  } else if (installedSidecarExists) {
    enhanceDetail = `not linked in HTML (orphaned sidecar exists at ${install.sidecarPath})`;
  }

  const backupIntegrity = getBackupIntegrity(manifest);
  const codesign = checkMacOsCodesign(install, platform);

  return {
    install,
    dingMap,
    currentBuf,
    currentHtml,
    currentSha256,
    managed,
    legacy,
    manifest,
    wipedByUpgrade,
    pifont: {
      state: pifontState,
      detail: pifontDetail,
    },
    enhance: {
      state: enhanceState,
      detail: enhanceDetail,
      sidecarStatus,
      repoSidecarSha256,
      installedSidecarSha256,
    },
    backupIntegrity,
    codesign,
  };
}

export function runStatus(options = {}) {
  const state = inspectTyporaState(options);
  const lines = [
    "AstraPage Typora Patch Status",
    "=============================",
    `Platform       : ${state.install.platformKind}`,
    `Typora App     : ${state.install.appPath}`,
    `Typora Version : ${state.install.versionInfo.displayVersion}`,
    `Target HTML    : ${state.install.targetPath}`,
    `Target SHA-256 : ${state.currentSha256.slice(0, 16)}...`,
    `Backup Dir     : ${state.install.backupDir}`,
    `Backup State   : ${state.backupIntegrity.status} (${state.backupIntegrity.detail})`,
    `macOS Codesign : ${state.codesign.status} (${state.codesign.detail})`,
    "",
    "Patch States:",
    `  - pifont  : ${state.pifont.state} — ${state.pifont.detail}`,
    `  - enhance : ${state.enhance.state} — ${state.enhance.detail}`,
  ];

  if (state.wipedByUpgrade && state.manifest) {
    lines.push(
      "",
      `Upgrade Notice : wiped-by-upgrade (Typora changed from ${state.manifest.typoraVersion} to ${state.install.versionInfo.displayVersion}; previous patches were cleared by Typora's installer).`,
      "  Next step    : Re-run `apply --pifont`, `apply --enhance`, or `apply --all` to create a fresh version-stamped backup and re-apply patches."
    );
  }

  if (state.legacy.detected) {
    lines.push(
      "",
      "Legacy Patch Notice (pifont: legacy-unmanaged):",
      "  An unmanaged `pifont` patch (for example from a manual Python script) was detected outside AstraPage sentinel markers.",
      "  Option 1 (same Typora version backup): Restore your backup first, e.g.:",
      `    cp ~/Downloads/typora-index.html.bak "${state.install.targetPath}"`,
      "  Option 2 (in-place migration): Run with --migrate-legacy:",
      `    ${getCliHintCommand()} apply --pifont --migrate-legacy`
    );
  }

  lines.push("", ...buildScopeSummaryLines(state.install));

  return {
    state,
    output: lines.join("\n"),
  };
}

function getBackupPathFor(backupDir, versionSlug, origSha256, targetPath) {
  const folder = `${sanitizeVersionSlug(versionSlug)}-${origSha256.slice(0, 8)}`;
  return path.join(backupDir, "backups", folder, path.basename(targetPath));
}

function appendHistoryEntry(existingHistory, entry) {
  const history = Array.isArray(existingHistory) ? [...existingHistory] : [];
  const exists = history.some(
    item =>
      item &&
      item.originalSha256 === entry.originalSha256 &&
      item.backupPath === entry.backupPath
  );
  if (!exists) {
    history.push(entry);
  }
  return history;
}

export function runApply(options = {}) {
  const {
    pifont = false,
    enhance = false,
    all = false,
    migrateLegacy = false,
    dryRun = false,
    enhanceScriptPath = resolveDefaultEnhanceScriptPath(),
    pifontMapPath = resolveDefaultPifontMapPath(),
    platform = process.platform,
  } = options;

  const enablePifont = Boolean(all || pifont);
  const enableEnhance = Boolean(all || enhance);

  if (!enablePifont && !enableEnhance) {
    throw new Error(
      "No patch selected for `apply`. Pass at least one of: --pifont, --enhance, or --all."
    );
  }

  const state = inspectTyporaState({
    ...options,
    enhanceScriptPath,
    pifontMapPath,
    platform,
  });

  if (enableEnhance && !fs.existsSync(enhanceScriptPath)) {
    throw new Error(`Enhancer source script not found: ${enhanceScriptPath}`);
  }

  let workingHtml = state.currentHtml;
  let migratedLegacy = false;

  if (enablePifont && state.legacy.detected) {
    if (!migrateLegacy) {
      throw new Error(
        [
          "Refusing to double-inject `--pifont`: an unmanaged legacy `pifont` patch (Configuration.create('pifont', ...) / mathPackages) is already present outside AstraPage sentinel markers.",
          "Choose one of the following safe paths:",
          `  1. If you have a backup from this exact Typora version (${state.install.versionInfo.displayVersion}), restore it first:`,
          `     cp ~/Downloads/typora-index.html.bak "${state.install.targetPath}"`,
          "  2. Or let AstraPage cleanly migrate the legacy patch in place:",
          `     ${getCliHintCommand()} apply --pifont --migrate-legacy`,
        ].join("\n")
      );
    }
    const stripped = stripLegacyPifontPatch(workingHtml);
    workingHtml = stripped.html;
    migratedLegacy = true;
  }

  const existingManifest = state.manifest;
  const currentMatchesManifestHtml = Boolean(
    existingManifest &&
    (state.currentSha256 === existingManifest.patchedSha256 ||
      state.currentSha256 === existingManifest.originalSha256)
  );
  const sameVersionManagedManifest = Boolean(
    existingManifest &&
    existingManifest.targetPath === state.install.targetPath &&
    existingManifest.typoraVersion ===
      state.install.versionInfo.displayVersion &&
    existingManifest.backupPath &&
    fs.existsSync(existingManifest.backupPath) &&
    existingManifest.originalSha256 &&
    computeFileSha256(existingManifest.backupPath) ===
      existingManifest.originalSha256 &&
    currentMatchesManifestHtml &&
    !state.wipedByUpgrade &&
    !migratedLegacy
  );

  let pristineBuf;
  let originalSha256;
  let backupPath;
  let needsBackupWrite = false;

  if (sameVersionManagedManifest) {
    backupPath = existingManifest.backupPath;
    originalSha256 = existingManifest.originalSha256;
    pristineBuf = fs.readFileSync(backupPath);
  } else {
    let pristineHtml = workingHtml;
    if (state.managed.pifont.present) {
      pristineHtml = stripPifontFromHtml(pristineHtml);
    }
    if (state.managed.enhance.present) {
      pristineHtml = stripEnhanceFromHtml(pristineHtml);
    }
    pristineBuf =
      pristineHtml === state.currentHtml
        ? state.currentBuf
        : Buffer.from(pristineHtml, "utf8");
    originalSha256 = computeSha256(pristineBuf);
    backupPath = getBackupPathFor(
      state.install.backupDir,
      state.install.versionInfo.slug,
      originalSha256,
      state.install.targetPath
    );
    if (fs.existsSync(backupPath)) {
      const existingBakSha = computeFileSha256(backupPath);
      if (existingBakSha !== originalSha256) {
        throw new Error(
          `Existing backup at ${backupPath} has unexpected SHA-256 (${existingBakSha.slice(0, 12)} !== ${originalSha256.slice(0, 12)}). Refusing to overwrite existing version backup.`
        );
      }
      needsBackupWrite = false;
    } else {
      needsBackupWrite = true;
    }
  }

  let nextHtml = workingHtml;
  if (enablePifont) {
    nextHtml = applyPifontToHtml(nextHtml, state.dingMap);
  }
  if (enableEnhance) {
    nextHtml = applyEnhanceToHtml(nextHtml);
  }

  const nextHtmlBuf = Buffer.from(nextHtml, "utf8");
  const patchedSha256 = computeSha256(nextHtmlBuf);
  const htmlChanged = !nextHtmlBuf.equals(state.currentBuf);

  const nextManaged = detectManagedPatches(nextHtml);
  const pifontFinalEnabled = nextManaged.pifont.present;
  const enhanceFinalEnabled = nextManaged.enhance.present;

  let sidecarBuf = null;
  let sidecarSha256 = null;
  let sidecarChanged = false;
  if (enableEnhance) {
    sidecarBuf = fs.readFileSync(enhanceScriptPath);
    sidecarSha256 = computeSha256(sidecarBuf);
    sidecarChanged =
      !fs.existsSync(state.install.sidecarPath) ||
      computeFileSha256(state.install.sidecarPath) !== sidecarSha256;
  } else if (enhanceFinalEnabled && fs.existsSync(state.install.sidecarPath)) {
    sidecarSha256 = computeFileSha256(state.install.sidecarPath);
  }

  const pifontMapSha256 = computeSha256(JSON.stringify(state.dingMap));
  const nowIso = new Date().toISOString();
  const nextManifest = {
    schemaVersion: 1,
    updatedAt: nowIso,
    targetPath: state.install.targetPath,
    appPath: state.install.appPath,
    platformKind: state.install.platformKind,
    typoraVersion: state.install.versionInfo.displayVersion,
    versionSlug: state.install.versionInfo.slug,
    originalSha256,
    backupPath,
    patchedSha256,
    migratedFromLegacy:
      migratedLegacy ||
      Boolean(existingManifest && existingManifest.migratedFromLegacy),
    patches: {
      pifont: {
        enabled: pifontFinalEnabled,
        version: pifontFinalEnabled ? PATCH_VERSION : null,
        mapSha256: pifontFinalEnabled ? pifontMapSha256 : null,
      },
      enhance: {
        enabled: enhanceFinalEnabled,
        version: enhanceFinalEnabled ? PATCH_VERSION : null,
        sidecarPath: enhanceFinalEnabled ? state.install.sidecarPath : null,
        sidecarSha256: enhanceFinalEnabled ? sidecarSha256 : null,
      },
    },
    sidecarPath: enhanceFinalEnabled ? state.install.sidecarPath : null,
    sidecarSha256: enhanceFinalEnabled ? sidecarSha256 : null,
    history: appendHistoryEntry(existingManifest && existingManifest.history, {
      typoraVersion: state.install.versionInfo.displayVersion,
      versionSlug: state.install.versionInfo.slug,
      originalSha256,
      backupPath,
      createdAt: nowIso,
    }),
  };

  const actions = [];
  if (migratedLegacy) {
    actions.push(
      "Strip unmanaged legacy `pifont` patch (mathPackages entry + legacy pifont block)"
    );
  }
  if (needsBackupWrite) {
    actions.push(
      `Create version-stamped pristine backup: ${backupPath} (sha256:${originalSha256.slice(0, 12)})`
    );
  } else {
    actions.push(
      `Reuse existing verified pristine backup: ${backupPath} (sha256:${originalSha256.slice(0, 12)})`
    );
  }
  if (htmlChanged) {
    actions.push(
      `Update entry HTML: ${state.install.targetPath} (sha256:${patchedSha256.slice(0, 12)})`
    );
  } else {
    actions.push(
      `Entry HTML already up to date: ${state.install.targetPath} (no write needed)`
    );
  }
  if (enableEnhance) {
    if (sidecarChanged) {
      actions.push(
        `Write sidecar script: ${state.install.sidecarPath} (sha256:${sidecarSha256.slice(0, 12)})`
      );
    } else {
      actions.push(
        `Sidecar already up to date: ${state.install.sidecarPath} (no write needed)`
      );
    }
  }
  actions.push(`Update manifest: ${state.install.manifestPath}`);

  const diffText = createSimpleDiff(
    state.currentHtml,
    nextHtml,
    path.basename(state.install.targetPath)
  );

  if (dryRun) {
    const lines = [
      "[DRY-RUN] Planned AstraPage Typora Patch Operations (no files modified)",
      "======================================================================",
      ...buildScopeSummaryLines(state.install),
      "",
      "Planned Actions:",
      ...actions.map(action => `  - ${action}`),
      "",
      "HTML Diff Preview:",
      diffText,
    ];
    return {
      changed: htmlChanged || sidecarChanged || needsBackupWrite,
      dryRun: true,
      migratedLegacy,
      manifest: nextManifest,
      output: lines.join("\n"),
    };
  }

  if (needsBackupWrite) {
    atomicWriteFile(backupPath, pristineBuf, platform);
  }
  if (enableEnhance && sidecarChanged && sidecarBuf) {
    atomicWriteFile(state.install.sidecarPath, sidecarBuf, platform);
  }
  if (htmlChanged) {
    atomicWriteFile(state.install.targetPath, nextHtmlBuf, platform);
  }
  writeManifest(state.install.manifestPath, nextManifest, platform);

  const lines = [
    htmlChanged || sidecarChanged || needsBackupWrite
      ? "Applied AstraPage Typora patches successfully."
      : "AstraPage Typora patches are already up to date (idempotent no-op).",
    `Typora Version : ${state.install.versionInfo.displayVersion}`,
    `Target HTML    : ${state.install.targetPath}`,
    `Active Patches : pifont=${pifontFinalEnabled ? "enabled" : "off"}, enhance=${enhanceFinalEnabled ? "enabled" : "off"}`,
    `Backup         : ${backupPath}`,
    `Manifest       : ${state.install.manifestPath}`,
  ];
  if (state.install.platformKind === "macos") {
    lines.push(
      "macOS Note     : Restart Typora to load changes. Before upgrading Typora, run `restore --all` to return to clean pre-patch state."
    );
  } else {
    lines.push(
      "Note           : Restart Typora to load changes. Re-run `apply` after future Typora upgrades."
    );
  }

  return {
    changed: htmlChanged || sidecarChanged || needsBackupWrite,
    dryRun: false,
    migratedLegacy,
    manifest: nextManifest,
    output: lines.join("\n"),
  };
}

export function runRestore(options = {}) {
  const {
    pifont = false,
    enhance = false,
    all = false,
    force = false,
    dryRun = false,
    platform = process.platform,
  } = options;

  const restoreAllRequested = Boolean(all || (!pifont && !enhance));
  const removePifont = restoreAllRequested || Boolean(pifont);
  const removeEnhance = restoreAllRequested || Boolean(enhance);

  const state = inspectTyporaState({ ...options, platform });
  const manifest = state.manifest;

  const willKeepPifont = state.managed.pifont.present && !removePifont;
  const willKeepEnhance = state.managed.enhance.present && !removeEnhance;
  const fullRestoreMode =
    restoreAllRequested || (!willKeepPifont && !willKeepEnhance);

  const versionMismatch = Boolean(
    manifest &&
    manifest.typoraVersion &&
    manifest.typoraVersion !== "unknown" &&
    state.install.versionInfo.displayVersion !== "unknown" &&
    manifest.typoraVersion !== state.install.versionInfo.displayVersion
  );

  const unpatchedDrift = Boolean(
    manifest &&
    !state.managed.pifont.present &&
    !state.managed.enhance.present &&
    manifest.originalSha256 &&
    state.currentSha256 !== manifest.originalSha256 &&
    state.currentSha256 !== manifest.patchedSha256
  );

  if (fullRestoreMode && manifest && manifest.backupPath) {
    if ((versionMismatch || state.wipedByUpgrade || unpatchedDrift) && !force) {
      const reason = state.wipedByUpgrade
        ? "wiped-by-upgrade"
        : versionMismatch
          ? "version-mismatch"
          : "unrecognized-file-change";
      throw new Error(
        [
          `Refusing cross-version restore: backup belongs to Typora ${manifest.typoraVersion}, but current Typora is ${state.install.versionInfo.displayVersion} (state: ${reason}).`,
          "Restoring an older Typora version's HTML over a newer Typora installation can break Typora.",
          "If your Typora upgrade already replaced the entry HTML, no restore is needed — run `apply` to patch the new version.",
          "To force restoring the archived backup anyway, re-run with `--force`.",
        ].join("\n")
      );
    }
  }

  let nextBuf = state.currentBuf;
  let restoredFromBackup = false;
  let removeSidecar = false;
  const actions = [];

  if (fullRestoreMode) {
    if (manifest && manifest.backupPath && fs.existsSync(manifest.backupPath)) {
      const backupBuf = fs.readFileSync(manifest.backupPath);
      const backupSha = computeSha256(backupBuf);
      if (manifest.originalSha256 && backupSha !== manifest.originalSha256) {
        throw new Error(
          `Backup integrity check failed for ${manifest.backupPath}: expected sha256 ${manifest.originalSha256.slice(0, 12)}, got ${backupSha.slice(0, 12)}. Aborting restore.`
        );
      }
      nextBuf = backupBuf;
      restoredFromBackup = true;
      actions.push(
        `Restore byte-exact original HTML from backup: ${manifest.backupPath} -> ${state.install.targetPath}`
      );
    } else {
      let stripped = state.currentHtml;
      if (state.managed.pifont.present) {
        stripped = stripPifontFromHtml(stripped);
      }
      if (state.managed.enhance.present) {
        stripped = stripEnhanceFromHtml(stripped);
      }
      nextBuf = Buffer.from(stripped, "utf8");
      actions.push(
        `Strip AstraPage sentinel blocks in-place (no matching backup found): ${state.install.targetPath}`
      );
    }

    if (fs.existsSync(state.install.sidecarPath)) {
      removeSidecar = true;
      actions.push(`Delete sidecar script: ${state.install.sidecarPath}`);
    }
  } else {
    let nextHtml = state.currentHtml;
    if (removePifont && state.managed.pifont.present) {
      nextHtml = stripPifontFromHtml(nextHtml);
      actions.push(
        `Strip pifont sentinel block from ${state.install.targetPath}`
      );
    }
    if (removeEnhance) {
      if (state.managed.enhance.present) {
        nextHtml = stripEnhanceFromHtml(nextHtml);
        actions.push(
          `Strip enhance sentinel block from ${state.install.targetPath}`
        );
      }
      if (fs.existsSync(state.install.sidecarPath)) {
        removeSidecar = true;
        actions.push(`Delete sidecar script: ${state.install.sidecarPath}`);
      }
    }
    nextBuf = Buffer.from(nextHtml, "utf8");
  }

  const htmlChanged = !nextBuf.equals(state.currentBuf);
  const nextHtmlText = nextBuf.toString("utf8");
  const nextManaged = detectManagedPatches(nextHtmlText);
  const nextSha256 = computeSha256(nextBuf);

  let nextManifest = null;
  if (manifest) {
    const keepSidecar =
      nextManaged.enhance.present &&
      !removeSidecar &&
      fs.existsSync(state.install.sidecarPath);
    nextManifest = {
      ...manifest,
      updatedAt: new Date().toISOString(),
      patchedSha256: nextSha256,
      patches: {
        pifont: {
          enabled: nextManaged.pifont.present,
          version: nextManaged.pifont.present
            ? manifest.patches?.pifont?.version || PATCH_VERSION
            : null,
          mapSha256: nextManaged.pifont.present
            ? manifest.patches?.pifont?.mapSha256 || null
            : null,
        },
        enhance: {
          enabled: nextManaged.enhance.present,
          version: nextManaged.enhance.present
            ? manifest.patches?.enhance?.version || PATCH_VERSION
            : null,
          sidecarPath: keepSidecar ? state.install.sidecarPath : null,
          sidecarSha256: keepSidecar
            ? manifest.patches?.enhance?.sidecarSha256 ||
              computeFileSha256(state.install.sidecarPath)
            : null,
        },
      },
      sidecarPath: keepSidecar ? state.install.sidecarPath : null,
      sidecarSha256: keepSidecar
        ? manifest.sidecarSha256 || computeFileSha256(state.install.sidecarPath)
        : null,
    };
    actions.push(`Update manifest: ${state.install.manifestPath}`);
  }

  const diffText = createSimpleDiff(
    state.currentHtml,
    nextHtmlText,
    path.basename(state.install.targetPath)
  );

  if (dryRun) {
    const lines = [
      "[DRY-RUN] Planned AstraPage Typora Restore Operations (no files modified)",
      "========================================================================",
      ...buildScopeSummaryLines(state.install),
      "",
      "Planned Actions:",
      ...(actions.length > 0
        ? actions.map(action => `  - ${action}`)
        : ["  - Nothing to restore (already clean)"]),
      "",
      "HTML Diff Preview:",
      diffText,
    ];
    return {
      changed: htmlChanged || removeSidecar,
      dryRun: true,
      restoredFromBackup,
      removedSidecar: removeSidecar,
      output: lines.join("\n"),
    };
  }

  if (htmlChanged) {
    atomicWriteFile(state.install.targetPath, nextBuf, platform);
  }
  if (removeSidecar) {
    safeUnlink(state.install.sidecarPath, platform);
  }
  if (nextManifest) {
    writeManifest(state.install.manifestPath, nextManifest, platform);
  }

  const lines = [
    htmlChanged || removeSidecar
      ? restoredFromBackup
        ? "Restored byte-exact original Typora entry HTML."
        : "Removed selected AstraPage Typora patch(es)."
      : "Typora entry HTML is already clean for the requested restore scope.",
    `Typora Version : ${state.install.versionInfo.displayVersion}`,
    `Target HTML    : ${state.install.targetPath}`,
    `Remaining      : pifont=${nextManaged.pifont.present ? "enabled" : "off"}, enhance=${nextManaged.enhance.present ? "enabled" : "off"}`,
    `Sidecar        : ${removeSidecar ? "deleted" : fs.existsSync(state.install.sidecarPath) ? "kept" : "absent"}`,
  ];

  return {
    changed: htmlChanged || removeSidecar,
    dryRun: false,
    restoredFromBackup,
    removedSidecar: removeSidecar,
    output: lines.join("\n"),
  };
}

export function formatHelpText() {
  return [
    "AstraPage Typora App-Patch Manager (macOS / Windows / Linux)",
    "",
    "Usage:",
    '  node "<Typora-themes-dir>/astrapage/patch-typora.mjs" <command> [options]   (standalone zip)',
    "  node typora-astrapage/scripts/patch-typora.mjs <command> [options]          (repo checkout)",
    "",
    "Commands:",
    "  status                 Inspect Typora version, installed/stale/wiped patches, legacy patches, backups, and macOS codesign",
    "  apply                  Back up pristine entry HTML once (version-stamped) and apply selected sentinel-bounded patches",
    "  restore                Remove selected patch(es) or restore byte-exact original HTML and delete sidecar (defaults to --all)",
    "  help                   Show this help message",
    "",
    "Patch Selection Flags:",
    "  --pifont               Manage MathJax v3 \\ding{...} (pifont) patch (46 glyphs from ./pifont-map.json or ../enhance/pifont-map.json)",
    "  --enhance              Manage live astrapage-enhance.js sibling sidecar + relative <script defer> tag",
    "  --all                  Select both --pifont and --enhance",
    "",
    "Safety & Path Options:",
    "  --dry-run              Preview planned file operations and diff without touching disk",
    "  --migrate-legacy       Strip an unmanaged legacy pifont patch (e.g. manual Python script) before backing up and applying",
    "  --force                Allow cross-version backup restore (use with caution)",
    "  --app <path>           Override Typora application directory (e.g. /Applications/Typora.app or C:\\Program Files\\Typora)",
    "  --target <htmlPath>    Override exact entry HTML file (TypeMark/index.html on macOS; resources/window.html on Win/Linux)",
    "  --backup-dir <dir>     Override versioned backup & manifest.json directory",
    "  -h, --help             Show this help message",
    "",
    "Exact Modification Scope & Mechanism:",
    "  - Entry HTML target:",
    "      macOS   : /Applications/Typora.app/Contents/Resources/TypeMark/index.html",
    "      Windows : %ProgramFiles%\\Typora\\resources\\window.html (or %LOCALAPPDATA%\\Programs\\Typora\\resources\\window.html)",
    "      Linux   : /usr/share/typora/resources/window.html (or /opt/typora/resources/window.html)",
    "  - Patch 1 (--pifont):",
    `      Inserts a single sentinel block (${PIFONT_START_MARKER} ... ${PIFONT_END_MARKER}) immediately before`,
    "      MathJax.startup.defaultReady(); mutating MathJax.config.tex.packages dynamically (Array or {'[+]': [...]})",
    "      with defensive TokenMap||SymbolMap lookup, 46-entry pifont-map.json (sibling ./pifont-map.json or",
    "      ../enhance/pifont-map.json), and safe live-typing guards.",
    "  - Patch 2 (--enhance):",
    `      Copies ${SIDECAR_FILENAME} (sibling ./${SIDECAR_FILENAME} or ../enhance/${SIDECAR_FILENAME}) directly next to`,
    `      the entry HTML (avoids macOS WKWebView cross-directory file:// sandbox blocks) and injects`,
    `      ${ENHANCE_START_MARKER}${ENHANCE_SCRIPT_TAG}${ENHANCE_END_MARKER} immediately before </body>.`,
    "  - Backups & Upgrade Workflow:",
    "      Stores pristine version-stamped backups in <backup-dir>/backups/<version>-<sha8>/<basename> + manifest.json.",
    "      Recommended upgrade workflow: restore --all -> upgrade Typora -> apply --all.",
    "      No other Typora files, themes, preferences, or repository docs are ever modified.",
  ].join("\n");
}

export function parseCliArgs(argv) {
  const opts = {
    command: "",
    pifont: false,
    enhance: false,
    all: false,
    migrateLegacy: false,
    force: false,
    dryRun: false,
    help: false,
    appPath: "",
    targetPath: "",
    backupDir: "",
  };

  const readValue = (flag, index) => {
    const next = argv[index + 1];
    if (!next || next.startsWith("-")) {
      throw new Error(`${flag} requires a value`);
    }
    return next;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--pifont") {
      opts.pifont = true;
    } else if (arg === "--enhance") {
      opts.enhance = true;
    } else if (arg === "--all") {
      opts.all = true;
    } else if (arg === "--migrate-legacy") {
      opts.migrateLegacy = true;
    } else if (arg === "--force") {
      opts.force = true;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--app") {
      opts.appPath = readValue("--app", i);
      i += 1;
    } else if (arg.startsWith("--app=")) {
      opts.appPath = arg.slice("--app=".length);
      if (!opts.appPath) throw new Error("--app requires a non-empty path");
    } else if (arg === "--target") {
      opts.targetPath = readValue("--target", i);
      i += 1;
    } else if (arg.startsWith("--target=")) {
      opts.targetPath = arg.slice("--target=".length);
      if (!opts.targetPath) {
        throw new Error("--target requires a non-empty path");
      }
    } else if (arg === "--backup-dir") {
      opts.backupDir = readValue("--backup-dir", i);
      i += 1;
    } else if (arg.startsWith("--backup-dir=")) {
      opts.backupDir = arg.slice("--backup-dir=".length);
      if (!opts.backupDir) {
        throw new Error("--backup-dir requires a non-empty directory path");
      }
    } else if (!arg.startsWith("-") && !opts.command) {
      opts.command = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

export function runCli(
  argv,
  {
    stdout = text => process.stdout.write(`${text}\n`),
    stderr = text => process.stderr.write(`${text}\n`),
    platform = process.platform,
    env = process.env,
    homedir = os.homedir(),
  } = {}
) {
  try {
    const opts = parseCliArgs(argv);
    if (opts.help || opts.command === "help" || !opts.command) {
      stdout(formatHelpText());
      return 0;
    }

    const common = {
      appPath: opts.appPath,
      targetPath: opts.targetPath,
      backupDir: opts.backupDir,
      platform,
      env,
      homedir,
    };

    if (opts.command === "status") {
      const result = runStatus(common);
      stdout(result.output);
      return 0;
    }

    if (opts.command === "apply") {
      const result = runApply({
        ...common,
        pifont: opts.pifont,
        enhance: opts.enhance,
        all: opts.all,
        migrateLegacy: opts.migrateLegacy,
        dryRun: opts.dryRun,
      });
      stdout(result.output);
      return 0;
    }

    if (opts.command === "restore") {
      const result = runRestore({
        ...common,
        pifont: opts.pifont,
        enhance: opts.enhance,
        all: opts.all,
        force: opts.force,
        dryRun: opts.dryRun,
      });
      stdout(result.output);
      return 0;
    }

    throw new Error(
      `Unknown command "${opts.command}". Expected one of: status, apply, restore, help.`
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    stderr(`ERROR: ${message}`);
    return 1;
  }
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(__filename);
  }
}

if (isDirectExecution()) {
  process.exitCode = runCli(process.argv.slice(2));
}
