import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { postTypes } from "./data/postTypes";
import { allowedTags } from "./data/tags";

const postTypeSchema = z.enum(postTypes);
const tagSchema = z.enum(allowedTags);

const schema = z.object({
  title: z.string().min(1),
  date: z.coerce.date(),
  updated: z.coerce.date().optional(),
  type: postTypeSchema,
  project: z.string().min(1),
  tags: z.array(tagSchema).min(1),
  summary: z.string().min(1),
  draft: z.boolean().default(true),
  slug: z.string().optional(),
  // Keep the original URL and pathname-based comments when a series moves.
  permalinkProject: z.string().regex(/^[a-z0-9-]+$/).optional(),
  seriesOrder: z.number().int().positive().optional(),
  featured: z.boolean().default(false),
  canonicalProjectPath: z.string().optional(),
  sourceRepository: z.url().optional(),
  relatedPosts: z.array(z.string()).default([]),
});

const blog = defineCollection({
  loader: glob({
    base: "./src/content/blog",
    pattern: "**/*.{md,mdx}",
  }),
  schema,
});

function translatedCollection(locale: "en" | "ja") {
  return defineCollection({
    loader: glob({ base: `./src/content/blog-translations/${locale}`, pattern: "**/*.{md,mdx}" }),
    schema: schema.extend({
      translationLocale: z.literal(locale),
      translationSource: z.string().regex(/^[a-f0-9]{64}$/),
      translationAnchors: z.array(z.string()),
    }),
  });
}

export const collections = { blog, blogEn: translatedCollection("en"), blogJa: translatedCollection("ja") };
