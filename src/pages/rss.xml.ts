import rss from "@astrojs/rss";
import { site } from "../data/site";
import { getLocale } from "../data/locales.mjs";
import { messages } from "../data/i18n";
import { getPublishedPosts } from "../utils/posts";

export async function GET(context: { site?: URL; url: URL }) {
  const locale = getLocale(context.url.pathname);
  const posts = await getPublishedPosts(locale);

  return rss({
    title: site.siteName,
    description: messages(context.url.pathname).siteDescription,
    site: context.site ?? new URL(site.siteUrl),
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.summary,
      pubDate: post.data.date,
      link: post.href,
      categories: post.data.tags,
    })),
    customData: `<language>${locale}</language>`,
  });
}
