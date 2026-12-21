import { randomUUID } from "node:crypto";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import { visit } from "unist-util-visit";
import { stringify } from "yaml";
import { postTypes, type PostType } from "../../data/postTypes";
import { allowedTags } from "../../data/tags";
import { AdminError } from "./auth";
import type { GitHubRepository } from "./github";
import { editTarget, postPaths, type EditTarget, type PublishedSource } from "./published";
import { isDraftId } from "./locations";
import { sourceDigest } from "../post-translations.mjs";

export const maxImageBytes = 2 * 1024 * 1024;

export type Draft = {
  title: string;
  date: string;
  type: PostType;
  summary: string;
  tags: string[];
  body: string;
};

export type TranslationText = Pick<Draft, "title" | "summary" | "body">;
export type DraftTranslations = Record<"en" | "ja", TranslationText>;
type DraftContent = Draft & { target?: EditTarget; translations?: DraftTranslations & { source: string } };
export type StoredDraft = DraftContent & { id: string; revision: string; hasHtml?: boolean };
export type EditorDraft = Omit<StoredDraft, "translations"> & { translationsReady: boolean };
export type DraftSummary = Omit<StoredDraft, "body" | "tags" | "summary" | "revision" | "translations">;

const repoDirectory = "drafts";
const imageName = /^[a-f\d]{32}\.(?:png|jpg|webp)$/;
const shaPattern = /^[a-f\d]{40}$/;
const parser = unified().use(remarkParse).use(remarkGfm);

export function draftId(id: unknown) {
  if (!isDraftId(id)) throw new AdminError(400, "글 식별자가 올바르지 않습니다.");
  return id;
}

export function requiredRevision(value: unknown) {
  if (typeof value !== "string" || !shaPattern.test(value)) throw new AdminError(400, "글을 먼저 저장해 주세요.");
  return value;
}

export function asRecord(value: unknown): Record<string, unknown> {
  if (value === null || Array.isArray(value) || typeof value !== "object") {
    throw new AdminError(400, "글 데이터를 읽을 수 없습니다.");
  }
  return value as Record<string, unknown>;
}

function readString(value: unknown, max: number, label: string) {
  if (typeof value !== "string" || value.length > max) throw new AdminError(422, label + "의 길이를 확인해 주세요.");
  return value;
}

export function readDraft(value: unknown): Draft {
  const input = asRecord(value);
  const title = readString(input.title, 180, "제목").trim();
  const date = readString(input.date, 10, "날짜");
  const summary = readString(input.summary, 300, "요약").trim();
  const body = readString(input.body, 200_000, "본문");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date))
    || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new AdminError(422, "글의 날짜를 확인해 주세요.");
  }
  if (!postTypes.includes(input.type as PostType)) throw new AdminError(422, "글 유형을 선택해 주세요.");
  if (!Array.isArray(input.tags) || input.tags.length > 15
    || input.tags.some((tag) => typeof tag !== "string" || !allowedTags.includes(tag))) {
    throw new AdminError(422, "등록된 태그를 15개 이하로 선택해 주세요.");
  }
  return { title, date, summary, body, type: input.type as PostType, tags: [...new Set<string>(input.tags)] };
}

export function readTranslation(value: unknown): TranslationText {
  const input = asRecord(value);
  const title = readString(input.title, 180, "번역 제목").trim();
  const summary = readString(input.summary, 300, "번역 요약").trim();
  const body = readString(input.body, 200_000, "번역 본문").trim();
  if (!title || !summary || !body) throw new AdminError(422, "번역의 제목, 요약, 본문을 입력해 주세요.");
  return { title, summary, body };
}

export function draftTextDigest(draft: TranslationText) {
  return sourceDigest(JSON.stringify([draft.title, draft.summary, draft.body.replaceAll("\r\n", "\n").trim()]));
}

export function currentTranslations(draft: DraftContent) {
  return draft.translations?.source === draftTextDigest(draft) ? draft.translations : undefined;
}

export function draftPath(id: string) {
  return repoDirectory + "/" + id + ".json";
}

export function draftBytes(draft: DraftContent) {
  const bytes = Buffer.from(JSON.stringify(draft, null, 2) + "\n");
  if (draft.translations && bytes.length > 1_000_000) {
    throw new AdminError(422, "세 언어의 초안이 너무 큽니다. 글을 나눠서 저장해 주세요.");
  }
  return bytes;
}

