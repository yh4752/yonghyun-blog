import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { prepareDraftImport, storeDraftImport } from "../src/lib/blog-admin/draft-import.ts";
import { GitHubRepository } from "../src/lib/blog-admin/github.ts";
import { adminPath } from "../src/lib/blog-admin/locations.ts";
import { readMarkdownFile } from "./blog-ops/markdown.mjs";

const usage = "Usage: npm run admin:draft -- <post.md> [--dry-run] [--assets-root <directory>]";
const defaultRepo = "yh4752/yonghyun-blog-drafts";
const defaultOrigin = "https://yonghyun-blog.vercel.app";

function githubToken() {
  try {
    return execFileSync("gh", ["auth", "token", "--hostname", "github.com"], {
      encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 5_000,
    }).trim();
  } catch {
    throw new Error("GitHub CLI 인증을 확인해 주세요. gh auth status --hostname github.com");
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { "dry-run": { type: "boolean" }, "assets-root": { type: "string" }, help: { type: "boolean" } },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  if (positionals.length !== 1) throw new Error(usage);

  const name = process.env.BLOG_ADMIN_DRAFT_REPO || defaultRepo;
  if (!/^[\w-]+\/[a-z\d_.-]+$/i.test(name)) throw new Error("BLOG_ADMIN_DRAFT_REPO 값은 owner/repo 형식이어야 합니다.");
  const origin = new URL(process.env.BLOG_ADMIN_ORIGIN || process.env.PUBLIC_SITE_URL || defaultOrigin);
  if (!["https:", "http:"].includes(origin.protocol) || origin.username || origin.password) {
    throw new Error("BLOG_ADMIN_ORIGIN 값은 관리자 사이트의 주소여야 합니다.");
  }
  const post = readMarkdownFile(positionals[0]);
  if (!post.hasFrontmatter) throw new Error("Markdown 파일에 YAML frontmatter가 필요합니다.");
  const prepared = await prepareDraftImport(post, values["assets-root"]);
  if (values["dry-run"]) {
    console.log("검증 완료. 비공개 저장소에 저장할 파일은 초안 1개와 이미지 " + prepared.attachments.length + "개입니다.");
    return;
  }
  const result = await storeDraftImport(new GitHubRepository(githubToken(), name), prepared);
  console.log(result.reused ? "이미 저장된 초안을 찾았습니다." : "비공개 초안을 저장했습니다.");
  console.log(new URL(adminPath(result.id), origin).toString());
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "초안을 저장하지 못했습니다.");
  process.exitCode = 1;
}
