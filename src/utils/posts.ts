import { getCollection, type CollectionEntry } from "astro:content";
import { projectFromId, slugFromId } from "./slugs";
import { localPath } from "../data/locales.mjs";
import type { Locale } from "../data/i18n";

export type BlogPost = CollectionEntry<"blog" | "blogEn" | "blogJa"> & {
  project: string;
  slug: string;
  href: string;
};

export type BlogPostFilters = {
  project?: string;
  type?: BlogPost["data"]["type"];
  tags?: string[];
};

export async function getPublishedPosts(locale: Locale = "ko"): Promise<BlogPost[]> {
  const posts = await getCollection("blog");
  const translations = locale === "ko" ? undefined : new Map(
    (await getCollection(locale === "en" ? "blogEn" : "blogJa")).map((post) => [post.id, post]),
  );
  return posts
    .filter((post) => post.data.draft === false)
    .flatMap((post) => {
      const entry = translations ? translations.get(post.id) : post;
      if (!entry) return [];
      const project = post.data.project || projectFromId(post.id);
      const slug = post.data.slug ?? slugFromId(post.id);
      return [{
        ...entry,
        project,
        slug,
        href: localPath(`/blog/${post.data.permalinkProject ?? project}/${slug}`, locale),
      }];
    })
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime()
      || (a.data.seriesOrder ?? Number.MAX_SAFE_INTEGER) - (b.data.seriesOrder ?? Number.MAX_SAFE_INTEGER));
}

export async function getBlogPostPaths(locale: Locale = "ko") {
  const posts = await getPublishedPosts(locale);
  return posts.map((post, index) => {
    const series = post.data.seriesOrder
      ? posts.filter((item) => item.project === post.project && item.data.seriesOrder)
          .sort((a, b) => a.data.seriesOrder! - b.data.seriesOrder!)
      : undefined;
    const position = series?.indexOf(post) ?? index;
    return {
      params: { project: post.data.permalinkProject ?? post.project, slug: post.slug },
      props: {
        post,
        previous: series ? series[position - 1] : posts[index + 1],
        next: series ? series[position + 1] : posts[index - 1],
        relatedPosts: getRelatedPosts(posts, post),
      },
    };
  });
}

export function filterPosts(posts: BlogPost[], filters: BlogPostFilters): BlogPost[] {
  return posts.filter((post) => {
    if (filters.project && post.project !== filters.project) {
      return false;
    }

    if (filters.type && post.data.type !== filters.type) {
      return false;
    }

    if (filters.tags?.length && !filters.tags.every((tag) => post.data.tags.includes(tag))) {
      return false;
    }

    return true;
  });
}

export function filterPostsByType(posts: BlogPost[], type: BlogPost["data"]["type"]): BlogPost[] {
  return filterPosts(posts, { type });
}

export function filterPostsByProject(posts: BlogPost[], project: string): BlogPost[] {
  return filterPosts(posts, { project });
}

export function getRelatedPosts(posts: BlogPost[], post: BlogPost): BlogPost[] {
  if (post.data.relatedPosts.length === 0) return [];

  const postByReference = new Map(posts.map((candidate) => [`${candidate.project}/${candidate.slug}`, candidate]));
  const seen = new Set<string>();

  return post.data.relatedPosts.flatMap((reference) => {
    const relatedPost = postByReference.get(reference);
    if (!relatedPost || relatedPost.href === post.href || seen.has(reference)) return [];
    seen.add(reference);
    return [relatedPost];
  });
}