export function parseDraftMarkdown(body: string) {
  return parser.parse(body);
}

export async function getDraft(repo: GitHubRepository, id: string): Promise<StoredDraft> {
  const file = await repo.file(draftPath(id));
  if (!file) throw new AdminError(404, "이 초안을 찾을 수 없습니다.");
  const stored = asRecord(JSON.parse(file.bytes.toString("utf8")));
  const draft: DraftContent = readDraft(stored);
  if (stored.target) draft.target = editTarget(stored.target);
  if (stored.translations) {
    const translations = asRecord(stored.translations);
    if (typeof translations.source === "string") {
      draft.translations = { source: translations.source, en: readTranslation(translations.en), ja: readTranslation(translations.ja) };
    }
  }
  return { ...draft, id, revision: file.sha };
}

export async function listDrafts(repo: GitHubRepository, page: number) {
  const pageSize = 12;
  const paths = (await repo.list(repoDirectory))
    .filter((entry) => entry.type === "file" && entry.name.endsWith(".json"))
    .map((entry) => entry.name.slice(0, -5)).filter(isDraftId).sort().reverse();
  const offset = (page - 1) * pageSize;
  const drafts = await Promise.all(paths.slice(offset, offset + pageSize).map(async (id): Promise<DraftSummary> => {
    const { title, date, type, target } = await getDraft(repo, id);
    return { id, title, date, type, target };
  }));
  return { drafts, hasMore: offset + pageSize < paths.length };
}

export async function saveDraft(repo: GitHubRepository, input: unknown): Promise<StoredDraft> {
  const values = asRecord(input);
  const draft: DraftContent = readDraft(values.draft);
  const id = values.id == null ? draft.date + "-" + randomUUID().replaceAll("-", "").slice(0, 16) : draftId(values.id);
  const expected = values.id == null ? undefined : requiredRevision(values.revision);
  if (expected) {
    const current = await getDraft(repo, id);
    if (current.revision !== expected) {
      throw new AdminError(409, "다른 탭에서 수정된 초안입니다. 본문을 복사한 뒤 최신 초안을 다시 열어 주세요.");
    }
    // Only the authenticated revision endpoint can bind a draft to a public file.
    if (current.target) draft.target = current.target;
    if (current.translations) draft.translations = current.translations;
  }
  const revision = await repo.save(draftPath(id), draftBytes(draft), "Save blog draft " + id, expected);
  return { ...draft, id, revision };
}

