// @ts-check
import { defineConfig } from 'astro/config';
import { unified } from '@astrojs/markdown-remark';
import vercel from '@astrojs/vercel';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

const siteUrl = process.env.PUBLIC_SITE_URL ?? 'https://yonghyun-blog.vercel.app';

// https://astro.build/config
export default defineConfig({
  site: siteUrl,
  adapter: vercel({ maxDuration: 60 }),
  integrations: [mdx(), sitemap({
    filter: (url) => !/^\/admin(?:\/|$)/.test(new URL(url).pathname),
  })],
  markdown: {
    processor: unified(),
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
    },
  },
});
