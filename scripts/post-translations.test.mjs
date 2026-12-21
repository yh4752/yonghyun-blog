import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { localizePost, sourceDigest, splitPost } from "../src/lib/post-translations.mjs";
import localizedMarkdown from "../src/lib/localized-markdown.mjs";
import { getLocale, localPath } from "../src/data/locales.mjs";

test("post translation keeps technical markup, assets and the original anchor IDs", () => {
  const source = `---
title: 검색 기록
summary: 검색 요약
draft: false
project: sigak
---

## 검색 결과

**결과**를 \`search()\`로 확인했다.

![검색 화면](./assets/post/01.png)

[다시 보기](/blog/sigak/post#검색-결과)

| 이름 | 점수 |
| --- | ---: |
| 검색 | 42 |

<div aria-label="실험 결과">검색 기록 <code>search()</code></div>

\`\`\`js
const search = "한국어";
\`\`\`
`;
  const translations = {
    title: "Search notes", summary: "Search summary",
    body: splitPost(source).body.replace("## 검색 결과", "## Search results")
      .replace("**결과**를", "**Result.** using").replace("로 확인했다.", " to verify.")
      .replace("![검색 화면]", "![Search screen]").replace("[다시 보기]", "[See again]")
      .replace("| 검색 |", "| Search |")
      .replace('<div aria-label="실험 결과">검색 기록', '<div aria-label="Experiment results">Search notes'),
  };
  const { body, fields } = splitPost(localizePost(source, "sigak", "en", translations));
  assert.equal(fields.translationSource, sourceDigest(source));
  assert.deepEqual(fields.translationAnchors, ["검색-결과"]);
  assert.equal(fields.title, "Search notes");
  assert.match(body, /\*\*Result\.\*\* using `search\(\)` to verify\./);
  assert.match(body, /!\[Search screen\]\(\.\.\/\.\.\/\.\.\/blog\/sigak\/assets\/post\/01.png\)/);
  assert.match(body, /\[See again\]\(\/blog\/sigak\/post#검색-결과\)/);
  assert.match(body, /\| Search \| 42 \|/);
  assert.match(body, /<div aria-label="Experiment results">Search notes <code>search\(\)<\/code>/);
  assert.match(body, /const search = "한국어";/);
  assert.throws(() => localizePost(source, "sigak", "en", { ...translations, body: translations.body.replace("01.png", "02.png") }), /source linked/);
  assert.throws(() => localizePost(source, "sigak", "en", { ...translations, body: translations.body.replace("한국어", "English") }), /source fencedCode/);
});

test("language paths preserve stable slugs and replace only the language prefix", () => {
  assert.equal(getLocale("/ja/blog/sigak/post"), "ja");
  assert.equal(getLocale("/blog/sigak/post"), "ko");
  assert.equal(localPath("/en/blog/sigak/post#검색", "ja"), "/ja/blog/sigak/post#검색");
  assert.equal(localPath("/ja/", "ko"), "/");
  assert.equal(localPath("/rss.xml", "en"), "/en/rss.xml");
});

test("a removed source no longer leaves a translation referencing its deleted assets", (t) => {
  const root = mkdtempSync(join(tmpdir(), "blog-translations-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "src/content/blog/sigak"), { recursive: true });
  const folder = join(root, "src/content/blog-translations/en/sigak");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "removed.md"), "Old translation");
  const script = resolve("scripts/translate-posts.mjs");

  const check = spawnSync(process.execPath, [script, "--check"], { cwd: root, encoding: "utf8" });
  assert.equal(check.status, 1);
  assert.match(check.stderr, /No published source: .*removed\.md/);
  const sync = spawnSync(process.execPath, [script, "--project", "sigak", "--prune"], { cwd: root, encoding: "utf8" });
  assert.equal(sync.status, 0, sync.stderr);
  assert.equal(existsSync(join(folder, "removed.md")), false);
});

test("article links resolve to the same language, preserving fragments and external destinations", () => {
  for (const locale of ["ko", "en", "ja"]) {
    const hrefs = [
      "2026-05-28-flyway-adoption.md",
      "./article.md#검증",
      "https://yonghyun-blog.vercel.app/blog/sigak/post#검증",
      "/projects/sigak/",
      "https://example.org/blog/post",
      "/news-search/diagram.png",
      "#검증",
    ];
    const tree = { type: "root", children: hrefs.map(href => ({
      type: "element", tagName: "a", properties: { href }, children: [],
    })) };
    const frontmatter = { project: "sigak", translationLocale: locale === "ko" ? undefined : locale };
    localizedMarkdown()(tree, { data: { astro: { frontmatter } } });
    assert.deepEqual(tree.children.map(node => node.properties.href), [
      localPath("/blog/sigak/2026-05-28-flyway-adoption", locale),
      localPath("/blog/sigak/article#검증", locale),
      localPath("/blog/sigak/post#검증", locale),
      localPath("/projects/sigak/", locale),
      ...hrefs.slice(4),
    ]);
  }
});
