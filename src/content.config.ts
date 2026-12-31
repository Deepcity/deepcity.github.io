import { defineCollection, z, type SchemaContext } from "astro:content";
import { glob } from "astro/loaders";
import { SITE } from "@/config";
import { SUPPORTED_LOCALES } from "@/i18n/config";

export const BLOG_PATH = "src/data/blog";
export const BLOG_EN_PATH = "src/data/blog-en";
export const BLOG_JA_PATH = "src/data/blog-ja";
export const BLOG_KO_PATH = "src/data/blog-ko";
export const ABOUT_PATH = "src/data/about";

const blogSchema = ({ image }: SchemaContext) =>
  z.object({
    author: z.string().default(SITE.author),
    pubDatetime: z.date(),
    modDatetime: z.date().optional().nullable(),
    title: z.string(),
    featured: z.boolean().optional(),
    draft: z.boolean().optional(),
    localOnly: z.boolean().optional(),
    lang: z.enum(SUPPORTED_LOCALES).optional(),
    agentExperiment: z.boolean().optional(),
    agentExperimentNote: z.string().optional(),
    tags: z.array(z.string()).default(["others"]),
    ogImage: image().or(z.string()).optional(),
    description: z.string(),
    canonicalURL: z.string().optional(),
    hideEditPost: z.boolean().optional(),
    timezone: z.string().optional(),
  });

const blog = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: `./${BLOG_PATH}` }),
  schema: blogSchema,
});

const blogEn = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: `./${BLOG_EN_PATH}` }),
  schema: blogSchema,
});

const blogJa = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: `./${BLOG_JA_PATH}` }),
  schema: blogSchema,
});

const blogKo = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: `./${BLOG_KO_PATH}` }),
  schema: blogSchema,
});

const about = defineCollection({
  loader: glob({ pattern: "**/[^_]*.md", base: `./${ABOUT_PATH}` }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
  }),
});

export const collections = { blog, blogEn, blogJa, blogKo, about };
