import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { AdminError, beginOAuth, takeOAuth } from "../src/lib/blog-admin/auth.ts";
import { attachDraftTranslations, prepareDraftImport, storeDraftImport } from "../src/lib/blog-admin/draft-import.ts";
import { currentTranslations, getDraft, publishableFiles } from "../src/lib/blog-admin/drafts.ts";
import { adminPath } from "../src/lib/blog-admin/locations.ts";

const frontmatter = {
  project: "yonghyun-blog", type: "deep-dive", title: "새 기술 글",
  date: "2026-12-10", summary: "검토할 초안", tags: ["Astro"],
};
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+VnD8AAAAASUVORK5CYII=", "base64");

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), "admin-draft-import-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = path.join(root, "posts");
  await mkdir(folder);
  const file = path.join(folder, "example.md");
  await writeFile(file, "");
  await writeFile(path.join(folder, "flow diagram.png"), png);
  return { root, folder, file, frontmatter };
}

test("import converts inline and reference image paths without rewriting unrelated Markdown", async (t) => {
  const input = await fixture(t);
  const original = [
    "## 확인",
    "",
    '![배포 흐름](<flow diagram.png> "다이어그램")',
    "![배포 순서][flow]",
    "",
    "[flow]: flow%20diagram.png",
    "",
    "\`\`\`md",
    "![코드 예제](./missing.png)",
    "\`\`\`",
    "",
  ].join("\n");
  const first = await prepareDraftImport({ ...input, body: original });
  const second = await prepareDraftImport({ ...input, body: original });
  assert.equal(first.id, second.id);
  assert.equal(first.attachments.length, 1);
  const name = first.attachments[0].name;
  const url = "./assets/" + first.id + "/" + name;
  assert.ok(first.draft.body.includes('![배포 흐름](' + url + ' "다이어그램")'));
  assert.ok(first.draft.body.includes("![배포 순서](" + url + ")"));
  assert.ok(first.draft.body.includes("\`\`\`md\n![코드 예제](./missing.png)\n\`\`\`"));
  assert.deepEqual(publishableFiles({ ...first.draft, id: first.id, revision: "a".repeat(40) }).images, [name]);
});

test("missing and external attachments fail validation before storage", async (t) => {
  const input = await fixture(t);
  const outside = path.join(input.root, "outside.png");
  await writeFile(outside, png);
  await assert.rejects(prepareDraftImport({ ...input, body: "![외부](https://example.org/foo.png)" }), /로컬 상대 경로/);
  await assert.rejects(prepareDraftImport({ ...input, body: "![누락](./missing.png)" }), /찾을 수 없습니다/);
  await assert.rejects(prepareDraftImport({ ...input, body: "![한 단계 위](../outside.png)" }), /범위를 벗어났습니다/);
  assert.equal((await prepareDraftImport({ ...input, body: "![한 단계 위](../outside.png)" }, input.root)).attachments.length, 1);
});

test("an authored draft shares one private asset between three language versions", async (t) => {
  const input = await fixture(t);
  const prepared = await prepareDraftImport({ ...input, body: "## 요약\n\n![배포](flow%20diagram.png)" }, undefined, {
    en: { title: "New post", summary: "Summary", body: "## Overview\n\n![Deployment](flow%20diagram.png)" },
    ja: { title: "新しい記事", summary: "要約", body: "## 概要\n\n![デプロイ](flow%20diagram.png)" },
  });
  assert.equal(prepared.attachments.length, 1);
  const image = "./assets/" + prepared.id + "/" + prepared.attachments[0].name;
  assert.ok(prepared.draft.body.includes(image));
  assert.ok(currentTranslations(prepared.draft).en.body.includes("![Deployment](" + image + ")"));
  assert.ok(currentTranslations(prepared.draft).ja.body.includes("![デプロイ](" + image + ")"));
});

