#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const THEME_ROOT = path.resolve(__dirname, "..");
const MODULES_DIR = path.join(THEME_ROOT, "astrapage");
const ENHANCE_DIR = path.join(THEME_ROOT, "enhance");
const ENHANCE_SCRIPT = path.join(ENHANCE_DIR, "astrapage-enhance.js");
const PIFONT_MAP = path.join(ENHANCE_DIR, "pifont-map.json");
const PATCH_SCRIPT = path.join(THEME_ROOT, "scripts", "patch-typora.mjs");
const PLUGIN_ADAPTER_SCRIPT = path.join(
  ENHANCE_DIR,
  "typora-plugin-adapter.js"
);
const DEMO_DOC = path.join(THEME_ROOT, "demo.md");
const README_DOC = path.join(THEME_ROOT, "README.md");
const STANDALONE_DIR = path.join(THEME_ROOT, "standalone");
const DEFAULT_ZIP_OUT = path.join(THEME_ROOT, "astrapage-typora-theme.zip");

const ENTRY_THEMES = ["astrapage.css", "astrapage-dark.css"];
const IMPORT_LINE_RE =
  /^\s*@import\s+(?:url\(\s*)?["'](\.\/astrapage\/[^"']+)["']\s*\)?\s*;\s*$/;
const ANY_IMPORT_RE = /(?:^|\n)\s*@import\b/i;
const URL_REF_RE = /url\(\s*(?:["']([^"']+)["']|([^)"'\s]+))\s*\)/gi;

const ZIP_LOCAL_HEADER_SIG = 0x04034b50;
const ZIP_CENTRAL_HEADER_SIG = 0x02014b50;
const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_VERSION_MADE_BY_UNIX = (3 << 8) | 20;
const ZIP_VERSION_NEEDED = 20;
const ZIP_FLAG_UTF8 = 0x0800;
const ZIP_METHOD_STORE = 0;
const ZIP_METHOD_DEFLATE = 8;
// Fixed deterministic DOS timestamp: 2026-01-01 00:00:00
const ZIP_FIXED_DOS_TIME = 0x0000;
const ZIP_FIXED_DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
const ZIP_UNIX_FILE_ATTR = (0o100644 << 16) >>> 0;
const ZIP_UNIX_DIR_ATTR = ((0o040755 << 16) | 0x10) >>> 0;

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function out(message) {
  process.stdout.write(`${message}\n`);
}

function err(message) {
  process.stderr.write(`${message}\n`);
}

function normalizeNewlines(text) {
  return text.replace(/\r\n?/g, "\n");
}

function stripCssComments(cssText) {
  return cssText.replace(/\/\*[\s\S]*?\*\//g, "");
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function validateZipEntryName(name, isDir) {
  if (!name || typeof name !== "string") {
    throw new Error("ZIP entry name must be a non-empty string");
  }
  if (name.includes("\\") || name.includes("\0")) {
    throw new Error(`Invalid ZIP entry path characters: ${name}`);
  }
  if (name.startsWith("/")) {
    throw new Error(`Absolute ZIP entry path is forbidden: ${name}`);
  }
  if (isDir && !name.endsWith("/")) {
    throw new Error(`Directory ZIP entry must end with '/': ${name}`);
  }
  if (!isDir && name.endsWith("/")) {
    throw new Error(`File ZIP entry must not end with '/': ${name}`);
  }
  const trimmed = isDir ? name.slice(0, -1) : name;
  const segments = trimmed.split("/");
  for (const segment of segments) {
    if (!segment || segment === "." || segment === "..") {
      throw new Error(`Unsafe ZIP entry path segment in: ${name}`);
    }
  }
}

function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;

  for (const entry of entries) {
    validateZipEntryName(entry.name, entry.isDir);
    const nameBuf = Buffer.from(entry.name, "utf8");
    const rawData = entry.isDir ? Buffer.alloc(0) : entry.data;
    const checksum = entry.isDir ? 0 : crc32(rawData);

    let method = ZIP_METHOD_STORE;
    let payload = rawData;
    if (!entry.isDir && rawData.length > 0) {
      const deflated = zlib.deflateRawSync(rawData, { level: 9 });
      if (deflated.length < rawData.length) {
        method = ZIP_METHOD_DEFLATE;
        payload = deflated;
      }
    }

    const externalAttrs = entry.isDir ? ZIP_UNIX_DIR_ATTR : ZIP_UNIX_FILE_ATTR;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(ZIP_LOCAL_HEADER_SIG, 0);
    localHeader.writeUInt16LE(ZIP_VERSION_NEEDED, 4);
    localHeader.writeUInt16LE(ZIP_FLAG_UTF8, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(ZIP_FIXED_DOS_TIME, 10);
    localHeader.writeUInt16LE(ZIP_FIXED_DOS_DATE, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(ZIP_CENTRAL_HEADER_SIG, 0);
    centralHeader.writeUInt16LE(ZIP_VERSION_MADE_BY_UNIX, 4);
    centralHeader.writeUInt16LE(ZIP_VERSION_NEEDED, 6);
    centralHeader.writeUInt16LE(ZIP_FLAG_UTF8, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(ZIP_FIXED_DOS_TIME, 12);
    centralHeader.writeUInt16LE(ZIP_FIXED_DOS_DATE, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(externalAttrs, 38);
    centralHeader.writeUInt32LE(localOffset, 42);

    centralParts.push(centralHeader, nameBuf);

    localOffset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirOffset = localOffset;
  let centralDirSize = 0;
  for (const part of centralParts) {
    centralDirSize += part.length;
  }

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(ZIP_EOCD_SIG, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(centralDirOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function readAndValidateZip(zipBuffer) {
  if (zipBuffer.length < 22) {
    throw new Error("ZIP archive is truncated (smaller than EOCD header)");
  }

  const minEocdOffset = Math.max(0, zipBuffer.length - 65557);
  let eocdOffset = -1;
  for (let pos = zipBuffer.length - 22; pos >= minEocdOffset; pos -= 1) {
    if (zipBuffer.readUInt32LE(pos) === ZIP_EOCD_SIG) {
      const commentLen = zipBuffer.readUInt16LE(pos + 20);
      if (pos + 22 + commentLen === zipBuffer.length) {
        eocdOffset = pos;
        break;
      }
    }
  }

  if (eocdOffset < 0) {
    throw new Error("ZIP End of Central Directory record not found");
  }

  const diskNumber = zipBuffer.readUInt16LE(eocdOffset + 4);
  const centralDirDisk = zipBuffer.readUInt16LE(eocdOffset + 6);
  const diskEntries = zipBuffer.readUInt16LE(eocdOffset + 8);
  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const centralDirSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  if (diskNumber !== 0 || centralDirDisk !== 0) {
    throw new Error("Multi-disk ZIP archives are not supported");
  }
  if (diskEntries !== totalEntries) {
    throw new Error("ZIP EOCD entry counts mismatch");
  }
  if (centralDirOffset + centralDirSize > eocdOffset) {
    throw new Error("ZIP Central Directory exceeds archive bounds");
  }

  const parsedEntries = [];
  let cursor = centralDirOffset;

  for (let i = 0; i < totalEntries; i += 1) {
    if (cursor + 46 > centralDirOffset + centralDirSize) {
      throw new Error(`Truncated Central Directory entry #${i}`);
    }
    if (zipBuffer.readUInt32LE(cursor) !== ZIP_CENTRAL_HEADER_SIG) {
      throw new Error(`Invalid Central Directory signature at entry #${i}`);
    }

    const flags = zipBuffer.readUInt16LE(cursor + 8);
    const method = zipBuffer.readUInt16LE(cursor + 10);
    const dosTime = zipBuffer.readUInt16LE(cursor + 12);
    const dosDate = zipBuffer.readUInt16LE(cursor + 14);
    const expectedCrc = zipBuffer.readUInt32LE(cursor + 16);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(cursor + 24);
    const nameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const externalAttrs = zipBuffer.readUInt32LE(cursor + 38);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd + extraLen + commentLen > centralDirOffset + centralDirSize) {
      throw new Error(`Central Directory entry #${i} overflows directory`);
    }

    const name = zipBuffer.subarray(nameStart, nameEnd).toString("utf8");
    const isDir = name.endsWith("/");
    validateZipEntryName(name, isDir);

    if ((flags & ZIP_FLAG_UTF8) === 0) {
      throw new Error(`ZIP entry missing UTF-8 flag (0x0800): ${name}`);
    }

    if (localHeaderOffset + 30 > centralDirOffset) {
      throw new Error(`Local header offset out of bounds for: ${name}`);
    }
    if (zipBuffer.readUInt32LE(localHeaderOffset) !== ZIP_LOCAL_HEADER_SIG) {
      throw new Error(`Invalid local file header signature for: ${name}`);
    }

    const localFlags = zipBuffer.readUInt16LE(localHeaderOffset + 6);
    const localMethod = zipBuffer.readUInt16LE(localHeaderOffset + 8);
    const localCrc = zipBuffer.readUInt32LE(localHeaderOffset + 14);
    const localCompressedSize = zipBuffer.readUInt32LE(localHeaderOffset + 18);
    const localUncompressedSize = zipBuffer.readUInt32LE(
      localHeaderOffset + 22
    );
    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const localNameStart = localHeaderOffset + 30;
    const localDataStart = localNameStart + localNameLen + localExtraLen;
    const localDataEnd = localDataStart + compressedSize;

    if (localDataEnd > centralDirOffset) {
      throw new Error(`Local entry payload out of bounds for: ${name}`);
    }

    const localName = zipBuffer
      .subarray(localNameStart, localNameStart + localNameLen)
      .toString("utf8");

    if (
      localName !== name ||
      localFlags !== flags ||
      localMethod !== method ||
      localCrc !== expectedCrc ||
      localCompressedSize !== compressedSize ||
      localUncompressedSize !== uncompressedSize
    ) {
      throw new Error(
        `Local header does not match Central Directory header for: ${name}`
      );
    }

    const payload = zipBuffer.subarray(localDataStart, localDataEnd);
    let data;
    if (method === ZIP_METHOD_STORE) {
      data = Buffer.from(payload);
    } else if (method === ZIP_METHOD_DEFLATE) {
      data = zlib.inflateRawSync(payload);
    } else {
      throw new Error(`Unsupported ZIP compression method ${method}: ${name}`);
    }

    if (data.length !== uncompressedSize) {
      throw new Error(
        `Uncompressed size mismatch for ${name}: expected ${uncompressedSize}, got ${data.length}`
      );
    }

    const actualCrc = crc32(data);
    if (actualCrc !== expectedCrc) {
      throw new Error(
        `CRC32 mismatch for ${name}: expected 0x${expectedCrc.toString(16)}, got 0x${actualCrc.toString(16)}`
      );
    }

    parsedEntries.push({
      name,
      isDir,
      data,
      externalAttrs,
      dosTime,
      dosDate,
      method,
      flags,
      crc: expectedCrc,
    });

    cursor = nameEnd + extraLen + commentLen;
  }

  if (cursor !== centralDirOffset + centralDirSize) {
    throw new Error("Unexpected trailing bytes in ZIP Central Directory");
  }

  return parsedEntries;
}

function validateModuleCss(fileLabel, cssText) {
  const uncommented = stripCssComments(cssText);
  if (ANY_IMPORT_RE.test(uncommented)) {
    throw new Error(
      `Nested @import is forbidden inside module file: ${fileLabel}`
    );
  }

  URL_REF_RE.lastIndex = 0;
  let match = URL_REF_RE.exec(uncommented);
  while (match) {
    const target = (match[1] || match[2] || "").trim();
    if (target && !target.startsWith("data:")) {
      throw new Error(
        `Non-data url(${target}) is forbidden inside module file: ${fileLabel}`
      );
    }
    match = URL_REF_RE.exec(uncommented);
  }
}

function bundleCssEntry(entryFileName) {
  const entryPath = path.join(THEME_ROOT, entryFileName);
  if (!fs.existsSync(entryPath)) {
    throw new Error(`Theme entrypoint not found: ${entryPath}`);
  }

  const rawEntry = normalizeNewlines(fs.readFileSync(entryPath, "utf8"));
  const lines = rawEntry.split("\n");
  const chunks = [
    `/* ==========================================================================`,
    `   AstraPage Typora Theme — Standalone Bundle (${entryFileName})`,
    `   Auto-generated by typora-astrapage/scripts/bundle.mjs. Do not edit directly.`,
    `   ========================================================================== */`,
    "",
  ];

  let importedCount = 0;

  for (const line of lines) {
    const importMatch = line.match(IMPORT_LINE_RE);
    if (importMatch) {
      const relPath = importMatch[1];
      const absPath = path.resolve(THEME_ROOT, relPath);
      if (!fs.existsSync(absPath)) {
        throw new Error(
          `Imported stylesheet missing (${entryFileName} -> ${relPath}): ${absPath}`
        );
      }
      const modCss = normalizeNewlines(fs.readFileSync(absPath, "utf8")).trim();
      validateModuleCss(relPath, modCss);
      chunks.push(`/* === Begin: ${relPath} === */`);
      chunks.push(modCss);
      chunks.push(`/* === End: ${relPath} === */`);
      chunks.push("");
      importedCount += 1;
      continue;
    }

    if (/^\s*@import\b/i.test(line)) {
      throw new Error(
        `Unsupported @import syntax in ${entryFileName}: ${line.trim()}`
      );
    }

    chunks.push(line);
  }

  const bundled = `${chunks.join("\n").trimEnd()}\n`;

  if (importedCount === 0) {
    throw new Error(`No ./astrapage/*.css imports found in ${entryFileName}`);
  }
  if (ANY_IMPORT_RE.test(stripCssComments(bundled))) {
    throw new Error(`Unresolved @import remains in bundled ${entryFileName}`);
  }
  validateModuleCss(`standalone/${entryFileName}`, bundled);

  return bundled;
}

function buildExportAppendBodyHtml() {
  if (!fs.existsSync(ENHANCE_SCRIPT)) {
    throw new Error(`Enhancer script not found: ${ENHANCE_SCRIPT}`);
  }

  const scriptSource = normalizeNewlines(
    fs.readFileSync(ENHANCE_SCRIPT, "utf8")
  )
    .trimEnd()
    .replace(/<\/script>/gi, "<\\/script>");

  return [
    "<!-- AstraPage Typora HTML Export Enhancer (auto-generated by bundle.mjs) -->",
    "<!-- Paste into Typora: Preferences -> Export -> HTML -> Append in <body /> -->",
    "<script>",
    scriptSource,
    "</script>",
    "",
  ].join("\n");
}

function buildAllArtifacts() {
  const outputs = new Map();
  for (const entry of ENTRY_THEMES) {
    outputs.set(entry, bundleCssEntry(entry));
  }
  outputs.set("export-append-body.html", buildExportAppendBodyHtml());
  return outputs;
}

function readNormalizedFileUtf8(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Required package source file not found: ${filePath}`);
  }
  return Buffer.from(
    normalizeNewlines(fs.readFileSync(filePath, "utf8")),
    "utf8"
  );
}

function buildZipEntries(outputs) {
  return [
    {
      name: "astrapage.css",
      isDir: false,
      data: Buffer.from(outputs.get("astrapage.css"), "utf8"),
    },
    {
      name: "astrapage-dark.css",
      isDir: false,
      data: Buffer.from(outputs.get("astrapage-dark.css"), "utf8"),
    },
    {
      name: "astrapage/",
      isDir: true,
      data: Buffer.alloc(0),
    },
    {
      name: "astrapage/astrapage-enhance.js",
      isDir: false,
      data: readNormalizedFileUtf8(ENHANCE_SCRIPT),
    },
    {
      name: "astrapage/pifont-map.json",
      isDir: false,
      data: readNormalizedFileUtf8(PIFONT_MAP),
    },
    {
      name: "astrapage/patch-typora.mjs",
      isDir: false,
      data: readNormalizedFileUtf8(PATCH_SCRIPT),
    },
    {
      name: "astrapage/typora-plugin-adapter.js",
      isDir: false,
      data: readNormalizedFileUtf8(PLUGIN_ADAPTER_SCRIPT),
    },
    {
      name: "astrapage/export-append-body.html",
      isDir: false,
      data: Buffer.from(outputs.get("export-append-body.html"), "utf8"),
    },
    {
      name: "astrapage/demo.md",
      isDir: false,
      data: readNormalizedFileUtf8(DEMO_DOC),
    },
    {
      name: "astrapage/README.md",
      isDir: false,
      data: readNormalizedFileUtf8(README_DOC),
    },
  ];
}

function writeStandaloneOutputs(outputs) {
  fs.mkdirSync(STANDALONE_DIR, { recursive: true });
  for (const [fileName, content] of outputs.entries()) {
    const dest = path.join(STANDALONE_DIR, fileName);
    fs.writeFileSync(dest, content, "utf8");
    out(`Generated: ${path.relative(process.cwd(), dest)}`);
  }
}

function writeZipArchive(zipPath, zipBuffer, entryCount) {
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  fs.writeFileSync(zipPath, zipBuffer);
  out(
    `Generated: ${path.relative(process.cwd(), zipPath)} (${entryCount} entries, ${zipBuffer.length} bytes)`
  );
}

function checkStandaloneOutputs(outputs) {
  const problems = [];

  for (const [fileName, expected] of outputs.entries()) {
    const dest = path.join(STANDALONE_DIR, fileName);
    if (!fs.existsSync(dest)) {
      problems.push(`Missing standalone artifact: standalone/${fileName}`);
      continue;
    }
    const actual = normalizeNewlines(fs.readFileSync(dest, "utf8"));
    if (actual !== expected) {
      problems.push(
        `Out-of-sync standalone artifact: standalone/${fileName} (re-run bundle.mjs)`
      );
    }
  }

  if (problems.length > 0) {
    for (const p of problems) {
      err(`ERROR: ${p}`);
    }
    return false;
  }

  out(
    `OK: All ${outputs.size} standalone artifacts are up to date with zero unresolved @import directives.`
  );
  return true;
}

function checkZipArchive(zipPath, expectedEntries, expectedZipBuffer) {
  const relPath = path.relative(process.cwd(), zipPath);
  if (!fs.existsSync(zipPath)) {
    err(`ERROR: Missing zip archive: ${relPath} (re-run bundle.mjs)`);
    return false;
  }

  const actualZipBuffer = fs.readFileSync(zipPath);
  let parsedEntries;
  try {
    parsedEntries = readAndValidateZip(actualZipBuffer);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    err(`ERROR: Invalid zip archive ${relPath}: ${message}`);
    return false;
  }

  const problems = [];

  if (parsedEntries.length !== expectedEntries.length) {
    problems.push(
      `Entry count mismatch in ${relPath}: expected ${expectedEntries.length}, got ${parsedEntries.length}`
    );
  } else {
    for (let i = 0; i < expectedEntries.length; i += 1) {
      const expected = expectedEntries[i];
      const actual = parsedEntries[i];
      if (actual.name !== expected.name) {
        problems.push(
          `Entry #${i} name mismatch in ${relPath}: expected "${expected.name}", got "${actual.name}"`
        );
        continue;
      }
      if (actual.isDir !== expected.isDir) {
        problems.push(`Entry type mismatch for ${expected.name} in ${relPath}`);
        continue;
      }
      const expectedAttr = expected.isDir
        ? ZIP_UNIX_DIR_ATTR
        : ZIP_UNIX_FILE_ATTR;
      if (actual.externalAttrs !== expectedAttr) {
        problems.push(
          `External attribute mismatch for ${expected.name} in ${relPath}: expected 0x${expectedAttr.toString(16)}, got 0x${actual.externalAttrs.toString(16)}`
        );
      }
      if (!actual.data.equals(expected.data)) {
        problems.push(
          `Out-of-sync zip entry ${expected.name} in ${relPath} (re-run bundle.mjs)`
        );
      }
    }
  }

  if (problems.length === 0 && !actualZipBuffer.equals(expectedZipBuffer)) {
    problems.push(
      `Out-of-sync zip archive bytes: ${relPath} does not match deterministic fresh build (re-run bundle.mjs)`
    );
  }

  if (problems.length > 0) {
    for (const p of problems) {
      err(`ERROR: ${p}`);
    }
    return false;
  }

  out(
    `OK: Zip archive ${relPath} is valid and up to date (${parsedEntries.length} entries, ${actualZipBuffer.length} bytes).`
  );
  return true;
}

function detectTyporaThemeDir() {
  const platform = process.platform;
  const home = os.homedir();

  if (platform === "darwin") {
    return path.join(
      home,
      "Library",
      "Application Support",
      "abnerworks.Typora",
      "themes"
    );
  }
  if (platform === "win32") {
    const appData =
      process.env.APPDATA || path.join(home, "AppData", "Roaming");
    return path.join(appData, "Typora", "themes");
  }
  return path.join(home, ".config", "Typora", "themes");
}

function installThemes(targetDir, modular, outputs) {
  const resolvedTarget = path.resolve(targetDir);
  fs.mkdirSync(resolvedTarget, { recursive: true });

  if (modular) {
    for (const entry of ENTRY_THEMES) {
      fs.copyFileSync(
        path.join(THEME_ROOT, entry),
        path.join(resolvedTarget, entry)
      );
    }
    const targetModDir = path.join(resolvedTarget, "astrapage");
    fs.mkdirSync(targetModDir, { recursive: true });
    for (const fileName of fs.readdirSync(MODULES_DIR)) {
      if (!fileName.endsWith(".css")) continue;
      fs.copyFileSync(
        path.join(MODULES_DIR, fileName),
        path.join(targetModDir, fileName)
      );
    }
    out(`Installed modular AstraPage themes to: ${resolvedTarget}`);
    return;
  }

  for (const entry of ENTRY_THEMES) {
    const content = outputs.get(entry);
    fs.writeFileSync(path.join(resolvedTarget, entry), content, "utf8");
  }
  out(`Installed standalone AstraPage themes to: ${resolvedTarget}`);
}

function printHelp() {
  out(
    [
      "AstraPage Typora Theme Bundler & Installer",
      "",
      "Usage:",
      "  node typora-astrapage/scripts/bundle.mjs [options]",
      "",
      "Options:",
      "  --check             Verify standalone/ outputs and zip archive are in sync and valid",
      "  --zip-out <path>    Custom output path for the release zip archive",
      "  --install           Install themes to Typora's themes folder",
      "  --target <dir>      Custom install directory (used with --install)",
      "  --modular           Copy modular files instead of standalone CSS on --install",
      "  -h, --help          Show this help message",
    ].join("\n")
  );
}

function parseArgs(argv) {
  const opts = {
    check: false,
    install: false,
    modular: false,
    help: false,
    target: "",
    zipOut: "",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--check") {
      opts.check = true;
    } else if (arg === "--install") {
      opts.install = true;
    } else if (arg === "--modular") {
      opts.modular = true;
    } else if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "--target") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("--target requires a directory path");
      }
      opts.target = next;
      i += 1;
    } else if (arg.startsWith("--target=")) {
      opts.target = arg.slice("--target=".length);
      if (!opts.target) {
        throw new Error("--target requires a non-empty directory path");
      }
    } else if (arg === "--zip-out") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("--zip-out requires a file path");
      }
      opts.zipOut = next;
      i += 1;
    } else if (arg.startsWith("--zip-out=")) {
      opts.zipOut = arg.slice("--zip-out=".length);
      if (!opts.zipOut) {
        throw new Error("--zip-out requires a non-empty file path");
      }
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return opts;
}

function main() {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      printHelp();
      return;
    }

    const zipPath = opts.zipOut ? path.resolve(opts.zipOut) : DEFAULT_ZIP_OUT;
    const outputs = buildAllArtifacts();
    const zipEntries = buildZipEntries(outputs);
    const zipBuffer = createZipBuffer(zipEntries);

    if (opts.check) {
      const standaloneOk = checkStandaloneOutputs(outputs);
      const zipOk = checkZipArchive(zipPath, zipEntries, zipBuffer);
      if (!standaloneOk || !zipOk) {
        process.exitCode = 1;
      }
      return;
    }

    writeStandaloneOutputs(outputs);
    writeZipArchive(zipPath, zipBuffer, zipEntries.length);

    if (opts.install) {
      const targetDir = opts.target || detectTyporaThemeDir();
      installThemes(targetDir, opts.modular, outputs);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    err(`ERROR: ${message}`);
    process.exitCode = 1;
  }
}

main();
