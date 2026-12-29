import { defineConfig, envField } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";
import react from "@astrojs/react";
import remarkToc from "remark-toc";
import remarkCollapse from "remark-collapse";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import rehypeAlerts from "./src/utils/rehype/rehype-alerts.mjs";
import rehypeImageAttributes from "./src/utils/rehype/rehype-image-attributes.mjs";
import rehypeTableWrapper from "./src/utils/rehype/rehype-table-wrapper.mjs";
import { createKatexPifontOptions } from "./src/utils/rehype/katex-pifont.mjs";
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerNotationWordHighlight,
} from "@shikijs/transformers";
import { transformerFileName } from "./src/utils/transformers/fileName";
import { SITE } from "./src/config";

// https://astro.build/config
export default defineConfig({
  site: SITE.website,
  trailingSlash: "always",
  i18n: {
    locales: ["zh", "en"],
    defaultLocale: "zh",
    routing: {
      prefixDefaultLocale: true,
      redirectToDefaultLocale: false,
    },
  },
  integrations: [
    sitemap({
      filter: page => {
        const pathname = new URL(page).pathname;
        const isLocalized =
          pathname === "/zh" ||
          pathname.startsWith("/zh/") ||
          pathname === "/en" ||
          pathname.startsWith("/en/");
        if (!isLocalized) {
          return false;
        }
        if (!SITE.showArchives && /^\/(zh|en)\/archives\/?$/.test(pathname)) {
          return false;
        }
        return true;
      },
    }),
    react(),
  ],
  markdown: {
    remarkPlugins: [
      remarkGfm,
      remarkMath,
      remarkToc,
      [remarkCollapse, { test: "Table of contents" }],
    ],
    rehypePlugins: [
      [rehypeKatex, createKatexPifontOptions()],
      rehypeAlerts,
      rehypeImageAttributes,
      rehypeTableWrapper,
    ],
    shikiConfig: {
      // For more themes, visit https://shiki.style/themes
      themes: { light: "min-light", dark: "night-owl" },
      defaultColor: false,
      wrap: false,
      transformers: [
        transformerFileName({ style: "v2", hideDot: false }),
        transformerNotationHighlight(),
        transformerNotationWordHighlight(),
        transformerNotationDiff({ matchAlgorithm: "v3" }),
      ],
    },
  },
  vite: {
    // eslint-disable-next-line
    // @ts-ignore
    // This will be fixed in Astro 6 with Vite 7 support
    // See: https://github.com/withastro/astro/issues/14030
    plugins: [tailwindcss()],
    optimizeDeps: {
      exclude: ["@resvg/resvg-js"],
    },
  },
  image: {
    responsiveStyles: true,
    layout: "constrained",
  },
  env: {
    schema: {
      PUBLIC_GOOGLE_SITE_VERIFICATION: envField.string({
        access: "public",
        context: "client",
        optional: true,
      }),
      SHOW_LOCAL_POSTS: envField.boolean({
        access: "public",
        context: "server",
        optional: true,
        default: false,
      }),
    },
  },
  experimental: {
    preserveScriptOrder: true,
    // Fonts: Uncomment below to enable Google Fonts (requires network access)
    // fonts: [
    //   {
    //     name: "Google Sans Code",
    //     cssVariable: "--font-google-sans-code",
    //     provider: fontProviders.google(),
    //     fallbacks: ["monospace"],
    //     weights: [300, 400, 500, 600, 700],
    //     styles: ["normal", "italic"],
    //   },
    // ],
  },
});
