import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import zlib from "node:zlib";

import {
  DEFAULT_ENHANCE_SCRIPT_PATH,
  DEFAULT_PIFONT_MAP_PATH,
  ENHANCE_END_MARKER,
  ENHANCE_SCRIPT_TAG,
  ENHANCE_START_MARKER,
  PIFONT_END_MARKER,
  PIFONT_START_MARKER,
  SIDECAR_FILENAME,
  applyEnhanceToHtml,
  applyPifontToHtml,
  buildPifontBlock,
  computeSha256,
  detectLegacyPifontPatch,
  detectManagedPatches,
  detectTyporaInstallation,
  getDefaultBackupDir,
  loadPifontMap,
  parseInfoPlistVersion,
  resolveBundledAssetPath,
  resolveDefaultEnhanceScriptPath,
  resolveDefaultPifontMapPath,
  runApply,
  runRestore,
  runStatus,
  stripLegacyPifontPatch,
} from "./patch-typora.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const PATCH_CLI_PATH = path.join(__dirname, "patch-typora.mjs");
const REPO_ENHANCE_PATH = path.resolve(
  __dirname,
  "..",
  "enhance",
  "astrapage-enhance.js"
);
const REPO_PIFONT_MAP_PATH = path.resolve(
  __dirname,
  "..",
  "enhance",
  "pifont-map.json"
);
const RELEASE_ZIP_PATH = path.resolve(
  __dirname,
  "..",
  "astrapage-typora-theme.zip"
);

function makeInfoPlist(shortVersion, bundleVersion) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    "<dict>",
    "  <key>CFBundleIdentifier</key>",
    "  <string>abnerworks.Typora</string>",
    "  <key>CFBundleShortVersionString</key>",
    `  <string>${shortVersion}</string>`,
    "  <key>CFBundleVersion</key>",
    `  <string>${bundleVersion}</string>`,
    "</dict>",
    "</plist>",
    "",
  ].join("\n");
}

function makeMockIndexHtml({ versionTag = "1.10.8", eol = "\n" } = {}) {
  const lines = [
    "<!doctype html>",
    "<html>",
    "<head>",
    `  <meta name="typora-version" content="${versionTag}">`,
    "  <script>",
    "    var mathPackages = ['noundefined', 'autoload', 'ams', 'textmacros', 'xypic'];",
    "    window.MathJax = {",
    "      tex: { packages: mathPackages },",
    "      startup: {",
    "        ready: function () {",
    "          MathJax.startup.defaultReady();",
    "        }",
    "      }",
    "    };",
    "  </script>",
    "</head>",
    "<body>",
    '  <div id="write" contenteditable="true"></div>',
    "</body>",
    "</html>",
    "",
  ];
  return lines.join(eol);
}

function makeLegacyPythonPatchedHtml({
  wrappedInIife = false,
  withPriorCode = false,
} = {}) {
  const legacyBlock = wrappedInIife
    ? [
        "          // Legacy pifont support",
        "          (function () {",
        "            const { CommandMap } = MathJax._.input.tex.TokenMap;",
        "            const { Configuration } = MathJax._.input.tex.Configuration;",
        "            const DING_MAP = { 51: '✓', 172: '①', 182: '❶' };",
        "            new CommandMap('pifont', { ding: 'Ding' }, {",
        "              Ding(parser, name) {",
        "                const code = parser.GetArgument(name);",
        "                const ch = DING_MAP[code];",
        "                if (ch) parser.Push(parser.create('token', 'mtext', {}, ch));",
        "              }",
        "            });",
        "            Configuration.create('pifont', { handler: { macro: ['pifont'] } });",
        "          })();",
      ]
    : [
        "          // Legacy pifont support",
        "          const { CommandMap } = MathJax._.input.tex.TokenMap;",
        "          const { Configuration } = MathJax._.input.tex.Configuration;",
        "          const DING_MAP = { 51: '✓', 172: '①', 182: '❶' };",
        "          new CommandMap('pifont', { ding: 'Ding' }, {",
        "            Ding(parser, name) {",
        "              const code = parser.GetArgument(name);",
        "              const ch = DING_MAP[code];",
        "              if (ch) parser.Push(parser.create('token', 'mtext', {}, ch));",
        "            }",
        "          });",
        "          Configuration.create('pifont', { handler: { macro: ['pifont'] } });",
      ];

  const lines = [
    "<!doctype html>",
    "<html>",
    "<head>",
    '  <meta name="typora-version" content="1.10.8">',
    "  <script>",
    "    var mathPackages = ['noundefined', 'autoload', 'ams', 'textmacros', 'xypic', 'pifont'];",
    "    window.MathJax = {",
    "      tex: { packages: mathPackages },",
    "      startup: {",
    "        ready: function () {",
    ...(withPriorCode ? ["          window.__typoraReadyStarted = true;"] : []),
    ...legacyBlock,
    "          MathJax.startup.defaultReady();",
    "        }",
    "      }",
    "    };",
    "  </script>",
    "</head>",
    "<body>",
    '  <div id="write" contenteditable="true"></div>',
    "</body>",
    "</html>",
    "",
  ];
  return lines.join("\n");
}

function createTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createMockMacApp(
  baseDir,
  { shortVersion = "1.10.8", bundleVersion = "7269", html } = {}
) {
  const appDir = path.join(baseDir, "Typora.app");
  const contentsDir = path.join(appDir, "Contents");
  const typeMarkDir = path.join(contentsDir, "Resources", "TypeMark");
  fs.mkdirSync(typeMarkDir, { recursive: true });
  fs.writeFileSync(
    path.join(contentsDir, "Info.plist"),
    makeInfoPlist(shortVersion, bundleVersion),
    "utf8"
  );
  const indexPath = path.join(typeMarkDir, "index.html");
  const content = html ?? makeMockIndexHtml({ versionTag: shortVersion });
  fs.writeFileSync(indexPath, content, "utf8");
  return { appDir, typeMarkDir, indexPath, originalContent: content };
}

function createMockElectronInstall(
  baseDir,
  { version = "1.10.8", legacySubdir = false, eol = "\r\n", html } = {}
) {
  const appDir = path.join(baseDir, "Typora");
  const htmlDir = legacySubdir
    ? path.join(appDir, "resources", "app")
    : path.join(appDir, "resources");
  fs.mkdirSync(htmlDir, { recursive: true });
  fs.writeFileSync(
    path.join(htmlDir, "package.json"),
    `${JSON.stringify({ name: "typora", version }, null, 2)}\n`,
    "utf8"
  );
  const windowHtmlPath = path.join(htmlDir, "window.html");
  const content = html ?? makeMockIndexHtml({ versionTag: version, eol });
  fs.writeFileSync(windowHtmlPath, content, "utf8");
  return { appDir, htmlDir, windowHtmlPath, originalContent: content };
}

function listFilesRecursive(rootDir) {
  const results = [];
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        results.push(path.relative(rootDir, full).replace(/\\/g, "/"));
      }
    }
  };
  walk(rootDir);
  return results.sort();
}

