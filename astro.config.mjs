// @ts-check
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import vercel from '@astrojs/vercel';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import localizedMarkdown from './src/lib/localized-markdown.mjs';

const siteUrl = process.env.PUBLIC_SITE_URL ?? 'https://yonghyun-blog.vercel.app';

// https://astro.build/config
export default defineConfig({
  site: siteUrl,
  adapter: vercel({ maxDuration: 60 }),
  integrations: [mdx(), sitemap({
    filter: (url) => !/^\/(?:admin|(?:(?:en|ja)\/)?404)(?:\/|$)/.test(new URL(url).pathname),
  })],
  markdown: {
    processor: unified({ rehypePlugins: [localizedMarkdown] }),
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
    },
  },
});
