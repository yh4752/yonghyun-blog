import { createHash } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { visit } from "unist-util-visit";
import { AdminError } from "./auth";
import { asRecord, assetPath, draftBytes, draftPath, imageFormat, maxImageBytes, parseDraftMarkdown, readDraft, type Draft } from "./drafts";
import type { GitHubRepository, GitTreeEntry } from "./github";

type Attachment = { name: string; bytes: Buffer };
type PreparedDraft = { id: string; draft: Draft; attachments: Attachment[] };

type OffsetNode = { position?: { start: { offset?: number }; end: { offset?: number } } };
type ImageReference = {
  start: number;
  end: number;
  url: string;
  alt?: string | null;
  title?: string | null;
};

function findImages(body: string) {
  const ast = parseDraftMarkdown(body);
  const definitions = new Map<string, { url: string; title?: string | null }>();
  const images: ImageReference[] = [];
  visit(ast, "definition", (node) => {
    if (!definitions.has(node.identifier)) definitions.set(node.identifier, node);
  });
  function add(node: OffsetNode, image: Omit<ImageReference, "start" | "end">) {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) throw new Error("Markdown 이미지의 위치를 읽을 수 없습니다.");
    images.push({ start, end, url: image.url, alt: image.alt, title: image.title });
  }
  visit(ast, "image", (node) => add(node, node));
  visit(ast, "imageReference", (node) => {
    const definition = definitions.get(node.identifier);
    if (definition) add(node, { ...definition, alt: node.alt });
  });
  return images.sort((left, right) => left.start - right.start);
}

async function readAttachment(url: string, documentDirectory: string, assetsRoot: string) {
  if (/[?#]/.test(url) || !url) throw new Error("본문 이미지에는 로컬 상대 경로를 입력해 주세요. " + url);
  let relativeUrl: string;
  try {
    relativeUrl = decodeURIComponent(url);
  } catch {
    throw new Error("이미지 경로의 인코딩을 읽을 수 없습니다. " + url);
  }
  if (/[\\:\x00-\x1f]/.test(relativeUrl) || path.isAbsolute(relativeUrl)) {
    throw new Error("본문 이미지에는 로컬 상대 경로를 입력해 주세요. " + url);
  }
  const file = await realpath(path.resolve(documentDirectory, relativeUrl)).catch(() => {
    throw new Error("본문 이미지 파일을 찾을 수 없습니다. " + url);
  });
  const relativePath = path.relative(assetsRoot, file);
  if (relativePath === ".." || relativePath.startsWith(".." + path.sep) || path.isAbsolute(relativePath)) {
    throw new Error("이미지가 첨부 경로 범위를 벗어났습니다. 필요하면 --assets-root를 지정하세요. " + url);
  }
  const fileStats = await stat(file);
  if (!fileStats.isFile() || fileStats.size > maxImageBytes) {
    throw new Error("2MB 이하의 PNG, JPEG 또는 WebP 이미지가 필요합니다. " + url);
  }
  const bytes = await readFile(file);
  const format = imageFormat(bytes);
  if (!format || bytes.length > maxImageBytes) {
    throw new Error("2MB 이하의 PNG, JPEG 또는 WebP 이미지가 필요합니다. " + url);
  }
  const digest = createHash("sha256").update(bytes).digest("hex");
  return { name: digest.slice(0, 32) + "." + format.extension, bytes, digest };
}

export async function prepareDraftImport(
  input: { file: string; frontmatter: unknown; body: string }, root?: string,
): Promise<PreparedDraft> {
  const fields = asRecord(input.frontmatter);
  if (fields.project != null && fields.project !== "yonghyun-blog") {
    throw new Error("현재 관리자에서 발행하는 프로젝트는 yonghyun-blog입니다.");
  }
  const original = readDraft({ ...fields, body: input.body });
  const directory = path.dirname(await realpath(input.file));
  const assetsRoot = root ? await realpath(root) : directory;
  const attachments = new Map<string, Attachment>();
  const previousUrls = new Map<string, Awaited<ReturnType<typeof readAttachment>>>();
  const edits = [];
  const hash = createHash("sha256").update(draftBytes(original));
  for (const image of findImages(original.body)) {
    const attachment = previousUrls.get(image.url) ?? await readAttachment(image.url, directory, assetsRoot);
    previousUrls.set(image.url, attachment);
    attachments.set(attachment.name, { name: attachment.name, bytes: attachment.bytes });
    if (attachments.size > 12) throw new Error("초안 하나에 이미지 파일을 최대 12개까지 넣을 수 있습니다.");
    hash.update(attachment.digest);
    edits.push({ ...image, name: attachment.name });
  }

  const id = original.date + "-" + hash.digest("hex").slice(0, 16);
  const fragments = [];
  let cursor = 0;
  for (const edit of edits) {
    const alt = (edit.alt ?? "").replace(/[\\[\]]/g, "\\$&").replace(/\r?\n/g, " ");
    const title = edit.title ? ' "' + edit.title.replace(/[\\"]/g, "\\$&").replace(/\r?\n/g, " ") + '"' : "";
    fragments.push(original.body.slice(cursor, edit.start), "![" + alt + "](./" + assetPath(id, edit.name) + title + ")");
    cursor = edit.end;
  }
  fragments.push(original.body.slice(cursor));
  const draft = readDraft({ ...original, body: fragments.join("") });
  return { id, draft, attachments: [...attachments.values()] };
}

export async function storeDraftImport(repo: GitHubRepository, prepared: PreparedDraft) {
  const { id, draft, attachments } = prepared;
  const info = await repo.info();
  if (info.private !== true) throw new Error("GitHub에서 비공개로 확인된 초안 저장소에만 저장할 수 있습니다.");

  const entries: GitTreeEntry[] = [{ path: draftPath(id), mode: "100644", type: "blob", content: draftBytes(draft).toString("utf8") }];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const head = await repo.branch(info.default_branch);
    if (!head) throw new Error("초안 저장소의 기본 브랜치를 찾을 수 없습니다.");
    if (await repo.file(draftPath(id), head.object.sha)) return { id, reused: true };
    if (attempt === 0) {
      entries.push(...await Promise.all(attachments.map(async ({ name, bytes }): Promise<GitTreeEntry> => ({
        path: assetPath(id, name), mode: "100644", type: "blob", sha: (await repo.blob(bytes)).sha,
      }))));
    }
    const parent = await repo.commit(head.object.sha);
    const commit = await repo.commitFiles(parent, entries, "Import blog draft " + id);
    try {
      await repo.advanceBranch(info.default_branch, commit.sha);
      return { id, reused: false };
    } catch (error) {
      if (!(error instanceof AdminError && error.status === 409) || attempt === 2) throw error;
    }
  }
  throw new Error("초안 저장을 완료하지 못했습니다.");
}