describe("pifont-map.json and platform detection helpers", () => {
  it("loads all 46 canonical pifont entries from shared enhance/pifont-map.json", () => {
    const map = loadPifontMap();
    assert.equal(Object.keys(map).length, 46);
    assert.equal(map["51"], "✓");
    assert.equal(map["53"], "✕");
    assert.equal(map["56"], "✘");
    assert.equal(map["172"], "①");
    assert.equal(map["181"], "⑩");
    assert.equal(map["182"], "❶");
    assert.equal(map["191"], "❿");
    assert.equal(map["192"], "➀");
    assert.equal(map["201"], "➉");
    assert.equal(map["202"], "➊");
    assert.equal(map["211"], "➓");
  });

  it("parses macOS Info.plist version fields cleanly", () => {
    const both = parseInfoPlistVersion(makeInfoPlist("1.10.8", "7269"));
    assert.equal(both.displayVersion, "1.10.8 (7269)");
    assert.equal(both.slug, "1.10.8-7269");

    const single = parseInfoPlistVersion(
      "<dict><key>CFBundleShortVersionString</key><string>1.11.0</string></dict>"
    );
    assert.equal(single.displayVersion, "1.11.0");
    assert.equal(single.slug, "1.11.0");

    const missing = parseInfoPlistVersion("<dict></dict>");
    assert.equal(missing.displayVersion, "unknown");
  });

  it("auto-detects macOS, Windows, and Linux paths and default backup directories", () => {
    assert.equal(
      getDefaultBackupDir({ platform: "darwin", homedir: "/Users/alice" }),
      "/Users/alice/Library/Application Support/abnerworks.Typora/astrapage-patches"
    );
    assert.equal(
      getDefaultBackupDir({
        platform: "win32",
        env: { APPDATA: "C:\\Users\\alice\\AppData\\Roaming" },
        homedir: "C:\\Users\\alice",
      }),
      path.join(
        "C:\\Users\\alice\\AppData\\Roaming",
        "Typora",
        "astrapage-patches"
      )
    );
    assert.equal(
      getDefaultBackupDir({ platform: "linux", homedir: "/home/alice" }),
      "/home/alice/.config/Typora/astrapage-patches"
    );

    const macDetected = detectTyporaInstallation({
      platform: "darwin",
      homedir: "/Users/alice",
      existsSync: p =>
        p === "/Applications/Typora.app/Contents/Resources/TypeMark/index.html",
    });
    assert.equal(macDetected.platformKind, "macos");
    assert.equal(
      macDetected.targetPath,
      "/Applications/Typora.app/Contents/Resources/TypeMark/index.html"
    );

    const winDetected = detectTyporaInstallation({
      platform: "win32",
      homedir: "/home/winuser",
      env: {
        ProgramFiles: "/fake-pf",
        LOCALAPPDATA: "/fake-local",
        APPDATA: "/fake-roaming",
      },
      existsSync: p =>
        p === "/fake-local/Programs/Typora/resources/window.html",
    });
    assert.equal(winDetected.platformKind, "windows");
    assert.equal(
      winDetected.targetPath,
      "/fake-local/Programs/Typora/resources/window.html"
    );

    const linuxDetected = detectTyporaInstallation({
      platform: "linux",
      homedir: "/home/alice",
      existsSync: p => p === "/opt/typora/resources/app/window.html",
    });
    assert.equal(linuxDetected.platformKind, "linux");
    assert.equal(
      linuxDetected.targetPath,
      "/opt/typora/resources/app/window.html"
    );
  });
});

describe("generated pifont snippet in mock MathJax v3 sandbox", () => {
  function runPifontInSandbox({ packages, useSymbolMap = false } = {}) {
    const commandMaps = [];
    const configurations = new Map();

    class MockCommandMap {
      constructor(name, macros, methods) {
        this.name = name;
        this.macros = macros;
        this.methods = methods;
        commandMaps.push(this);
      }
    }

    const texInput = {
      Configuration: {
        Configuration: {
          create(name, def) {
            configurations.set(name, JSON.parse(JSON.stringify(def)));
          },
        },
      },
      ConfigurationHandler: {
        ConfigurationHandler: {
          get(name) {
            return configurations.get(name);
          },
        },
      },
    };

    if (useSymbolMap) {
      texInput.SymbolMap = { CommandMap: MockCommandMap };
    } else {
      texInput.TokenMap = { CommandMap: MockCommandMap };
    }

    const sandbox = {
      MathJax: {
        config: { tex: { packages } },
        _: { input: { tex: texInput } },
      },
    };

    const snippet = buildPifontBlock(loadPifontMap());
    const context = vm.createContext(sandbox);
    vm.runInContext(snippet, context);

    return {
      sandbox,
      snippet,
      context,
      commandMaps,
      configurations,
    };
  }

  function invokeDing(dingFn, getArgImpl) {
    const pushed = [];
    const parser = {
      GetArgument(name) {
        assert.equal(name, "\\ding");
        return getArgImpl();
      },
      create(kind, tag, attrs, text) {
        return {
          kind,
          tag,
          attrs: JSON.parse(JSON.stringify(attrs)),
          text,
        };
      },
      Push(node) {
        pushed.push(node);
      },
    };
    dingFn(parser, "\\ding");
    return pushed;
  }

  it("handles Array packages, TokenMap, all 46 valid codes, whitespace, empty, partial, and unknown args without throwing", () => {
    const packages = ["noundefined", "autoload", "ams", "textmacros", "xypic"];
    const { commandMaps, configurations, snippet, context } =
      runPifontInSandbox({ packages, useSymbolMap: false });

    assert.ok(packages.includes("pifont"));
    assert.equal(commandMaps.length, 1);
    assert.deepEqual(configurations.get("pifont"), {
      handler: { macro: ["pifont"] },
    });

    const dingFn = commandMaps[0].methods.Ding;
    const map = loadPifontMap();

    // Every canonical code resolves to its exact Unicode glyph.
    for (const [code, glyph] of Object.entries(map)) {
      const nodes = invokeDing(dingFn, () => code);
      assert.equal(nodes.length, 1);
      assert.deepEqual(nodes[0], {
        kind: "token",
        tag: "mtext",
        attrs: {},
        text: glyph,
      });
    }

    // Specific spot checks: \ding{182} and whitespace \ding{ 51 }
    assert.deepEqual(
      invokeDing(dingFn, () => "182"),
      [{ kind: "token", tag: "mtext", attrs: {}, text: "❶" }]
    );
    assert.deepEqual(
      invokeDing(dingFn, () => " 51 "),
      [{ kind: "token", tag: "mtext", attrs: {}, text: "✓" }]
    );

    // Empty \ding{}
    assert.deepEqual(
      invokeDing(dingFn, () => ""),
      [
        {
          kind: "token",
          tag: "mtext",
          attrs: { mathcolor: "#cc0000" },
          text: "\\ding{}",
        },
      ]
    );

    // Partial mid-keystroke \ding{18 (both returned string AND thrown MissingCloseBrace)
    assert.deepEqual(
      invokeDing(dingFn, () => "18"),
      [
        {
          kind: "token",
          tag: "mtext",
          attrs: { mathcolor: "#cc0000" },
          text: "\\ding{18}",
        },
      ]
    );
    assert.deepEqual(
      invokeDing(dingFn, () => {
        throw new Error("Missing close brace for \\ding{18");
      }),
      [
        {
          kind: "token",
          tag: "mtext",
          attrs: { mathcolor: "#cc0000" },
          text: "\\ding{}",
        },
      ]
    );

    // Unknown numeric \ding{999} and prototype key \ding{toString}
    assert.deepEqual(
      invokeDing(dingFn, () => "999"),
      [
        {
          kind: "token",
          tag: "mtext",
          attrs: { mathcolor: "#cc0000" },
          text: "\\ding{999}",
        },
      ]
    );
    assert.deepEqual(
      invokeDing(dingFn, () => "toString"),
      [
        {
          kind: "token",
          tag: "mtext",
          attrs: { mathcolor: "#cc0000" },
          text: "\\ding{toString}",
        },
      ]
    );

    // Re-running snippet in same MathJax context is idempotent
    vm.runInContext(snippet, context);
    assert.equal(packages.filter(p => p === "pifont").length, 1);
    assert.equal(commandMaps.length, 1);
  });

  it("supports {'[+]': [...]} package config and MathJax v3.0-3.1 SymbolMap fallback", () => {
    const packages = { "[+]": ["ams"] };
    const { commandMaps, configurations } = runPifontInSandbox({
      packages,
      useSymbolMap: true,
    });

    assert.deepEqual(packages["[+]"], ["ams", "pifont"]);
    assert.equal(commandMaps.length, 1);
    assert.ok(configurations.has("pifont"));

    const dingFn = commandMaps[0].methods.Ding;
    assert.deepEqual(
      invokeDing(dingFn, () => "172"),
      [{ kind: "token", tag: "mtext", attrs: {}, text: "①" }]
    );
  });
});

