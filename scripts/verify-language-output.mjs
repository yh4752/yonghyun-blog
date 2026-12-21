import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";
import { getLocale, locales, localPath } from "../src/data/locales.mjs";

const root = process.argv[2] ?? ".vercel/output/static";
const routes = new Map();
const normalize = (path) => decodeURI(path).normalize("NFC").replace(/\/$/, "") || "/";

for (const file of readdirSync(root, { recursive: true })) {
  if (!/(^|\/)index\.html$/.test(file) || /^(?:(?:en|ja)\/)?(?:404|admin)\//.test(file)) continue;
  const path = normalize("/" + file.slice(0, -"index.html".length));
  const locale = getLocale(path);
  const page = parse(readFileSync(join(root, file), "utf8"));
  const options = new Set();
  const headings = [];

  function visit(node, inMenu = false, inProse = false, inLabel = false) {
    if (["script", "style", "pre", "code"].includes(node.tagName)) return;
    const attrs = Object.fromEntries((node.attrs ?? []).map(({ name, value }) => [name, value]));
    const classes = (attrs.class ?? "").split(/\s+/);
    if (node.tagName === "html") assert.equal(attrs.lang, locale, path);
    inMenu ||= "data-language-menu" in attrs;
    inProse ||= classes.includes("prose");
    inLabel ||= classes.some(name => ["date-column", "project", "post-meta"].includes(name))
      || "data-archive-filters" in attrs;
    if (node.tagName === "a" && inMenu) {
      const lang = attrs.hreflang;
      assert.ok(locales.includes(lang) && !options.has(lang), path + " language options");
      assert.equal(attrs.lang, lang, path);
      assert.equal(attrs["aria-current"], lang === locale ? "page" : undefined, path);
      assert.equal(normalize(attrs.href), normalize(localPath(path, lang)), path);
      options.add(lang);
    }
    if (inProse && /^h[1-6]$/.test(node.tagName)) headings.push(attrs.id);
    if (node.nodeName === "#text" && !inMenu && locale !== "ko") {
      assert.doesNotMatch(node.value, /[⁇�]/, path + " damaged translation");
      // Posts may quote Korean examples. Check the site-owned labels separately.
      if (inLabel || node.parentNode.tagName === "time") {
        assert.doesNotMatch(node.value, /[가-힣]/, path + " untranslated label");
      }
    }
    for (const child of node.childNodes ?? []) visit(child, inMenu, inProse, inLabel);
    if (node.content) visit(node.content, inMenu, inProse, inLabel);
  }
  visit(page);
  assert.equal(options.size, locales.length, path + " incomplete language menu");
  routes.set(path, headings);
}

assert.ok(routes.has("/"), "Missing homepage");
for (const [path, headings] of routes) {
  for (const lang of locales) {
    const target = normalize(localPath(path, lang));
    assert.deepEqual(routes.get(target), headings, path + " missing page or changed section IDs at " + target);
  }
}
console.log(`Verified language menus and section IDs on ${routes.size} pages.`);