test("attaching translations to an existing draft checks its source and saves against its revision", async () => {
  const id = "2026-12-10-0123456789abcdef";
  const draft = { ...frontmatter, body: "## 요약" };
  const translations = {
    en: { title: "New post", summary: "Summary", body: "## Overview" },
    ja: { title: "新しい記事", summary: "要約", body: "## 概要" },
  };
  let stored = Buffer.from(JSON.stringify(draft));
  const sha = "a".repeat(40);
  const repo = {
    info: async () => ({ private: true }),
    file: async () => ({ sha, bytes: stored }),
    save: async (_path, body, _message, expected) => {
      assert.equal(expected, sha);
      stored = body;
      return sha;
    },
  };
  await assert.rejects(attachDraftTranslations(repo, id, { ...draft, title: "이전 제목" }, translations), /저장된 한국어 초안/);
  assert.deepEqual(await attachDraftTranslations(repo, id, draft, translations), { id, reused: false });
  assert.equal(currentTranslations(await getDraft(repo, id)).ja.title, "新しい記事");
  assert.deepEqual(await attachDraftTranslations(repo, id, draft, translations), { id, reused: true });
});

test("one private commit adds the draft and its attachments and an identical reimport preserves edits", async (t) => {
  const input = await fixture(t);
  const prepared = await prepareDraftImport({ ...input, body: "![배포](flow%20diagram.png)" });
  const branches = [];
  const files = new Map();
  let expectedParent = "main-base";
  const repo = {
    info: async () => ({ private: true, default_branch: "main" }),
    branch: async () => ({ object: { sha: expectedParent } }),
    file: async (name) => files.get(name) ?? null,
    blob: async (bytes) => {
      assert.deepEqual(bytes, png);
      return { sha: "image-blob" };
    },
    commit: async (sha) => ({ sha, tree: { sha: "tree-for-" + sha } }),
    commitFiles: async (parent, entries) => {
      assert.equal(parent.sha, expectedParent);
      assert.equal(entries.length, 2);
      branches.push(entries);
      return { sha: "next-draft" };
    },
    advanceBranch: async (branch, sha) => {
      assert.equal(branch, "main");
      assert.equal(sha, "next-draft");
      if (expectedParent === "main-base") {
        expectedParent = "unrelated-update";
        throw new AdminError(409, "changed elsewhere");
      }
      for (const entry of branches.at(-1)) {
        if (entry.content) files.set(entry.path, { sha, bytes: Buffer.from(entry.content) });
      }
    },
  };
  assert.deepEqual(await storeDraftImport(repo, prepared), { id: prepared.id, reused: false });
  const saved = await getDraft(repo, prepared.id);
  assert.equal(saved.body, prepared.draft.body);
  assert.equal(branches.at(-1)[1].path, "assets/" + prepared.id + "/" + prepared.attachments[0].name);
  files.set("drafts/" + saved.id + ".json", { sha: "manual-edit", bytes: Buffer.from(JSON.stringify({ ...saved, title: "관리자에서 수정" })) });
  assert.deepEqual(await storeDraftImport(repo, prepared), { id: prepared.id, reused: true });
  assert.equal(branches.length, 2);
  assert.equal((await getDraft(repo, saved.id)).title, "관리자에서 수정");
});

test("a public repository cannot receive a draft or its assets", async (t) => {
  const input = await fixture(t);
  const prepared = await prepareDraftImport({ ...input, body: "# 검토" });
  const repo = {
    info: async () => ({ private: false, default_branch: "main" }),
    branch: () => assert.fail("public repository must not be modified"),
  };
  await assert.rejects(storeDraftImport(repo, prepared), /비공개/);
});

test("OAuth remembers the deep link and accepts only draft identifiers", () => {
  const values = new Map();
  const settings = { secret: "test-only-oauth-secret", origin: "https://example.test", clientId: "client", secure: true };
  const cookies = {
    set: (name, value) => values.set(name, { value }),
    get: (name) => values.get(name),
    delete: (name) => values.delete(name),
  };
  const id = "2026-12-10-0123456789abcdef";
  const redirect = beginOAuth(cookies, settings, id);
  const pending = takeOAuth(cookies, settings, redirect.searchParams.get("state"));
  assert.equal(adminPath(pending.draft), "/admin/?draft=" + id);
  assert.equal(takeOAuth(cookies, settings, redirect.searchParams.get("state")), null);
  const untrusted = beginOAuth(cookies, settings, "//example.org");
  assert.equal(takeOAuth(cookies, settings, untrusted.searchParams.get("state")).draft, undefined);
});
