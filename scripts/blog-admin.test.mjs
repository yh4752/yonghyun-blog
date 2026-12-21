import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { AdminError, readSignedValue, signedValue } from "../src/lib/blog-admin/auth.ts";
import { POST as logout } from "../src/pages/admin/api/logout.ts";
import { POST as startEdit } from "../src/pages/admin/api/revisions.ts";
import { GET as getAdminSession, POST as pinShortcut } from "../src/pages/admin/api/session.ts";
import { publishableFiles, readDraft, saveDraft } from "../src/lib/blog-admin/drafts.ts";
import { parse } from "yaml";
import { editId, postKey, postPaths, publishedSource } from "../src/lib/blog-admin/published.ts";
import { mergePublication, openRevision, requestPublication } from "../src/lib/blog-admin/publish.ts";

const id = "2026-12-10-abcd012345678901";
const revision = "a".repeat(40);
const head = "b".repeat(40);
const base = "c".repeat(40);
const tree = "d".repeat(40);
const image = "f".repeat(32) + ".png";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+VnD8AAAAASUVORK5CYII=", "base64");
const body = "## 확인\n\n![배포 흐름](./assets/" + id + "/" + image + ")";
const sample = { title: "새 기술 글", date: "2026-12-10", type: "deep-dive", summary: "테스트용 요약", tags: ["Astro"], body };

test("a signed admin session rejects expired values and altered signatures", () => {
  const secret = "test-secret-used-only-by-this-test";
  const data = { kind: "session", id: 123, exp: Math.floor(Date.now() / 1000) + 300 };
  const valid = signedValue(secret, data);
  assert.deepEqual(readSignedValue(secret, valid), data);
  assert.equal(readSignedValue(secret, valid + "a"), null);
  assert.equal(readSignedValue(secret, signedValue(secret, { ...data, exp: 1 })), null);
});