describe("mock macOS Typora.app full lifecycle", () => {
  it("supports status, dry-run, modular apply, idempotency, sidecar freshness, partial restore, and byte-exact full restore", () => {
    const tmp = createTempDir("astrapage-mac-");
    try {
      const { appDir, typeMarkDir, indexPath, originalContent } =
        createMockMacApp(tmp);
      const originalBuf = Buffer.from(originalContent, "utf8");
      const backupDir = path.join(tmp, "backups-root");
      const sidecarPath = path.join(typeMarkDir, SIDECAR_FILENAME);

      // 1. Initial clean status
      const st0 = runStatus({ appPath: appDir, backupDir });
      assert.equal(st0.state.install.platformKind, "macos");
      assert.equal(
        st0.state.install.versionInfo.displayVersion,
        "1.10.8 (7269)"
      );
      assert.equal(st0.state.pifont.state, "not-installed");
      assert.equal(st0.state.enhance.state, "not-installed");
      assert.match(st0.output, /Modification Scope & Mechanism:/);

      // 2. Dry-run apply --pifont causes ZERO disk mutations
      const dry = runApply({
        appPath: appDir,
        backupDir,
        pifont: true,
        dryRun: true,
      });
      assert.equal(dry.dryRun, true);
      assert.equal(dry.changed, true);
      assert.match(dry.output, /\[DRY-RUN\]/);
      assert.match(dry.output, /astrapage-patch:pifont:start v1/);
      assert.equal(fs.readFileSync(indexPath).equals(originalBuf), true);
      assert.equal(fs.existsSync(backupDir), false);
      assert.equal(fs.existsSync(sidecarPath), false);

      // 3. Real apply --pifont
      const app1 = runApply({ appPath: appDir, backupDir, pifont: true });
      assert.equal(app1.changed, true);
      const htmlAfterPifont = fs.readFileSync(indexPath, "utf8");
      assert.ok(htmlAfterPifont.includes(PIFONT_START_MARKER));
      assert.ok(htmlAfterPifont.includes(PIFONT_END_MARKER));
      assert.ok(!htmlAfterPifont.includes(ENHANCE_START_MARKER));
      // Must NOT mutate var mathPackages = [...]
      assert.ok(
        htmlAfterPifont.includes(
          "var mathPackages = ['noundefined', 'autoload', 'ams', 'textmacros', 'xypic'];"
        )
      );
      assert.equal(fs.existsSync(sidecarPath), false);
      assert.equal(fs.existsSync(app1.manifest.backupPath), true);
      assert.equal(
        fs.readFileSync(app1.manifest.backupPath).equals(originalBuf),
        true
      );

      // 4. Add --enhance on top of --pifont (backup stays original pristine HTML!)
      const app2 = runApply({ appPath: appDir, backupDir, enhance: true });
      assert.equal(app2.changed, true);
      const htmlAfterBoth = fs.readFileSync(indexPath, "utf8");
      assert.ok(htmlAfterBoth.includes(PIFONT_START_MARKER));
      assert.ok(
        htmlAfterBoth.includes(
          `${ENHANCE_START_MARKER}${ENHANCE_SCRIPT_TAG}${ENHANCE_END_MARKER}`
        )
      );
      assert.equal(fs.existsSync(sidecarPath), true);
      assert.equal(
        computeSha256(fs.readFileSync(sidecarPath)),
        computeSha256(fs.readFileSync(REPO_ENHANCE_PATH))
      );
      assert.equal(app2.manifest.backupPath, app1.manifest.backupPath);
      assert.equal(app2.manifest.originalSha256, computeSha256(originalBuf));

      // 5. Repeat apply --all is 100% idempotent
      const app3 = runApply({ appPath: appDir, backupDir, all: true });
      assert.equal(app3.changed, false);
      assert.equal(fs.readFileSync(indexPath, "utf8"), htmlAfterBoth);
      assert.equal(htmlAfterBoth.split(PIFONT_START_MARKER).length - 1, 1);
      assert.equal(htmlAfterBoth.split(ENHANCE_START_MARKER).length - 1, 1);

      // 6. Sidecar SHA-256 freshness detection
      const stFresh = runStatus({ appPath: appDir, backupDir });
      assert.equal(stFresh.state.pifont.state, "installed");
      assert.equal(stFresh.state.enhance.state, "installed");
      assert.equal(stFresh.state.enhance.sidecarStatus, "fresh");

      fs.writeFileSync(sidecarPath, "// outdated sidecar\n", "utf8");
      const stStale = runStatus({ appPath: appDir, backupDir });
      assert.equal(stStale.state.enhance.state, "stale");
      assert.equal(stStale.state.enhance.sidecarStatus, "outdated");

      const refreshEnhance = runApply({
        appPath: appDir,
        backupDir,
        enhance: true,
      });
      assert.equal(refreshEnhance.changed, true);
      assert.equal(
        runStatus({ appPath: appDir, backupDir }).state.enhance.sidecarStatus,
        "fresh"
      );

      // 7. Partial restore --enhance keeps --pifont intact & removes sidecar
      const restEnhance = runRestore({
        appPath: appDir,
        backupDir,
        enhance: true,
      });
      assert.equal(restEnhance.changed, true);
      assert.equal(restEnhance.removedSidecar, true);
      assert.equal(fs.existsSync(sidecarPath), false);
      const managedAfterRestEnhance = detectManagedPatches(
        fs.readFileSync(indexPath, "utf8")
      );
      assert.equal(managedAfterRestEnhance.pifont.present, true);
      assert.equal(managedAfterRestEnhance.enhance.present, false);

      // 8. Partial restore --pifont removes last patch -> restores byte-exact original!
      const restPifont = runRestore({
        appPath: appDir,
        backupDir,
        pifont: true,
      });
      assert.equal(restPifont.changed, true);
      assert.equal(restPifont.restoredFromBackup, true);
      assert.equal(fs.readFileSync(indexPath).equals(originalBuf), true);

      const stClean = runStatus({ appPath: appDir, backupDir });
      assert.equal(stClean.state.pifont.state, "not-installed");
      assert.equal(stClean.state.enhance.state, "not-installed");
      assert.equal(stClean.state.wipedByUpgrade, false);

      // 9. Re-apply --all then dry-run restore --all then real restore --all
      runApply({ appPath: appDir, backupDir, all: true });
      const htmlPatchedAgain = fs.readFileSync(indexPath);

      const dryRestore = runRestore({
        appPath: appDir,
        backupDir,
        all: true,
        dryRun: true,
      });
      assert.equal(dryRestore.dryRun, true);
      assert.equal(fs.readFileSync(indexPath).equals(htmlPatchedAgain), true);
      assert.equal(fs.existsSync(sidecarPath), true);

      const fullRestore = runRestore({ appPath: appDir, backupDir, all: true });
      assert.equal(fullRestore.restoredFromBackup, true);
      assert.equal(fullRestore.removedSidecar, true);
      assert.equal(fs.readFileSync(indexPath).equals(originalBuf), true);
      assert.equal(fs.existsSync(sidecarPath), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("mock Windows/Linux resources/window.html lifecycle", () => {
  it("supports modern resources/window.html (CRLF) and legacy resources/app/window.html", () => {
    const tmp = createTempDir("astrapage-winlinux-");
    try {
      const { appDir, htmlDir, windowHtmlPath, originalContent } =
        createMockElectronInstall(tmp, {
          version: "1.10.8",
          legacySubdir: false,
          eol: "\r\n",
        });
      const originalBuf = Buffer.from(originalContent, "utf8");
      const backupDir = path.join(tmp, "backups");
      const sidecarPath = path.join(htmlDir, SIDECAR_FILENAME);

      const st0 = runStatus({ appPath: appDir, backupDir });
      assert.equal(st0.state.install.targetPath, windowHtmlPath);
      assert.equal(st0.state.install.versionInfo.displayVersion, "1.10.8");
      assert.equal(st0.state.codesign.status, "not-applicable");

      const app1 = runApply({ appPath: appDir, backupDir, all: true });
      assert.equal(app1.changed, true);
      assert.equal(fs.existsSync(sidecarPath), true);
      const patched = fs.readFileSync(windowHtmlPath, "utf8");
      assert.ok(patched.includes("\r\n"));
      assert.ok(patched.includes(PIFONT_START_MARKER));
      assert.ok(patched.includes(ENHANCE_START_MARKER));

      // Repeat apply --all is idempotent
      const appRepeat = runApply({ appPath: appDir, backupDir, all: true });
      assert.equal(appRepeat.changed, false);

      // Partial restore --pifont keeps --enhance and sidecar
      const restPifont = runRestore({
        appPath: appDir,
        backupDir,
        pifont: true,
      });
      assert.equal(restPifont.changed, true);
      assert.equal(fs.existsSync(sidecarPath), true);
      const managed = detectManagedPatches(
        fs.readFileSync(windowHtmlPath, "utf8")
      );
      assert.equal(managed.pifont.present, false);
      assert.equal(managed.enhance.present, true);

      // Full restore --all restores byte-exact CRLF original and removes sidecar
      const restAll = runRestore({ appPath: appDir, backupDir, all: true });
      assert.equal(restAll.restoredFromBackup, true);
      assert.equal(restAll.removedSidecar, true);
      assert.equal(fs.readFileSync(windowHtmlPath).equals(originalBuf), true);
      assert.equal(fs.existsSync(sidecarPath), false);

      // Also verify legacy resources/app/window.html auto-detection via --app
      const legacyBase = path.join(tmp, "legacy-install");
      const legacy = createMockElectronInstall(legacyBase, {
        version: "0.11.18",
        legacySubdir: true,
        eol: "\n",
      });
      const legacyStatus = runStatus({
        appPath: legacy.appDir,
        backupDir: path.join(tmp, "legacy-backups"),
      });
      assert.equal(
        legacyStatus.state.install.targetPath,
        legacy.windowHtmlPath
      );
      assert.equal(
        legacyStatus.state.install.versionInfo.displayVersion,
        "0.11.18"
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("upgrade wipe detection and cross-version restore safety", () => {
  it("detects 1.10.8 -> 1.11.0 upgrade wipe, refuses cross-version restore without --force, preserves old backup on re-apply, and allows --force", () => {
    const tmp = createTempDir("astrapage-upgrade-");
    try {
      const { appDir, typeMarkDir, indexPath, originalContent } =
        createMockMacApp(tmp, {
          shortVersion: "1.10.8",
          bundleVersion: "7269",
        });
      const v1OriginalBuf = Buffer.from(originalContent, "utf8");
      const backupDir = path.join(tmp, "backups");
      const sidecarPath = path.join(typeMarkDir, SIDECAR_FILENAME);

      const appV1 = runApply({ appPath: appDir, backupDir, all: true });
      const v1BackupPath = appV1.manifest.backupPath;
      assert.equal(fs.existsSync(v1BackupPath), true);

      // Simulate Typora upgrade 1.10.8 (7269) -> 1.11.0 (7400)
      const v2Html = makeMockIndexHtml({ versionTag: "1.11.0" });
      const v2Buf = Buffer.from(v2Html, "utf8");
      fs.writeFileSync(
        path.join(appDir, "Contents", "Info.plist"),
        makeInfoPlist("1.11.0", "7400"),
        "utf8"
      );
      fs.writeFileSync(indexPath, v2Buf);
      fs.unlinkSync(sidecarPath);

      // status reports wiped-by-upgrade
      const stUpgraded = runStatus({ appPath: appDir, backupDir });
      assert.equal(stUpgraded.state.wipedByUpgrade, true);
      assert.equal(stUpgraded.state.pifont.state, "wiped-by-upgrade");
      assert.equal(stUpgraded.state.enhance.state, "wiped-by-upgrade");
      assert.match(stUpgraded.output, /wiped-by-upgrade/);

      // restore --all refuses cross-version rollback without --force
      assert.throws(
        () => runRestore({ appPath: appDir, backupDir, all: true }),
        /Refusing cross-version restore/
      );
      assert.equal(fs.readFileSync(indexPath).equals(v2Buf), true);

      // apply --all creates a NEW version-stamped backup without touching v1 backup
      const appV2 = runApply({ appPath: appDir, backupDir, all: true });
      assert.notEqual(appV2.manifest.backupPath, v1BackupPath);
      assert.equal(fs.existsSync(v1BackupPath), true);
      assert.equal(fs.readFileSync(v1BackupPath).equals(v1OriginalBuf), true);
      assert.equal(
        fs.readFileSync(appV2.manifest.backupPath).equals(v2Buf),
        true
      );
      assert.equal(appV2.manifest.history.length, 2);

      // Separate upgrade scenario verifying --force override works when explicitly requested
      const tmpForce = createTempDir("astrapage-force-");
      try {
        const mockF = createMockMacApp(tmpForce, {
          shortVersion: "1.10.8",
          bundleVersion: "7269",
        });
        const bakForce = path.join(tmpForce, "backups");
        runApply({ appPath: mockF.appDir, backupDir: bakForce, all: true });

        fs.writeFileSync(
          path.join(mockF.appDir, "Contents", "Info.plist"),
          makeInfoPlist("1.11.0", "7400"),
          "utf8"
        );
        fs.writeFileSync(
          mockF.indexPath,
          makeMockIndexHtml({ versionTag: "1.11.0" }),
          "utf8"
        );

        const forced = runRestore({
          appPath: mockF.appDir,
          backupDir: bakForce,
          all: true,
          force: true,
        });
        assert.equal(forced.restoredFromBackup, true);
        assert.equal(
          fs.readFileSync(mockF.indexPath, "utf8"),
          mockF.originalContent
        );
      } finally {
        fs.rmSync(tmpForce, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("legacy manual Python patch detection and --migrate-legacy", () => {
  it("detects unmanaged legacy patch, refuses double-inject, and cleanly migrates unwrapped legacy block", () => {
    const tmp = createTempDir("astrapage-legacy-");
    try {
      const pristineHtml = makeMockIndexHtml({ versionTag: "1.10.8" });
      const legacyHtml = makeLegacyPythonPatchedHtml({
        wrappedInIife: false,
        withPriorCode: false,
      });
      const { appDir, indexPath } = createMockMacApp(tmp, { html: legacyHtml });
      const backupDir = path.join(tmp, "backups");

      assert.equal(detectLegacyPifontPatch(legacyHtml).detected, true);

      // status reports legacy-unmanaged
      const st = runStatus({ appPath: appDir, backupDir });
      assert.equal(st.state.pifont.state, "legacy-unmanaged");
      assert.match(st.output, /pifont\s*:\s*legacy-unmanaged/);
      assert.match(st.output, /--migrate-legacy/);

      // apply --pifont without --migrate-legacy refuses
      assert.throws(
        () => runApply({ appPath: appDir, backupDir, pifont: true }),
        /Refusing to double-inject.*--migrate-legacy/s
      );
      assert.equal(fs.readFileSync(indexPath, "utf8"), legacyHtml);

      // apply --all --migrate-legacy --dry-run does not modify disk
      const dryMig = runApply({
        appPath: appDir,
        backupDir,
        all: true,
        migrateLegacy: true,
        dryRun: true,
      });
      assert.equal(dryMig.dryRun, true);
      assert.equal(dryMig.migratedLegacy, true);
      assert.equal(fs.readFileSync(indexPath, "utf8"), legacyHtml);
      assert.equal(fs.existsSync(backupDir), false);

      // apply --all --migrate-legacy cleanly strips legacy block, backs up pristine HTML, and applies managed patches
      const mig = runApply({
        appPath: appDir,
        backupDir,
        all: true,
        migrateLegacy: true,
      });
      assert.equal(mig.migratedLegacy, true);
      assert.equal(
        fs.readFileSync(mig.manifest.backupPath, "utf8"),
        pristineHtml
      );

      const patched = fs.readFileSync(indexPath, "utf8");
      assert.equal(detectLegacyPifontPatch(patched).detected, false);
      assert.ok(patched.includes(PIFONT_START_MARKER));
      assert.ok(patched.includes(ENHANCE_START_MARKER));
      assert.ok(
        patched.includes(
          "var mathPackages = ['noundefined', 'autoload', 'ams', 'textmacros', 'xypic'];"
        )
      );

      const stAfter = runStatus({ appPath: appDir, backupDir });
      assert.equal(stAfter.state.pifont.state, "installed");
      assert.equal(stAfter.state.enhance.state, "installed");

      // restore --all restores the clean pristine HTML (no legacy remnants)
      runRestore({ appPath: appDir, backupDir, all: true });
      assert.equal(fs.readFileSync(indexPath, "utf8"), pristineHtml);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("strips IIFE-wrapped legacy block while preserving unrelated prior statements inside ready()", () => {
    const legacyIifeHtml = makeLegacyPythonPatchedHtml({
      wrappedInIife: true,
      withPriorCode: true,
    });
    const stripped = stripLegacyPifontPatch(legacyIifeHtml);
    assert.equal(stripped.removedLegacyMathPackage, true);
    assert.equal(stripped.removedLegacyBlock, true);
    assert.equal(detectLegacyPifontPatch(stripped.html).detected, false);
    assert.ok(stripped.html.includes("window.__typoraReadyStarted = true;"));
    assert.ok(stripped.html.includes("MathJax.startup.defaultReady();"));
    assert.ok(
      stripped.html.includes(
        "var mathPackages = ['noundefined', 'autoload', 'ams', 'textmacros', 'xypic'];"
      )
    );
  });
});

describe("CLI subprocess and file-scope guarantees", () => {
  it("runs --help, status, apply --all, and restore --all via CLI with exact minimal file scope", () => {
    const tmp = createTempDir("astrapage-cli-");
    try {
      const { appDir, indexPath, originalContent } = createMockMacApp(tmp);
      const backupDir = path.join(tmp, "backups");
      const filesBefore = listFilesRecursive(appDir);

      const helpOut = execFileSync(
        process.execPath,
        [PATCH_CLI_PATH, "--help"],
        {
          encoding: "utf8",
        }
      );
      assert.match(helpOut, /Exact Modification Scope & Mechanism:/);
      assert.match(helpOut, /TypeMark\/index\.html/);
      assert.match(helpOut, /window\.html/);
      assert.match(helpOut, /--migrate-legacy/);

      const applyOut = execFileSync(
        process.execPath,
        [
          PATCH_CLI_PATH,
          "apply",
          "--all",
          "--app",
          appDir,
          "--backup-dir",
          backupDir,
        ],
        { encoding: "utf8" }
      );
      assert.match(applyOut, /Applied AstraPage Typora patches successfully/);

      // ONLY index.html was modified + astrapage-enhance.js sidecar added inside Typora.app
      const filesAfterApply = listFilesRecursive(appDir);
      assert.deepEqual(
        filesAfterApply,
        [
          ...filesBefore,
          "Contents/Resources/TypeMark/astrapage-enhance.js",
        ].sort()
      );

      const restoreOut = execFileSync(
        process.execPath,
        [
          PATCH_CLI_PATH,
          "restore",
          "--all",
          "--app",
          appDir,
          "--backup-dir",
          backupDir,
        ],
        { encoding: "utf8" }
      );
      assert.match(restoreOut, /Restored byte-exact original/);
      assert.deepEqual(listFilesRecursive(appDir), filesBefore);
      assert.equal(fs.readFileSync(indexPath, "utf8"), originalContent);

      // Missing patch flag exits non-zero cleanly
      assert.throws(() => {
        execFileSync(
          process.execPath,
          [PATCH_CLI_PATH, "apply", "--app", appDir, "--backup-dir", backupDir],
          { encoding: "utf8", stdio: "pipe" }
        );
      });
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("refuses to write when MathJax.startup.defaultReady() anchor is missing", () => {
    const tmp = createTempDir("astrapage-anchor-");
    try {
      const brokenHtml =
        "<!doctype html><html><body>No MathJax</body></html>\n";
      const { appDir, indexPath } = createMockMacApp(tmp, { html: brokenHtml });
      const backupDir = path.join(tmp, "backups");

      assert.throws(
        () => runApply({ appPath: appDir, backupDir, pifont: true }),
        /MathJax\.startup\.defaultReady/
      );
      assert.equal(fs.readFileSync(indexPath, "utf8"), brokenHtml);
      assert.equal(fs.existsSync(backupDir), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("HTML/JS scanner edge cases for anchor discovery and legacy migration", () => {
  it("handles apostrophes in HTML comments/titles, same-line URL comments before <script>, commented-out <script> blocks, and JS regex literals with quotes", () => {
    const trickyHtml = [
      "<!doctype html>",
      "<html>",
      "<head>",
      "  <!-- Don't edit Typora's built-in file -->",
      "  <title>Typora's Editor</title>",
      "  <!-- <script>MathJax.startup.defaultReady();</script> -->",
      "  <!-- https://typora.io --><script>",
      "    var cleanSingle = function (s) { return s.replace(/'/g, ''); };",
      '    var cleanDouble = function (s) { return s.replace(/"/g, ""); };',
      '    var fakeBodyTag = "</body>";',
      "    var mathPackages = ['noundefined', 'autoload', 'ams'];",
      "    window.MathJax = {",
      "      tex: { packages: mathPackages },",
      "      startup: {",
      "        ready: function () {",
      "          // MathJax.startup.defaultReady();",
      "          MathJax.startup.defaultReady();",
      "        }",
      "      }",
      "    };",
      "  </script>",
      "</head>",
      "<body>",
      '  <div id="write"></div>',
      "</body>",
      "<!-- </body> -->",
      "</html>",
      "",
    ].join("\n");

    const map = loadPifontMap();
    const withPifont = applyPifontToHtml(trickyHtml, map);
    assert.ok(withPifont.includes(PIFONT_START_MARKER));
    // Commented-out <script> MUST remain untouched
    assert.ok(
      withPifont.includes(
        "  <!-- <script>MathJax.startup.defaultReady();</script> -->"
      )
    );
    // Injected block MUST appear right before the active MathJax.startup.defaultReady(); (after the // comment)
    const commentIdx = withPifont.indexOf("// MathJax.startup.defaultReady();");
    const markerIdx = withPifont.indexOf(PIFONT_START_MARKER);
    const activeCallIdx = withPifont.lastIndexOf(
      "MathJax.startup.defaultReady();"
    );
    assert.ok(commentIdx < markerIdx && markerIdx < activeCallIdx);

    // Enhance injection skips fakeBodyTag inside <script> and <!-- </body> --> comment
    const withBoth = applyEnhanceToHtml(withPifont);
    const enhanceIdx = withBoth.indexOf(ENHANCE_START_MARKER);
    const realBodyCloseIdx = withBoth.indexOf("</body>\n<!-- </body> -->");
    assert.ok(enhanceIdx > 0 && enhanceIdx < realBodyCloseIdx);
    assert.ok(withBoth.includes('var fakeBodyTag = "</body>";'));
    assert.ok(withBoth.includes("<!-- </body> -->"));
  });

  it("refuses when MathJax.startup.defaultReady() only appears inside an HTML comment", () => {
    const onlyCommentedHtml = [
      "<!doctype html>",
      "<html><head>",
      "<!-- <script>MathJax.startup.defaultReady();</script> -->",
      "</head><body></body></html>",
    ].join("\n");
    assert.throws(
      () => applyPifontToHtml(onlyCommentedHtml, loadPifontMap()),
      /MathJax\.startup\.defaultReady/
    );
  });

  it("migrates legacy pifont patch cleanly even with apostrophes in HTML comments and quote-containing regex literals in <script>", () => {
    const trickyLegacyHtml = [
      "<!doctype html>",
      "<html>",
      "<head>",
      "  <!-- Don't edit -->",
      "  <title>Typora's Editor</title>",
      "  <!-- https://typora.io --><script>",
      "    var quoteRe = /'/g;",
      "    var mathPackages = ['noundefined', 'ams', 'pifont'];",
      "    window.MathJax = {",
      "      startup: {",
      "        ready: function () {",
      "          var hasQuote = /'/g.test('a');",
      "          const { CommandMap } = MathJax._.input.tex.TokenMap;",
      "          const { Configuration } = MathJax._.input.tex.Configuration;",
      "          const DING_MAP = { 182: '❶' };",
      "          new CommandMap('pifont', { ding: 'Ding' }, {});",
      "          Configuration.create('pifont', { handler: { macro: ['pifont'] } });",
      "          MathJax.startup.defaultReady();",
      "        }",
      "      }",
      "    };",
      "  </script>",
      "</head>",
      "<body></body>",
      "</html>",
      "",
    ].join("\n");

    assert.equal(detectLegacyPifontPatch(trickyLegacyHtml).detected, true);
    const stripped = stripLegacyPifontPatch(trickyLegacyHtml);
    assert.equal(stripped.removedLegacyMathPackage, true);
    assert.equal(stripped.removedLegacyBlock, true);
    assert.equal(detectLegacyPifontPatch(stripped.html).detected, false);
    assert.ok(stripped.html.includes("var hasQuote = /'/g.test('a');"));
    assert.ok(stripped.html.includes("MathJax.startup.defaultReady();"));
    assert.equal(
      stripped.html.includes("var mathPackages = ['noundefined', 'ams'];"),
      true
    );
  });
});

function extractZipToDir(zipBuffer, destDir) {
  const EOCD_SIG = 0x06054b50;
  const CENTRAL_SIG = 0x02014b50;
  const LOCAL_SIG = 0x04034b50;

  let eocdOffset = -1;
  for (
    let pos = zipBuffer.length - 22;
    pos >= Math.max(0, zipBuffer.length - 65557);
    pos -= 1
  ) {
    if (zipBuffer.readUInt32LE(pos) === EOCD_SIG) {
      const commentLen = zipBuffer.readUInt16LE(pos + 20);
      if (pos + 22 + commentLen === zipBuffer.length) {
        eocdOffset = pos;
        break;
      }
    }
  }
  assert.notEqual(eocdOffset, -1, "ZIP EOCD header not found");

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
  const extractedNames = [];

  let cursor = centralDirOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    assert.equal(zipBuffer.readUInt32LE(cursor), CENTRAL_SIG);
    const method = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const nameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const localOffset = zipBuffer.readUInt32LE(cursor + 42);

    const name = zipBuffer
      .subarray(cursor + 46, cursor + 46 + nameLen)
      .toString("utf8");
    extractedNames.push(name);

    assert.equal(zipBuffer.readUInt32LE(localOffset), LOCAL_SIG);
    const localNameLen = zipBuffer.readUInt16LE(localOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const payload = zipBuffer.subarray(dataStart, dataStart + compressedSize);

    const outPath = path.resolve(destDir, name);
    assert.ok(
      outPath === path.resolve(destDir) ||
        outPath.startsWith(`${path.resolve(destDir)}${path.sep}`),
      `Unsafe ZIP extraction path: ${name}`
    );

    if (name.endsWith("/")) {
      fs.mkdirSync(outPath, { recursive: true });
    } else {
      const data =
        method === 0 ? Buffer.from(payload) : zlib.inflateRawSync(payload);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, data);
    }

    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return extractedNames;
}

describe("self-contained release ZIP resource resolution and isolated execution", () => {
  it("prefers sibling ./pifont-map.json and ./astrapage-enhance.js over ../enhance/ fallback", () => {
    assert.equal(DEFAULT_PIFONT_MAP_PATH, REPO_PIFONT_MAP_PATH);
    assert.equal(DEFAULT_ENHANCE_SCRIPT_PATH, REPO_ENHANCE_PATH);

    const siblingBase = "/isolated-themes/astrapage";
    const bothExist = p =>
      p === path.join(siblingBase, "pifont-map.json") ||
      p === path.join(siblingBase, "astrapage-enhance.js") ||
      p === path.resolve(siblingBase, "..", "enhance", "pifont-map.json") ||
      p === path.resolve(siblingBase, "..", "enhance", "astrapage-enhance.js");

    assert.equal(
      resolveDefaultPifontMapPath({
        baseDir: siblingBase,
        existsSync: bothExist,
      }),
      path.join(siblingBase, "pifont-map.json")
    );
    assert.equal(
      resolveDefaultEnhanceScriptPath({
        baseDir: siblingBase,
        existsSync: bothExist,
      }),
      path.join(siblingBase, "astrapage-enhance.js")
    );

    const repoOnlyBase = "/checkout/typora-astrapage/scripts";
    const repoOnlyExist = p =>
      p === path.resolve(repoOnlyBase, "..", "enhance", "pifont-map.json") ||
      p === path.resolve(repoOnlyBase, "..", "enhance", "astrapage-enhance.js");

    assert.equal(
      resolveDefaultPifontMapPath({
        baseDir: repoOnlyBase,
        existsSync: repoOnlyExist,
      }),
      path.resolve(repoOnlyBase, "..", "enhance", "pifont-map.json")
    );
    assert.equal(
      resolveDefaultEnhanceScriptPath({
        baseDir: repoOnlyBase,
        existsSync: repoOnlyExist,
      }),
      path.resolve(repoOnlyBase, "..", "enhance", "astrapage-enhance.js")
    );

    // When neither exists, resolves to sibling path so error points next to script
    assert.equal(
      resolveBundledAssetPath("pifont-map.json", {
        baseDir: "/missing-dir",
        existsSync: () => false,
      }),
      path.join("/missing-dir", "pifont-map.json")
    );
  });

  it("extracts astrapage-typora-theme.zip to an isolated temp dir outside the repo and runs status, apply --all, and restore --all with zero repo dependency", () => {
    const tmp = createTempDir("astrapage-zip-standalone-");
    try {
      assert.equal(
        path.resolve(tmp).startsWith(`${REPO_ROOT}${path.sep}`),
        false,
        "Temp extraction directory must be outside the git repository"
      );

      const extractedDir = path.join(tmp, "themes");
      fs.mkdirSync(extractedDir, { recursive: true });
      const entries = extractZipToDir(
        fs.readFileSync(RELEASE_ZIP_PATH),
        extractedDir
      );

      assert.deepEqual(entries, [
        "astrapage.css",
        "astrapage-dark.css",
        "astrapage/",
        "astrapage/astrapage-enhance.js",
        "astrapage/pifont-map.json",
        "astrapage/patch-typora.mjs",
        "astrapage/typora-plugin-adapter.js",
        "astrapage/export-append-body.html",
        "astrapage/demo.md",
        "astrapage/README.md",
      ]);

      const extractedPatcher = path.join(
        extractedDir,
        "astrapage",
        "patch-typora.mjs"
      );
      const extractedEnhance = path.join(
        extractedDir,
        "astrapage",
        "astrapage-enhance.js"
      );
      const extractedPifontMap = path.join(
        extractedDir,
        "astrapage",
        "pifont-map.json"
      );

      assert.equal(
        fs.existsSync(path.join(extractedDir, "enhance")),
        false,
        "Isolated temp dir must not have a repo ../enhance directory"
      );
      assert.equal(
        fs
          .readFileSync(extractedPatcher)
          .equals(fs.readFileSync(PATCH_CLI_PATH)),
        true
      );
      assert.equal(
        fs
          .readFileSync(extractedPifontMap)
          .equals(fs.readFileSync(REPO_PIFONT_MAP_PATH)),
        true
      );
      assert.equal(
        fs
          .readFileSync(extractedEnhance)
          .equals(fs.readFileSync(REPO_ENHANCE_PATH)),
        true
      );

      const mockBase = path.join(tmp, "mock-env");
      const { appDir, typeMarkDir, indexPath, originalContent } =
        createMockMacApp(mockBase);
      const originalBuf = Buffer.from(originalContent, "utf8");
      const backupDir = path.join(mockBase, "backups");
      const sidecarPath = path.join(typeMarkDir, SIDECAR_FILENAME);
      const filesBefore = listFilesRecursive(appDir);

      // 1. status from isolated cwd outside repo
      const statusBefore = execFileSync(
        process.execPath,
        [
          extractedPatcher,
          "status",
          "--app",
          appDir,
          "--backup-dir",
          backupDir,
        ],
        { cwd: extractedDir, encoding: "utf8" }
      );
      assert.match(statusBefore, /pifont\s*:\s*not-installed/);
      assert.match(statusBefore, /enhance\s*:\s*not-installed/);

      // 2. apply --all --dry-run makes zero disk mutations
      const dryOut = execFileSync(
        process.execPath,
        [
          extractedPatcher,
          "apply",
          "--all",
          "--dry-run",
          "--app",
          appDir,
          "--backup-dir",
          backupDir,
        ],
        { cwd: extractedDir, encoding: "utf8" }
      );
      assert.match(dryOut, /\[DRY-RUN\]/);
      assert.equal(fs.readFileSync(indexPath).equals(originalBuf), true);
      assert.equal(fs.existsSync(sidecarPath), false);

      // 3. apply --all uses sibling pifont-map.json and astrapage-enhance.js
      const applyOut = execFileSync(
        process.execPath,
        [
          extractedPatcher,
          "apply",
          "--all",
          "--app",
          appDir,
          "--backup-dir",
          backupDir,
        ],
        { cwd: extractedDir, encoding: "utf8" }
      );
      assert.match(applyOut, /Applied AstraPage Typora patches successfully/);

      const patchedHtml = fs.readFileSync(indexPath, "utf8");
      assert.ok(patchedHtml.includes(PIFONT_START_MARKER));
      assert.ok(patchedHtml.includes(ENHANCE_START_MARKER));
      assert.equal(fs.existsSync(sidecarPath), true);
      assert.equal(
        fs.readFileSync(sidecarPath).equals(fs.readFileSync(extractedEnhance)),
        true
      );

      // 4. status reports both installed and fresh
      const statusAfter = execFileSync(
        process.execPath,
        [
          extractedPatcher,
          "status",
          "--app",
          appDir,
          "--backup-dir",
          backupDir,
        ],
        { cwd: extractedDir, encoding: "utf8" }
      );
      assert.match(statusAfter, /pifont\s*:\s*installed.*46 glyphs/);
      assert.match(statusAfter, /enhance\s*:\s*installed.*sidecar fresh/);

      // 5. restore --all restores byte-exact original HTML and removes sidecar
      const restoreOut = execFileSync(
        process.execPath,
        [
          extractedPatcher,
          "restore",
          "--all",
          "--app",
          appDir,
          "--backup-dir",
          backupDir,
        ],
        { cwd: extractedDir, encoding: "utf8" }
      );
      assert.match(restoreOut, /Restored byte-exact original/);
      assert.equal(fs.readFileSync(indexPath).equals(originalBuf), true);
      assert.equal(fs.existsSync(sidecarPath), false);
      assert.deepEqual(listFilesRecursive(appDir), filesBefore);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("live Typora #write zero-text-node & external image zoom overlay invariants", () => {
  it("never injects .ap-image-zoom-btn into .md-image and renders all [data-ap-ui] labels via [data-ap-label]::after without DOM Text nodes", () => {
    const enhanceSrc = fs.readFileSync(REPO_ENHANCE_PATH, "utf8");
    const widgetsCss = fs.readFileSync(
      path.resolve(__dirname, "..", "astrapage", "widgets.css"),
      "utf8"
    );

    // 1. Live image zoom button is mounted as a body-level overlay outside #write, never appended to mdImage
    assert.equal(
      /mdImage\.appendChild\(/.test(enhanceSrc),
      false,
      "enhance script must never append child elements inside Typora .md-image spans"
    );
    assert.match(
      enhanceSrc,
      /ap-image-zoom-live-overlay/,
      "enhance script must create body-mounted .ap-image-zoom-live-overlay for live mode"
    );

    // 2. CSS pseudo-element rule renders [data-ap-label] so zero Text nodes enter #write
    assert.match(
      widgetsCss,
      /\[data-ap-label\]::after\s*\{\s*content:\s*attr\(data-ap-label\);/,
      "widgets.css must render [data-ap-label] via ::after content: attr(data-ap-label)"
    );
    assert.match(
      widgetsCss,
      /\.ap-image-zoom-btn\.ap-image-zoom-live-overlay\s*\{/,
      "widgets.css must define fixed overlay positioning for .ap-image-zoom-live-overlay"
    );

    // 3. Execute enhance script in a minimal live-Typora VM DOM and verify zero text leaks into #write paragraphs
    class MockNode {
      constructor(nodeType) {
        this.nodeType = nodeType;
        this.parentNode = null;
        this.childNodes = [];
      }
      get parentElement() {
        return this.parentNode && this.parentNode.nodeType === 1
          ? this.parentNode
          : null;
      }
      get firstChild() {
        return this.childNodes[0] || null;
      }
      appendChild(child) {
        if (child.parentNode) {
          const idx = child.parentNode.childNodes.indexOf(child);
          if (idx !== -1) child.parentNode.childNodes.splice(idx, 1);
        }
        child.parentNode = this;
        this.childNodes.push(child);
        return child;
      }
      insertBefore(child, ref) {
        if (!ref) return this.appendChild(child);
        if (child.parentNode) {
          const idx = child.parentNode.childNodes.indexOf(child);
          if (idx !== -1) child.parentNode.childNodes.splice(idx, 1);
        }
        const refIdx = this.childNodes.indexOf(ref);
        child.parentNode = this;
        if (refIdx === -1) {
          this.childNodes.push(child);
        } else {
          this.childNodes.splice(refIdx, 0, child);
        }
        return child;
      }
      remove() {
        if (!this.parentNode) return;
        const idx = this.parentNode.childNodes.indexOf(this);
        if (idx !== -1) this.parentNode.childNodes.splice(idx, 1);
        this.parentNode = null;
      }
      contains(other) {
        let cur = other;
        while (cur) {
          if (cur === this) return true;
          cur = cur.parentNode;
        }
        return false;
      }
    }

    class MockText extends MockNode {
      constructor(text) {
        super(3);
        this.nodeValue = String(text);
      }
      get textContent() {
        return this.nodeValue;
      }
      set textContent(v) {
        this.nodeValue = String(v);
      }
    }

    class MockElement extends MockNode {
      constructor(tagName) {
        super(1);
        this.tagName = String(tagName).toUpperCase();
        this.attributes = new Map();
        this.dataset = {};
        this.style = {
          props: new Map(),
          setProperty(k, v) {
            this.props.set(k, String(v));
          },
          getPropertyValue(k) {
            return this.props.get(k) || "";
          },
          removeProperty(k) {
            this.props.delete(k);
          },
          overflow: "",
        };
        this.hidden = false;
        this.disabled = false;
        this.isConnected = true;
        const classSet = new Set();
        this.classSet = classSet;
        this.classList = {
          add(...tokens) {
            tokens.forEach(t => classSet.add(t));
          },
          remove(...tokens) {
            tokens.forEach(t => classSet.delete(t));
          },
          contains(t) {
            return classSet.has(t);
          },
          toggle(t, force) {
            const next =
              force === undefined ? !classSet.has(t) : Boolean(force);
            if (next) classSet.add(t);
            else classSet.delete(t);
            return next;
          },
          get length() {
            return classSet.size;
          },
          [Symbol.iterator]() {
            return classSet[Symbol.iterator]();
          },
        };
      }
      get className() {
        return Array.from(this.classSet).join(" ");
      }
      set className(v) {
        this.classSet = new Set(String(v).split(/\s+/).filter(Boolean));
      }
      get id() {
        return this.attributes.get("id") || "";
      }
      set id(v) {
        if (v) this.attributes.set("id", String(v));
        else this.attributes.delete("id");
      }
      setAttribute(name, val) {
        this.attributes.set(name, String(val));
      }
      getAttribute(name) {
        return this.attributes.has(name) ? this.attributes.get(name) : null;
      }
      hasAttribute(name) {
        return this.attributes.has(name);
      }
      removeAttribute(name) {
        this.attributes.delete(name);
      }
      get children() {
        return this.childNodes.filter(n => n.nodeType === 1);
      }
      get textContent() {
        return this.childNodes.map(c => c.textContent).join("");
      }
      set textContent(v) {
        this.childNodes = [];
        if (v) this.appendChild(new MockText(v));
      }
      addEventListener() {}
      removeEventListener() {}
      focus() {}
      blur() {}
      getBoundingClientRect() {
        return { top: 40, left: 40, right: 540, bottom: 280, width: 500, height: 240 };
      }
      matches(sel) {
        return sel
          .split(",")
          .map(s => s.trim())
          .filter(Boolean)
          .some(part => {
            if (part === "*") return true;
            if (part.startsWith("#")) return this.id === part.slice(1);
            if (part.startsWith(".")) {
              return part
                .slice(1)
                .split(".")
                .every(c => this.classSet.has(c));
            }
            if (part.startsWith("[") && part.endsWith("]")) {
              const inner = part.slice(1, -1);
              const eq = inner.indexOf("=");
              if (eq === -1) return this.hasAttribute(inner);
              const k = inner.slice(0, eq);
              const v = inner.slice(eq + 1).replace(/^["']|["']$/g, "");
              return this.getAttribute(k) === v;
            }
            return this.tagName.toLowerCase() === part.toLowerCase();
          });
      }
      closest(sel) {
        if (this.matches(sel)) return this;
        let cur = this.parentElement;
        while (cur && cur.nodeType === 1) {
          if (cur.matches(sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      }
      querySelectorAll(sel) {
        const cleanSel = sel.replace(/^:scope\s*>\s*/, "");
        const directOnly = /^:scope\s*>/.test(sel);
        const results = [];
        const visit = node => {
          for (const child of node.children) {
            if (child.matches(cleanSel)) results.push(child);
            if (!directOnly) visit(child);
          }
        };
        visit(this);
        return results;
      }
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      }
    }

    class MockHTMLImageElement extends MockElement {
      constructor() {
        super("img");
        this.complete = true;
        this.naturalWidth = 800;
      }
      get src() {
        return this.getAttribute("src") || "";
      }
      set src(v) {
        this.setAttribute("src", v);
      }
    }

    class MockHTMLButtonElement extends MockElement {
      constructor() {
        super("button");
      }
    }

    const htmlEl = new MockElement("html");
    htmlEl.setAttribute("lang", "zh-CN");
    const headEl = new MockElement("head");
    const bodyEl = new MockElement("body");
    htmlEl.appendChild(headEl);
    htmlEl.appendChild(bodyEl);

    const sidebar = new MockElement("div");
    sidebar.id = "typora-sidebar";
    bodyEl.appendChild(sidebar);

    const writeEl = new MockElement("div");
    writeEl.id = "write";
    writeEl.setAttribute("contenteditable", "true");
    bodyEl.appendChild(writeEl);

    function buildImageParagraph(alt, src) {
      const p = new MockElement("p");
      const mdImg = new MockElement("span");
      mdImg.className = "md-image";
      const meta = new MockElement("span");
      meta.className = "md-meta";
      meta.textContent = `![${alt}](${src})`;
      const img = new MockHTMLImageElement();
      img.setAttribute("src", src);
      img.setAttribute("alt", alt);
      mdImg.appendChild(meta);
      mdImg.appendChild(img);
      p.appendChild(mdImg);
      return p;
    }

    const pIntro = new MockElement("p");
    pIntro.textContent = "故障信息中台架构设计中文验证段落内容说明测试文本";
    const pImg1 = buildImageParagraph("图一", "fig1.png");
    const pImg2 = buildImageParagraph("图二", "fig2.png");
    writeEl.appendChild(pIntro);
    writeEl.appendChild(pImg1);
    writeEl.appendChild(pImg2);

    const doc = {
      readyState: "complete",
      documentElement: htmlEl,
      head: headEl,
      body: bodyEl,
      activeElement: null,
      createElement(tag) {
        if (tag.toLowerCase() === "img") return new MockHTMLImageElement();
        if (tag.toLowerCase() === "button") return new MockHTMLButtonElement();
        return new MockElement(tag);
      },
      createElementNS(_ns, tag) {
        return new MockElement(tag);
      },
      createTextNode(t) {
        return new MockText(t);
      },
      createTreeWalker(root) {
        const texts = [];
        const walk = n => {
          for (const c of n.childNodes) {
            if (c.nodeType === 3) texts.push(c);
            else if (c.nodeType === 1) walk(c);
          }
        };
        walk(root);
        let idx = -1;
        return {
          nextNode() {
            idx += 1;
            return texts[idx] || null;
          },
        };
      },
      getElementById(id) {
        if (htmlEl.id === id) return htmlEl;
        return htmlEl.querySelector(`#${id}`);
      },
      querySelector(sel) {
        return htmlEl.querySelector(sel);
      },
      querySelectorAll(sel) {
        return htmlEl.querySelectorAll(sel);
      },
      addEventListener() {},
      removeEventListener() {},
    };

    const win = {
      document: doc,
      Element: MockElement,
      HTMLElement: MockElement,
      HTMLImageElement: MockHTMLImageElement,
      HTMLButtonElement: MockHTMLButtonElement,
      HTMLAnchorElement: MockElement,
      Node: Object.assign(MockNode, {
        ELEMENT_NODE: 1,
        TEXT_NODE: 3,
      }),
      NodeFilter: { SHOW_TEXT: 4 },
      AbortController,
      MutationObserver: class {
        observe() {}
        disconnect() {}
      },
      getComputedStyle() {
        return {
          getPropertyValue(prop) {
            if (prop === "--ap-theme-active") return "1";
            if (prop === "--ap-theme-mode") return "light";
            return "";
          },
          overflow: "visible",
          overflowX: "visible",
          overflowY: "visible",
          lineHeight: "26px",
          fontSize: "16px",
        };
      },
      matchMedia() {
        return { matches: false, addEventListener() {}, removeEventListener() {} };
      },
      requestAnimationFrame(cb) {
        cb();
        return 1;
      },
      cancelAnimationFrame() {},
      setTimeout,
      clearTimeout,
      performance: { now: () => 1000 },
      location: { hash: "" },
      innerWidth: 1280,
      innerHeight: 900,
      addEventListener() {},
      removeEventListener() {},
    };
    win.window = win;

    vm.runInNewContext(enhanceSrc, win, { filename: "astrapage-enhance.js" });

    // Paragraphs containing images must preserve exact Markdown source text without "放大"
    assert.equal(pImg1.textContent, "![图一](fig1.png)");
    assert.equal(pImg2.textContent, "![图二](fig2.png)");
    assert.equal(writeEl.querySelectorAll(".ap-image-zoom-btn").length, 0);

    // Body-level live overlay button exists outside #write with data-ap-label="放大" and zero textContent
    const overlayBtn = bodyEl.querySelector(".ap-image-zoom-live-overlay");
    assert.ok(overlayBtn, "live image zoom overlay button mounted on body");
    assert.equal(writeEl.contains(overlayBtn), false);
    assert.equal(overlayBtn.textContent, "");
    const overlayLabelSpan = overlayBtn.querySelector("span");
    assert.equal(overlayLabelSpan.getAttribute("data-ap-label"), "放大");

    win.__astraPageEnhance.destroy({ permanent: true });
    assert.equal(bodyEl.querySelector(".ap-image-zoom-live-overlay"), null);
  });
});
