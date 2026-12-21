import { createHash } from "node:crypto";
import { posix } from "node:path";
import GithubSlugger from "github-slugger";
import { parseFragment } from "parse5";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { parse, stringify } from "yaml";

export const translationLocales = /** @type {const} */ (["en", "ja"]);
const markdown = unified().use(remarkParse).use(remarkGfm);

export function sourceDigest(source) {
  return createHash("sha256").update(source.replaceAll("\r\n", "\n")).digest("hex");
}

export function splitPost(source) {
  const header = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!header) throw new Error("Post has no YAML frontmatter.");
  return { fields: parse(header[1]), body: source.slice(header[0].length) };
}

function headingText(node) {
  if (node.type === "text" || node.type === "inlineCode") return node.value;
  return node.children?.map(headingText).join("") ?? "";
}

function htmlStructure(nodes) {
  return nodes.filter((node) => node.nodeName !== "#text").map((node) => [
    node.nodeName,
    (node.attrs ?? []).filter(({ name }) => !["alt", "title", "aria-label"].includes(name))
      .map(({ name, value }) => [name, value]).sort(([a], [b]) => a.localeCompare(b)),
    ["script", "style", "pre", "code"].includes(node.nodeName)
      ? (node.childNodes ?? []).map((child) => child.value)
      : htmlStructure(node.childNodes ?? []),
  ]);
}

function structure(body, project) {
  const headings = [];
  const anchors = [];
  const edits = [];
  const linked = [];
  const inlineCode = [];
  const fencedCode = [];
  const html = [];
  const slugger = new GithubSlugger();
  visit(markdown.parse(body), (node) => {
    if (node.type === "heading") {
      headings.push(node.depth);
      anchors.push(slugger.slug(headingText(node)));
    }
    if (node.type === "code") fencedCode.push([node.lang, node.meta, node.value]);
    if (node.type === "inlineCode") inlineCode.push(node.value);
    if (node.type === "html") html.push(htmlStructure(parseFragment(node.value).childNodes));
    if (!["image", "link", "definition"].includes(node.type)) return;
    linked.push(node.type + ":" + node.url);
    if (!/^(?:\.\/)?assets\//.test(node.url)) return;
    const start = node.position.start.offset;
    const end = node.position.end.offset;
    const raw = body.slice(start, end);
    const destination = raw.lastIndexOf(node.url);
    if (destination < 0) throw new Error("Could not locate a relative asset in Markdown.");
    edits.push({ at: start + destination, url: node.url, path: posix.join("../../../blog", project, node.url) });
  });
  return { headings, anchors, edits, linked: linked.sort(), inlineCode: inlineCode.sort(), fencedCode, html };
}

export function localizePost(source, project, locale, translated) {
  const { fields, body } = splitPost(source);
  const original = structure(body, project);
  const localized = structure(translated.body, project);
  const required = ["headings", "linked", "inlineCode", "fencedCode", "html"];
  for (const name of required) {
    if (JSON.stringify(original[name]) !== JSON.stringify(localized[name])) {
      throw new Error("Preserve the source " + name + " when translating to " + locale + ".");
    }
  }

  let content = translated.body;
  for (const { at, url, path } of localized.edits.sort((a, b) => b.at - a.at)) {
    content = content.slice(0, at) + path + content.slice(at + url.length);
  }
  return "---\n" + stringify({
    ...fields,
    title: translated.title,
    summary: translated.summary,
    translationLocale: locale,
    translationSource: sourceDigest(source),
    translationAnchors: original.anchors,
  }) + "---\n\n" + content.trim() + "\n";
}