export function imageFormat(bytes: Uint8Array) {
  const prefix = Buffer.from(bytes.subarray(0, 16));
  if (prefix.length < 12) return null;
  if (prefix.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { extension: "png", type: "image/png" };
  if (prefix[0] === 255 && prefix[1] === 216 && prefix[2] === 255) return { extension: "jpg", type: "image/jpeg" };
  if (prefix.toString("ascii", 0, 4) === "RIFF" && prefix.toString("ascii", 8, 12) === "WEBP") return { extension: "webp", type: "image/webp" };
  return null;
}

export function assetPath(id: string, name: string) {
  return "assets/" + id + "/" + name;
}

export async function uploadImage(repo: GitHubRepository, id: string, bytes: Buffer) {
  const format = imageFormat(bytes);
  if (!format) throw new AdminError(415, "PNG, JPEG 또는 WebP 이미지 파일을 선택해 주세요.");
  const { target } = await getDraft(repo, id);
  const name = randomUUID().replaceAll("-", "") + "." + format.extension;
  await repo.save(assetPath(id, name), bytes, "Add image to blog draft " + id);
  return "./" + assetPath(target?.file ?? id, name);
}

export async function readImage(repo: GitHubRepository, id: string, name: string) {
  if (!imageName.test(name)) throw new AdminError(404, "이 이미지를 찾을 수 없습니다.");
  const asset = await repo.file(assetPath(id, name));
  return checkedImage(asset, name);
}

export function checkedImage(asset: { bytes: Buffer } | null, name: string) {
  const format = asset && imageFormat(asset.bytes);
  if (!asset || !format || !name.endsWith("." + format.extension) || asset.bytes.length > maxImageBytes) {
    throw new AdminError(404, "이 이미지를 찾을 수 없습니다.");
  }
  return { bytes: asset.bytes, type: format.type };
}

export function forEditor(draft: StoredDraft): EditorDraft {
  const { translations, ...fields } = draft;
  return {
    ...fields,
    translationsReady: translations?.source === draftTextDigest(draft),
    hasHtml: !!draft.target && existingContent(draft.body).html.length > 0,
  };
}

function existingContent(body: string) {
  const ast = parseDraftMarkdown(body);
  const images = new Set<string>();
  const html: string[] = [];
  const references = new Set<string>();
  visit(ast, "html", node => { html.push(node.value); });
  visit(ast, "image", node => { images.add(node.url); });
  visit(ast, "imageReference", node => { references.add(node.identifier); });
  visit(ast, "definition", node => {
    if (references.has(node.identifier)) images.add(node.url);
  });
  return { images, html };
}

export function publishableFiles(draft: StoredDraft, original?: PublishedSource) {
  if (draft.target || original) {
    if (!draft.target || !original || draft.target.project !== original.target.project
      || draft.target.file !== original.target.file || draft.target.sha !== original.target.sha) {
      throw new AdminError(409, "수정 대상과 현재 공개 글의 버전이 다릅니다.");
    }
    const before = readDraft({ ...original.fields, body: original.body });
    const comparable = (value: Draft) => JSON.stringify({ ...readDraft(value), tags: [...value.tags].sort(), body: value.body.trim() });
    if (comparable(before) === comparable(draft)) throw new AdminError(422, "공개 글과 달라진 내용이 없습니다.");
  }
  if (!draft.title || !draft.summary || !draft.body.trim() || !draft.tags.length) {
    throw new AdminError(422, "발행하려면 제목, 요약, 본문, 태그를 입력해 주세요.");
  }

  const ast = parseDraftMarkdown(draft.body);
  function validateLink(value: string) {
    const url = value.trim();
    if (/\p{C}/u.test(url) || url.startsWith("//") || (/^[a-z][a-z\d+.-]*:/i.test(url) && !/^(https?:|mailto:)/i.test(url))) {
      throw new AdminError(422, "본문 링크에는 https, http, 메일 주소 또는 상대 경로를 사용해 주세요.");
    }
  }
  visit(ast, "link", (node) => validateLink(node.url));
  const definitions = new Map<string, string>();
  const names = new Set<string>();
  const retained = new Set<string>();
  visit(ast, "definition", (node) => {
    validateLink(node.url);
    if (!definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
  });
  const existing = original ? existingContent(original.body) : undefined;
  const prefix = "./assets/" + (draft.target?.file ?? draft.id) + "/";
  function validateImage(url: string, alt: string | null | undefined) {
    if (!alt?.trim()) throw new AdminError(422, "본문 이미지마다 대체 텍스트를 작성해 주세요.");
    if (existing?.images.has(url)) {
      retained.add(url);
      return;
    }
    if (!url.startsWith(prefix) || !imageName.test(url.slice(prefix.length))) {
      throw new AdminError(422, "본문 이미지에는 이 글의 첨부 기능으로 추가한 파일을 사용해 주세요.");
    }
    names.add(url.slice(prefix.length));
  }
  visit(ast, "image", (node) => validateImage(node.url, node.alt));
  visit(ast, "imageReference", (node) => validateImage(definitions.get(node.identifier) ?? "", node.alt));
  const html: string[] = [];
  visit(ast, "html", node => { html.push(node.value); });
  if (JSON.stringify(html) !== JSON.stringify(existing?.html ?? [])) {
    throw new AdminError(422, original
      ? "원문의 HTML 블록은 그대로 유지해 주세요. 새 내용은 Markdown으로 작성할 수 있습니다."
      : "본문의 HTML 태그를 Markdown 문법으로 바꿔 주세요.");
  }
  if (names.size + retained.size > 12) throw new AdminError(422, "글 하나에 이미지를 최대 12개까지 넣을 수 있습니다.");

  const frontmatter = stringify(original ? {
    ...original.fields,
    title: draft.title, date: draft.date, type: draft.type, tags: draft.tags, summary: draft.summary,
    updated: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date()),
    ...(postPaths(original.target).length === 1 ? { adminEdited: true } : {}),
  } : {
    title: draft.title, date: draft.date, type: draft.type, project: "yonghyun-blog",
    tags: draft.tags, summary: draft.summary, draft: false,
    canonicalProjectPath: "docs/blog/" + draft.id + ".md",
  });
  return {
    markdown: "---\n" + frontmatter + "---\n\n" + draft.body.trim() + "\n",
    images: [...names],
  };
}
