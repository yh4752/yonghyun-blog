import { createHash } from "node:crypto";
import { posix } from "node:path";
import GithubSlugger from "github-slugger";
import { parseFragment } from "parse5";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { parse, stringify } from "yaml";

export const translationLocales = ["en", "ja"];
const markdown = unified().use(remarkParse).use(remarkGfm);
const readable = /\p{L}/u;
const hangul = /\p{Script=Hangul}/u;
const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const htmlEscape = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const markdownEscape = (value) => value.replace(/[\\`*_\[\]<>|~]/g, "\\$&");
const inlineMarkup = new Set(["strong", "emphasis", "delete", "inlineCode", "link", "linkReference"]);

export function sourceDigest(source) {
  return createHash("sha256").update(source.replaceAll("\r\n", "\n")).digest("hex");
}

export function splitPost(source) {
  const header = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!header) throw new Error("Post has no YAML frontmatter.");
  return { fields: parse(header[1]), body: source.slice(header[0].length) };
}

function sourceLanguage(value) {
  if (hangul.test(value)) return "ko";
  if (japanese.test(value)) return "ja";
  return "en";
}

function headingText(node) {
  if (node.type === "text" || node.type === "inlineCode") return node.value;
  return node.children?.map(headingText).join("") ?? "";
}

function translationUnits(body, project) {
  const tree = markdown.parse(body);
  const edits = [];
  const slugger = new GithubSlugger();
  const anchors = [];
  const text = (start, end, value, escape, before = false, after = false) => {
    if (!readable.test(value) || /^(?:https?:\/\/|mailto:|@\w|#[^ ]+$)/i.test(value.trim())) return;
    edits.push({ start, end, value, escape, before, after });
  };
  const asset = (node, raw, start) => {
    if (!node.url?.startsWith("./assets/") && !node.url?.startsWith("assets/")) return;
    const offset = raw.lastIndexOf(node.url);
    if (offset < 0) throw new Error("Could not locate a relative asset in Markdown.");
    const file = posix.join("../../../blog", project, node.url);
    edits.push({ start: start + offset, end: start + offset + node.url.length, replacement: file });
  };
  const translateHtml = (raw, start) => {
    const fragment = parseFragment(raw, { sourceCodeLocationInfo: true });
    const walk = (node) => {
      if (["code", "pre", "script", "style"].includes(node.tagName) || node.attrs?.some(
        (attr) => attr.name === "lang" || (attr.name === "translate" && attr.value === "no"),
      )) return;
      const location = node.sourceCodeLocation;
      if (location && node.nodeName === "#text") {
        text(start + location.startOffset, start + location.endOffset, node.value, htmlEscape);
      }
      for (const attr of node.attrs ?? []) {
        if (!["alt", "aria-label", "title"].includes(attr.name)) continue;
        const range = location?.attrs?.[attr.name];
        if (!range) continue;
        const attribute = raw.slice(range.startOffset, range.endOffset);
        const quoted = attribute.match(/^(?:[^=]+=\s*)(["'])([\s\S]*)\1$/);
        if (quoted) text(start + range.endOffset - quoted[2].length - 1, start + range.endOffset - 1, attr.value, htmlEscape);
      }
      node.childNodes?.forEach(walk);
    };
    walk(fragment);
  };
  visit(tree, (node, index, parent) => {
    if (node.type === "heading") anchors.push(slugger.slug(headingText(node)));
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    const raw = body.slice(start, end);
    if (node.type === "text" && !(parent?.type === "linkReference" && parent.referenceType !== "full")) {
      const adjacentMarkup = (step) => index !== undefined && inlineMarkup.has(parent?.children[index + step]?.type);
      text(start, end, node.value, markdownEscape, adjacentMarkup(-1), adjacentMarkup(1));
    }
    if (node.type === "html") translateHtml(raw, start);
    if (node.type === "image" || (node.type === "imageReference" && node.referenceType === "full")) {
      const alt = raw.match(/^!\[((?:\\.|[^\\\]])*)\]/);
      if (alt) text(start + 2, start + 2 + alt[1].length, node.alt, markdownEscape);
    }
    if (["image", "link", "definition"].includes(node.type)) asset(node, raw, start);
  });
  return { edits, anchors };
}

export function planPostTranslation(source, project, locale) {
  const { fields, body } = splitPost(source);
  const { edits, anchors } = translationUnits(body, project);
  const units = [];
  const add = (value) => {
    const text = value.trim().replace(/\s+/g, " ");
    const from = sourceLanguage(text);
    if (from === locale || !readable.test(text)) return () => null;
    const index = units.push({ text, from }) - 1;
    return (translations) => translations[index];
  };
  const title = add(fields.title);
  const summary = add(fields.summary);
  for (const edit of edits) if (edit.value !== undefined) edit.translate = add(edit.value);
  const sourceSha = sourceDigest(source);

  return {
    units,
    render(translations) {
      if (translations.length !== units.length || translations.some((value) => typeof value !== "string" || !value.trim())) {
        throw new Error("The translation service returned incomplete text.");
      }
      let translated = body;
      for (const edit of edits.sort((a, b) => b.start - a.start)) {
        const value = edit.translate?.(translations)?.trim().replace(/\s+/g, " ");
        if (edit.replacement === undefined && !value) continue;
        const raw = body.slice(edit.start, edit.end);
        const leading = raw.match(/^\s+/)?.[0] ?? (edit.before && /^[\p{L}\p{N}]/u.test(value ?? "") ? " " : "");
        const trailing = raw.match(/\s+$/)?.[0] ?? (edit.after ? " " : "");
        const replacement = edit.replacement ?? (leading + edit.escape(value) + trailing);
        translated = translated.slice(0, edit.start) + replacement + translated.slice(edit.end);
      }
      return "---\n" + stringify({
        ...fields, title: title(translations)?.trim() ?? fields.title,
        summary: summary(translations)?.trim() ?? fields.summary,
        translationLocale: locale, translationSource: sourceSha, translationAnchors: anchors,
      }) + "---\n" + translated;
    },
  };
}

export async function translatePost(source, project, locale, translate) {
  const plan = planPostTranslation(source, project, locale);
  return plan.render(await translate(plan.units, locale));
}

export function cloudTranslator(apiKey) {
  if (!apiKey) throw new Error("BLOG_TRANSLATION_API_KEY is missing.");
  return async (units, target) => {
    const result = Array(units.length);
    const groups = Map.groupBy(units.entries(), ([, unit]) => unit.from);
    const requests = [];
    for (const [source, group] of groups) {
      let batch = [];
      let size = 0;
      for (const entry of group) {
        const length = entry[1].text.length;
        if (batch.length === 100 || (batch.length && size + length > 4500)) {
          requests.push({ source, batch });
          batch = [];
          size = 0;
        }
        batch.push(entry);
        size += length;
      }
      if (batch.length) requests.push({ source, batch });
    }
    for (let start = 0; start < requests.length; start += 4) {
      await Promise.all(requests.slice(start, start + 4).map(async ({ source, batch }) => {
        const response = await fetch("https://translation.googleapis.com/language/translate/v2", {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({ q: batch.map(([, unit]) => unit.text), source, target, format: "text" }),
          signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) throw new Error("Cloud Translation failed with HTTP " + response.status + ".");
        const values = (await response.json()).data?.translations;
        if (values?.length !== batch.length) throw new Error("Cloud Translation returned the wrong number of strings.");
        batch.forEach(([index], i) => { result[index] = values[i].translatedText; });
      }));
    }
    return result;
  };
}
