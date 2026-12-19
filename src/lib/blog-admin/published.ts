import { createHash } from "node:crypto";
import { parse } from "yaml";
import { projects } from "../../data/projects";
import { AdminError } from "./auth";
import type { GitHubRepository } from "./github";

export type PostKey = { project: string; file: string };
export type EditTarget = PostKey & { sha: string };
export type PublishedSource = { target: EditTarget; fields: Record<string, unknown>; body: string };

export function postKey(value: unknown): PostKey {
  const { project, file } = (value ?? {}) as Partial<PostKey>;
  if (!projects.some(item => item.slug === project) || typeof project !== "string"
    || typeof file !== "string" || !/^[\p{L}\p{N}_-]{1,200}$/u.test(file.normalize("NFC"))) {
    throw new AdminError(400, "수정할 공개 글을 확인해 주세요.");
  }
  return { project, file: file.normalize("NFC") };
}

export function editTarget(value: unknown): EditTarget {
  const key = postKey(value);
  const { sha } = value as EditTarget;
  if (typeof sha !== "string" || !/^[a-f0-9]{40}$/.test(sha)) throw new AdminError(400, "공개 글 버전이 올바르지 않습니다.");
  return { ...key, sha };
}

// Never use canonicalProjectPath, a permalink or a client-supplied path as a write destination.
export function postPaths({ project, file }: PostKey) {
  const folders = ["src/content/blog/" + project];
  if (project === "yonghyun-blog") folders.unshift("docs/blog");
  if (project === "news-search") folders.unshift("docs/news-search");
  return folders.map(folder => ({
    post: folder + "/" + file + ".md",
    image: (name: string) => folder + "/assets/" + file + "/" + name,
  }));
}

export function editId({ target, fields }: PublishedSource, previousPull?: number) {
  // Resume the same private draft across devices until the public file changes.
  const digest = createHash("sha256").update(JSON.stringify(["edit", target.project, target.file, target.sha, previousPull])).digest("hex");
  return String(fields.date) + "-" + digest.slice(0, 16);
}

export async function publishedSource(repo: GitHubRepository, key: PostKey, ref: string, expected?: string): Promise<PublishedSource> {
  const files = await Promise.all(postPaths(key).map(({ post }) => repo.file(post, ref)));
  const live = files.at(-1);
  if (!live) throw new AdminError(404, "공개 글이 없거나 이동되었습니다. 목록을 새로고침해 주세요.");
  if (expected && live.sha !== expected) {
    throw new AdminError(409, "수정 중에 공개 글이 변경되었습니다. 수정한 내용을 복사한 뒤 공개 글 목록에서 최신 글을 열어 주세요.");
  }
  if (files.some(file => file?.sha !== live.sha)) {
    throw new AdminError(409, "저장소 원본과 블로그의 내용이 다릅니다. 동기화 상태를 확인해 주세요.");
  }
  const markdown = live.bytes.toString("utf8");
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new AdminError(422, "글 정보를 읽을 수 없습니다.");
  const fields = parse(match[1]);
  if (fields?.project !== key.project || fields.draft !== false) {
    throw new AdminError(404, "발행된 글만 수정할 수 있습니다.");
  }
  return {
    target: { project: key.project, file: key.file, sha: live.sha },
    fields, body: markdown.slice(match[0].length).trim(),
  };
}
