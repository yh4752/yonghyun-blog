import { visit } from "unist-util-visit";
import { localPath } from "../data/locales.mjs";

export default function localizedMarkdown() {
  return (tree, file) => {
    const { translationLocale, translationAnchors, project, permalinkProject } = file.data.astro?.frontmatter ?? {};
    const locale = translationLocale === "en" || translationLocale === "ja" ? translationLocale : "ko";
    let index = 0;
    visit(tree, "element", (node) => {
      if (locale !== "ko" && /^h[1-6]$/.test(node.tagName)) {
        const anchor = translationAnchors?.[index++];
        if (anchor) node.properties.id = anchor;
      }
      if (node.tagName !== "a" || typeof node.properties.href !== "string") return;
      const path = node.properties.href.replace(/^https:\/\/yonghyun-blog\.vercel\.app(?=\/)/, "");
      // Project notes can link to a sibling Markdown file in the source repository.
      const sibling = path.match(/^(?:\.\/)?([\p{L}\p{N}_-]+)\.mdx?([?#].*)?$/u);
      if (sibling && project) {
        node.properties.href = localPath(`/blog/${permalinkProject ?? project}/${sibling[1]}${sibling[2] ?? ""}`, locale);
      } else if (/^\/(?:blog|projects|about)(?:[/?#]|$)/.test(path)) {
        node.properties.href = localPath(path, locale);
      }
    });
  };
}