function setupAdmin(t) {
  const origin = "https://example.test";
  const secret = "test-only-signing-key-for-owner-navigation";
  const env = {
    BLOG_ADMIN_ORIGIN: origin,
    BLOG_ADMIN_SESSION_SECRET: secret,
    BLOG_ADMIN_OWNER_ID: "123",
    BLOG_ADMIN_GITHUB_CLIENT_ID: "test-client",
    BLOG_ADMIN_GITHUB_CLIENT_SECRET: "test-client-secret",
    BLOG_ADMIN_GITHUB_INSTALLATION_ID: "42",
    BLOG_ADMIN_GITHUB_PRIVATE_KEY_BASE64: "unused-by-session-check",
    BLOG_ADMIN_DRAFT_REPO: "testing/drafts",
    BLOG_ADMIN_PUBLIC_REPO: "testing/blog",
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  const active = { kind: "session", id: 123, exp: Math.floor(Date.now() / 1000) + 300 };
  const owner = signedValue(secret, active);
  return { origin, owner, secret, active };
}

test("opening a revision requires the owner, the configured origin and a valid project path", async t => {
  const { origin, owner } = setupAdmin(t);
  for (const [cookie, site, status] of [[null, origin, 401], [owner, "https://other.test", 403], [owner, origin, 400]]) {
    const response = await startEdit({
      request: new Request(origin + "/admin/api/revisions", {
        method: "POST", headers: { Origin: site, "Content-Type": "application/json" },
        body: JSON.stringify({ project: "sigak", file: "../other" }),
      }),
      cookies: { get: () => cookie ? { value: cookie } : undefined },
    });
    assert.equal(response.status, status);
    assert.match(response.headers.get("cache-control"), /private, no-store/);
  }
});

test("home navigation session checks disclose only whether the signed-in user owns the blog", async (t) => {
  const { origin, owner, secret, active } = setupAdmin(t);
  const cases = [
    [owner, origin, true],
    [undefined, origin, false],
    [owner + "modified", origin, false],
    [signedValue(secret, { ...active, id: 456 }), origin, false],
    [signedValue(secret, { ...active, exp: 1 }), origin, false],
    [owner, "https://wrong-origin.test", false],
  ];
  for (const [value, host, signedIn] of cases) {
    const response = await getAdminSession({
      url: new URL("/admin/api/session", host),
      cookies: { get: () => value === undefined ? undefined : { value } },
    });
    assert.deepEqual(await response.json(), { signedIn, pinned: false });
    assert.match(response.headers.get("cache-control"), /private, no-store/);
  }
});

test("only the owner can pin the home shortcut, which never grants admin access", async t => {
  const { origin, owner, secret } = setupAdmin(t);
  const jar = new Map();
  const cookies = {
    get: name => jar.has(name) ? { value: jar.get(name) } : undefined,
    set: (name, value, options) => {
      assert.equal(options.path, "/admin");
      assert(options.httpOnly && options.secure);
      assert.equal(options.maxAge, 90 * 86400);
      jar.set(name, value);
    },
    delete: name => jar.delete(name),
  };
  const context = (pinned, site = origin) => ({
    cookies, url: new URL("/admin/api/session", site),
    request: new Request(origin + "/admin/api/session", {
      method: "POST", headers: { Origin: site, "Content-Type": "application/json" },
      body: JSON.stringify({ pinned }),
    }),
  });
  const state = async site => (await getAdminSession(context(false, site))).json();
  assert.equal((await pinShortcut(context(true))).status, 401);
  jar.set("blog_admin", owner);
  assert.equal((await pinShortcut(context(true, "https://elsewhere.test"))).status, 403);
  assert.equal((await pinShortcut(context("true"))).status, 400);
  assert.deepEqual(await state(), { signedIn: true, pinned: false });
  assert.equal((await pinShortcut(context(true))).status, 200);
  assert.deepEqual(await state(), { signedIn: true, pinned: true });
  const pin = jar.get("blog_admin_shortcut");
  jar.delete("blog_admin");
  assert.deepEqual(await state(), { signedIn: false, pinned: true });
  assert.deepEqual(await state("https://elsewhere.test"), { signedIn: false, pinned: false });
  assert.equal((await startEdit(context(true))).status, 401);
  jar.set("blog_admin", pin);
  assert.equal((await pinShortcut(context(true))).status, 401);
  for (const invalid of [
    owner, pin + "bad",
    signedValue(secret, { kind: "shortcut", id: 123, exp: 1 }),
    signedValue(secret, { kind: "shortcut", id: 456, exp: 4102444800 }),
  ]) {
    jar.set("blog_admin_shortcut", invalid);
    assert.deepEqual(await state(), { signedIn: false, pinned: false });
  }
  jar.set("blog_admin", owner);
  jar.set("blog_admin_shortcut", pin);
  assert.equal((await pinShortcut(context(false))).status, 200);
  assert.deepEqual(await state(), { signedIn: true, pinned: false });
  await pinShortcut(context(true));
  assert.equal((await logout(context(false))).status, 200);
  assert.deepEqual(await state(), { signedIn: false, pinned: false });
});

test("draft settings allow incomplete drafts while publication requires valid content and image descriptions", () => {
  assert.deepEqual(readDraft({ ...sample, title: "", tags: [] }).tags, []);
  assert.throws(() => readDraft({ ...sample, date: "2026-02-31" }), { status: 422 });
  assert.throws(() => publishableFiles({ ...sample, id, revision, title: "" }), { status: 422 });
  assert.throws(() => publishableFiles({ ...sample, id, revision, body: body.replace("배포 흐름", "") }), { status: 422 });
  assert.throws(() => publishableFiles({ ...sample, id, revision, body: "![분리된 이미지](/private/image.png)" }), { status: 422 });
  const files = publishableFiles({ ...sample, id, revision, body: body + "\n\n\`\`\`md\n![](unused.png)\n\`\`\`" });
  assert.deepEqual(files.images, [image]);
  assert.match(files.markdown, /draft: false/);
});

test("draft saving rejects a stale revision before invoking the write", async () => {
  let written = false;
  const repo = {
    file: async () => ({ sha: head, bytes: Buffer.from(JSON.stringify(sample)) }),
    save: async () => { written = true; },
  };
  await assert.rejects(saveDraft(repo, { id, revision, draft: sample }), { status: 409 });
  assert.equal(written, false);
});

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const settings = {
  clientId: "test-blog-app", installationId: "1234",
  privateKey: Buffer.from(privateKey.export({ type: "pkcs8", format: "pem" })).toString("base64"),
  draftRepo: "testing/drafts", publicRepo: "testing/blog",
};

function mockGitHub(t, {
  visibility = true, includeImage = true, existing = false, check = null,
  stored = sample, publicFile, privateId = id, translationError,
} = {}) {
  const oldKey = process.env.BLOG_TRANSLATION_API_KEY;
  process.env.BLOG_TRANSLATION_API_KEY = "test-translation-key";
  t.after(() => {
    if (oldKey === undefined || oldKey === "test-translation-key") delete process.env.BLOG_TRANSLATION_API_KEY;
    else process.env.BLOG_TRANSLATION_API_KEY = oldKey;
  });
  const calls = [];
  let prepared = existing;
  let prExists = existing;
  const ref = "blog-admin/" + privateId;
  const message = "Publish blog draft " + privateId + "\n\nDraft revision: " + revision;
  const pull = { number: 12, state: "open", merged_at: null, head: { sha: head, ref, repo: { full_name: settings.publicRepo } }, base: { ref: "main" } };
  const result = (data, status = 200) => Response.json(data, { status });
  const file = (bytes, sha = revision) => result({ type: "file", sha, encoding: "base64", content: bytes.toString("base64") });
  t.mock.method(globalThis, "fetch", async (uri, opts = {}) => {
    const url = new URL(uri);
    const method = opts.method ?? "GET";
    const data = opts.body ? JSON.parse(opts.body) : undefined;
    if (url.origin === "https://translation.googleapis.com") {
      assert.equal(opts.headers["x-goog-api-key"], "test-translation-key");
      if (data.target === translationError) return result({}, 503);
      return result({ data: { translations: data.q.map((value) => ({ translatedText: data.target + " " + value })) } });
    }
    assert.equal(url.origin, "https://api.github.com");
    const path = url.pathname;
    calls.push({ method, path, data });
    if (path.startsWith("/app/installations/")) {
      return result({ token: "test-" + data.repositories[0], expires_at: "2099-01-01T00:00:00Z" });
    }
    const { Authorization } = opts.headers;
    if (path.startsWith("/repos/testing/drafts")) assert.equal(Authorization, "Bearer test-drafts");
    if (path.startsWith("/repos/testing/blog")) assert.equal(Authorization, "Bearer test-blog");
    if (path === "/repos/testing/drafts") return result({ private: visibility, default_branch: "main", owner: { login: "testing" } });
    if (path === "/repos/testing/blog") return result({ private: false, default_branch: "main", owner: { login: "testing" } });
    if (path === "/repos/testing/drafts/contents/drafts/" + privateId + ".json") {
      if (method === "PUT") {
        stored = JSON.parse(Buffer.from(data.content, "base64").toString());
        return result({ content: { sha: revision } });
      }
      return stored ? file(Buffer.from(JSON.stringify(stored))) : result({}, 404);
    }
    if (path.startsWith("/repos/testing/drafts/contents/assets/")) return includeImage ? file(png) : result({}, 404);
    if (path === "/repos/testing/blog/pulls" && method === "GET") return result(prExists ? [pull] : []);
    if (path.startsWith("/repos/testing/blog/contents/")) {
      if (!publicFile) return result({}, 404);
      assert.equal(url.searchParams.get("ref"), base);
      return file(publicFile.bytes, publicFile.sha);
    }
    if (path === "/repos/testing/blog/git/ref/heads/main") return result({ object: { sha: base } });
    if (path === "/repos/testing/blog/git/ref/heads/" + ref) return prepared ? result({ object: { sha: head } }) : result({}, 404);
    if (path === "/repos/testing/blog/git/commits/" + base) return result({ sha: base, tree: { sha: tree } });
    if (path === "/repos/testing/blog/git/commits/" + head) return result({ sha: head, message });
    if (path === "/repos/testing/blog/git/blobs") return result({ sha: "e".repeat(40) });
    if (path === "/repos/testing/blog/git/trees") return result({ sha: tree });
    if (path === "/repos/testing/blog/git/commits" && method === "POST") return result({ sha: head });
    if (path === "/repos/testing/blog/git/refs" && method === "POST") {
      prepared = true;
      return result({ object: { sha: head } });
    }
    if (path === "/repos/testing/blog/pulls" && method === "POST") {
      prExists = true;
      return result(pull, 201);
    }
    if (path === "/repos/testing/blog/commits/" + head + "/check-runs") {
      return result({ check_runs: check ? [{ name: "Node 22.x checks", app: { slug: "github-actions" }, head_sha: head, conclusion: check }] : [] });
    }
    if (path === "/repos/testing/blog/pulls/12/merge") return result({ merged: true });
    throw new Error("Unexpected fixture call: " + method + " " + path);
  });
  return calls;
}

test("publication puts the draft, both translations and the shared images in one public commit", async (t) => {
  const calls = mockGitHub(t);
  assert.equal((await requestPublication(settings, id, revision)).stage, "checking");
  assert.equal((await requestPublication(settings, id, revision)).stage, "checking");
  const publicTree = calls.find(({ path }) => path.endsWith("/git/trees")).data.tree;
  assert.deepEqual(publicTree.map(({ path }) => path), [
    "docs/blog/" + id + ".md", "src/content/blog/yonghyun-blog/" + id + ".md",
    "src/content/blog-translations/en/yonghyun-blog/" + id + ".md",
    "src/content/blog-translations/ja/yonghyun-blog/" + id + ".md",
    "docs/blog/assets/" + id + "/" + image, "src/content/blog/yonghyun-blog/assets/" + id + "/" + image,
  ]);
  assert.match(publicTree[2].content, /translationLocale: en/);
  assert.match(publicTree[3].content, /translationLocale: ja/);
  assert.equal(calls.filter(({ path, method }) => path.endsWith("/pulls") && method === "POST").length, 1);
});

test("a failed translation leaves the public branch untouched", async (t) => {
  const calls = mockGitHub(t, { translationError: "ja" });
  await assert.rejects(requestPublication(settings, id, revision), { status: 502 });
  assert.equal(calls.some(({ method, path }) => method !== "GET" && path.startsWith("/repos/testing/blog")), false);
});

test("a missing image or a public draft repository blocks public writes", async (t) => {
  const calls = mockGitHub(t, { includeImage: false });
  await assert.rejects(requestPublication(settings, id, revision), { status: 422 });
  assert.equal(calls.some(({ method, path }) => method !== "GET" && path.startsWith("/repos/testing/blog")), false);
  const wrongVisibility = mockGitHub(t, { visibility: false });
  await assert.rejects(requestPublication(settings, id, revision), { status: 503 });
  assert.equal(wrongVisibility.some(({ path }) => path.includes("/drafts/contents")), false);
});

test("publishing can merge only the exact successful PR head", async (t) => {
  const blocked = mockGitHub(t, { existing: true, check: "failure" });
  await assert.rejects(mergePublication(settings, id, head), AdminError);
  assert.equal(blocked.some(({ path }) => path.endsWith("/merge")), false);

  const calls = mockGitHub(t, { existing: true, check: "success" });
  await assert.rejects(mergePublication(settings, id, revision), { status: 409 });
  assert.equal((await mergePublication(settings, id, head)).stage, "merged");
  assert.deepEqual(calls.find(({ path }) => path.endsWith("/merge")).data, { sha: head });
});

const key = { project: "news-search", file: "original-name" };
const target = { ...key, sha: "1".repeat(40) };
const original = {
  fields: { title: "첫 제목", date: sample.date, type: sample.type, tags: sample.tags, summary: sample.summary,
    project: key.project, permalinkProject: "yonghyun-blog", slug: "stable-slug", seriesOrder: 2,
    featured: true, relatedPosts: ["sigak/related"], draft: false },
  target,
  body: "![기존 그림](/news-search/runs.png)\n\n<div>기존 도표</div>",
};
const publicFile = {
  bytes: Buffer.from("---\n" + JSON.stringify(original.fields) + "\n---\n\n" + original.body + "\n"), sha: target.sha,
};
const edited = { ...sample, target, body: original.body + "\n\n![새 그림](./assets/original-name/" + image + ")" };

test("opening the same public version resumes one private revision without making a public write", async t => {
  const privateId = editId(original);
  const calls = mockGitHub(t, { stored: null, publicFile, privateId });
  const started = await openRevision(settings, key);
  assert.deepEqual(started.target, target);
  assert.equal(started.body, original.body);
  assert.equal(started.id, privateId);
  assert.deepEqual(await openRevision(settings, key), started);
  assert.deepEqual(calls.filter(c => c.method === "PUT").map(c => c.path), ["/repos/testing/drafts/contents/drafts/" + privateId + ".json"]);
  assert(!calls.some(c => c.method !== "GET" && c.path.startsWith("/repos/testing/blog")));
  assert.notEqual(editId({ ...original, target: { ...target, sha: head } }), privateId);
  assert.notEqual(editId(original, 12), privateId);
});

test("an edit preserves the public URL, series and prior assets, copying only new attachments", async t => {
  const calls = mockGitHub(t, { stored: edited, publicFile, check: "success" });
  assert.equal((await requestPublication(settings, id, revision)).stage, "ready");
  const entries = calls.find(c => c.path.endsWith("/git/trees")).data.tree;
  assert.deepEqual(entries.map(e => e.path), [
    "docs/news-search/original-name.md", "src/content/blog/news-search/original-name.md",
    "src/content/blog-translations/en/news-search/original-name.md",
    "src/content/blog-translations/ja/news-search/original-name.md",
    "docs/news-search/assets/original-name/" + image, "src/content/blog/news-search/assets/original-name/" + image,
  ]);
  assert.equal(entries[0].content, entries[1].content);
  const fields = parse(entries[0].content.split("---\n")[1]);
  assert.match(fields.updated, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(fields, { ...original.fields, title: edited.title, updated: fields.updated });
  assert(entries[0].content.includes(original.body));
  assert.equal((await mergePublication(settings, id, head)).stage, "merged");
});

test("a concurrent public edit blocks both requesting and merging stale revision PRs", async t => {
  for (const existing of [false, true]) {
    const calls = mockGitHub(t, { stored: edited, publicFile: { ...publicFile, sha: base }, existing, check: "success" });
    await assert.rejects(existing ? mergePublication(settings, id, head) : requestPublication(settings, id, revision), { status: 409 });
    assert(!calls.some(c => c.method !== "GET" && c.path.startsWith("/repos/testing/blog")));
  }
});

test("draft saves never accept a replacement target from the editor", async () => {
  const repo = {
    file: async () => ({ sha: revision, bytes: Buffer.from(JSON.stringify(edited)) }),
    save: async () => head,
  };
  const draft = { ...sample, target: { ...target, file: "other" } };
  assert.deepEqual((await saveDraft(repo, { id, revision, draft })).target, target);
  assert.equal((await saveDraft(repo, { draft, target })).target, undefined);
});

test("only the existing post and its HTML and images are eligible for a revision", async () => {
  for (const file of ["../escape", "a/b", "draft.md", "", "%2F"]) assert.throws(() => postKey({ ...key, file }), { status: 400 });
  assert.throws(() => postKey({ ...key, project: "unknown" }), { status: 400 });
  assert.deepEqual(postKey({ ...key, file: "한글-파일" }).file, "한글-파일");
  assert.throws(() => publishableFiles({ ...edited, id, body: original.body + "\n\n<b>new</b>" }, original), { status: 422 });
  assert.throws(() => publishableFiles({ ...edited, id, body: "![new](/other.png)" }, original), { status: 422 });
  assert.throws(() => publishableFiles({ ...original.fields, body: original.body, id, target }, original), { status: 422 });
  assert.throws(() => publishableFiles({ ...edited, id }), { status: 409 });
  const mismatch = { file: async path => path.startsWith("docs/") ? null : publicFile };
  await assert.rejects(publishedSource(mismatch, key, base), { status: 409 });
  const external = { ...target, project: "sigak" };
  assert.deepEqual(postPaths(external).map(p => p.post), ["src/content/blog/sigak/original-name.md"]);
  const update = publishableFiles({ ...edited, id, target: external }, { ...original, target: external, fields: { ...original.fields, project: "sigak" } });
  assert.equal(parse(update.markdown.split("---\n")[1]).adminEdited, true);
});
