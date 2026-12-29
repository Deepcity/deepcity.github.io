/**
 * AstraPage Interactive Enhancer — obgnail/typora_plugin Custom Plugin Adapter
 *
 * Loads `astrapage-enhance.js` inside Live Typora without modifying `window.html`,
 * keeping your setup update-safe across Typora upgrades.
 *
 * Installation:
 * 1. Copy BOTH `typora-plugin-adapter.js` (renamed to `astrapageEnhance.js`)
 *    and `astrapage-enhance.js` into:
 *      `<typora_plugin_root>/plugin/custom/plugins/`
 * 2. Append the following snippet to:
 *      `<typora_plugin_root>/plugin/global/settings/custom_plugin.user.toml`
 *
 * ```toml
 * [astrapageEnhance]
 * name = "AstraPage 交互增强"
 * enable = true
 * hide = false
 * order = 1
 * script_path = "" # 可留空自动查找同目录或主题目录中的 astrapage-enhance.js
 * ```
 */

const BasePlugin =
  typeof globalThis.BaseCustomPlugin === "function"
    ? globalThis.BaseCustomPlugin
    : class {};

class AstraPageEnhancePlugin extends BasePlugin {
  init() {
    this.scriptElementId = "ap-enhance-runtime";
    this.loaded = false;
  }

  resolveCandidatePaths() {
    const utils = this.utils;
    const pkg = utils && utils.Package ? utils.Package : null;
    const Path = pkg && pkg.Path ? pkg.Path : null;
    const Os = pkg && pkg.Os ? pkg.Os : null;
    const candidates = [];

    const configured =
      this.config && typeof this.config.script_path === "string"
        ? this.config.script_path.trim()
        : "";
    if (configured) {
      if (configured.startsWith("~") && Os && typeof Os.homedir === "function") {
        const home = Os.homedir();
        candidates.push(
          Path
            ? Path.join(home, configured.slice(1))
            : `${home}${configured.slice(1)}`
        );
      } else {
        candidates.push(configured);
      }
    }

    if (utils && typeof utils.joinPath === "function") {
      candidates.push(
        utils.joinPath("./plugin/custom/plugins/astrapage-enhance.js")
      );
      candidates.push(
        utils.joinPath(
          "./plugin/custom/plugins/astrapage/astrapage-enhance.js"
        )
      );
    }

    const themeFolder =
      typeof window !== "undefined" &&
      window.File &&
      window.File.option &&
      typeof window.File.option.themeFolder === "string"
        ? window.File.option.themeFolder
        : "";
    if (themeFolder && Path) {
      candidates.push(Path.join(themeFolder, "enhance", "astrapage-enhance.js"));
      candidates.push(
        Path.join(themeFolder, "astrapage", "astrapage-enhance.js")
      );
      candidates.push(Path.join(themeFolder, "astrapage-enhance.js"));
    }

    return candidates;
  }

  loadEnhancerScript() {
    if (
      typeof window !== "undefined" &&
      window.__astraPageEnhance &&
      typeof window.__astraPageEnhance.init === "function"
    ) {
      this.loaded = true;
      return true;
    }

    const pkg = this.utils && this.utils.Package ? this.utils.Package : null;
    const Fs = pkg && pkg.Fs ? pkg.Fs : null;
    if (!Fs || typeof Fs.existsSync !== "function") {
      return false;
    }

    const candidates = this.resolveCandidatePaths();
    let scriptPath = "";
    for (const candidate of candidates) {
      if (candidate && Fs.existsSync(candidate)) {
        scriptPath = candidate;
        break;
      }
    }

    if (!scriptPath) {
      return false;
    }

    const existing = document.getElementById(this.scriptElementId);
    if (existing) {
      existing.remove();
    }

    const source = Fs.readFileSync(scriptPath, "utf8");
    const scriptEl = document.createElement("script");
    scriptEl.id = this.scriptElementId;
    scriptEl.textContent = source;
    (document.body || document.documentElement).appendChild(scriptEl);
    this.loaded = Boolean(
      window.__astraPageEnhance &&
        typeof window.__astraPageEnhance.init === "function"
    );
    return this.loaded;
  }

  refreshEnhancer() {
    if (!this.loaded && !this.loadEnhancerScript()) {
      return;
    }
    const api = window.__astraPageEnhance;
    if (api && typeof api.refresh === "function") {
      api.refresh();
    }
  }

  process() {
    if (this.loadEnhancerScript()) {
      const api = window.__astraPageEnhance;
      if (api && typeof api.init === "function") {
        api.init();
      }
    }

    const eventHub = this.utils && this.utils.eventHub;
    if (eventHub && typeof eventHub.addEventListener === "function") {
      const types = eventHub.eventType || {};
      const hooks = [
        types.fileOpened,
        types.fileEdited,
        types.afterSetStylesheet,
      ].filter(Boolean);

      for (const hook of hooks) {
        eventHub.addEventListener(hook, () => {
          this.refreshEnhancer();
        });
      }
    }
  }

  callback() {
    this.refreshEnhancer();
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = AstraPageEnhancePlugin;
}
