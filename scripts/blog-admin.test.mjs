import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { AdminError, readSignedValue, signedValue } from "../src/lib/blog-admin/auth.ts";
import { GET as getAdminSession } from "../src/pages/admin/api/session.ts";
import { publishableFiles, readDraft, saveDraft } from "../src/lib/blog-admin/drafts.ts";
import { mergePublication, requestPublication } from "../src/lib/blog-admin/publish.ts";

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

test("home navigation session checks disclose only whether the signed-in user owns the blog", async (t) => {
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
    assert.deepEqual(await response.json(), { signedIn });
    assert.match(response.headers.get("cache-control"), /private, no-store/);
  }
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

function mockGitHub(t, { visibility = true, includeImage = true, existing = false, check = null } = {}) {
  const calls = [];
  let prepared = existing;
  let prExists = existing;
  const ref = "blog-admin/" + id;
  const message = "Publish blog draft " + id + "\n\nDraft revision: " + revision;
  const pull = { number: 12, state: "open", merged_at: null, head: { sha: head, ref, repo: { full_name: settings.publicRepo } }, base: { ref: "main" } };
  const result = (data, status = 200) => Response.json(data, { status });
  const file = (bytes, sha = revision) => result({ type: "file", sha, encoding: "base64", content: bytes.toString("base64") });
  t.mock.method(globalThis, "fetch", async (uri, opts = {}) => {
    const url = new URL(uri);
    assert.equal(url.origin, "https://api.github.com");
    const method = opts.method ?? "GET";
    const data = opts.body ? JSON.parse(opts.body) : undefined;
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
    if (path === "/repos/testing/drafts/contents/drafts/" + id + ".json") return file(Buffer.from(JSON.stringify(sample)));
    if (path.startsWith("/repos/testing/drafts/contents/assets/")) return includeImage ? file(png) : result({}, 404);
    if (path === "/repos/testing/blog/pulls" && method === "GET") return result(prExists ? [pull] : []);
    if (path.startsWith("/repos/testing/blog/contents/")) return result({}, 404);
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

test("publication copies only the requested draft and attached blob to the public source and build paths", async (t) => {
  const calls = mockGitHub(t);
  assert.equal((await requestPublication(settings, id, revision)).stage, "checking");
  assert.equal((await requestPublication(settings, id, revision)).stage, "checking");
  const publicTree = calls.find(({ path }) => path.endsWith("/git/trees")).data.tree;
  assert.deepEqual(publicTree.map(({ path }) => path), [
    "docs/blog/" + id + ".md", "src/content/blog/yonghyun-blog/" + id + ".md",
    "docs/blog/assets/" + id + "/" + image, "src/content/blog/yonghyun-blog/assets/" + id + "/" + image,
  ]);
  assert.equal(calls.filter(({ path, method }) => path.endsWith("/pulls") && method === "POST").length, 1);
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
