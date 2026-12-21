import { visit } from "unist-util-visit";
import { localPath } from "../data/locales.mjs";

export default function localizedMarkdown() {
  return (tree, file) => {
    const { translationLocale, translationAnchors } = file.data.astro?.frontmatter ?? {};
    if (translationLocale !== "en" && translationLocale !== "ja") return;
    let index = 0;
    visit(tree, "element", (node) => {
      if (/^h[1-6]$/.test(node.tagName)) {
        const anchor = translationAnchors?.[index++];
        if (anchor) node.properties.id = anchor;
      }
      if (node.tagName === "a" && /^\/(?:blog|projects|about)(?:[/?#]|$)/.test(node.properties.href ?? "")) {
        node.properties.href = localPath(node.properties.href, translationLocale);
      }
    });
  };
}
