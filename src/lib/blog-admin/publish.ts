import { AdminError, type AdminSettings } from "./auth";
import { draftBytes, draftPath, getDraft, publishableFiles, readDraft, readImage } from "./drafts";
import { editId, postPaths, publishedSource, type PostKey } from "./published";
import { getRepository, type GitHubRepository, type GitTreeEntry } from "./github";
import { cloudTranslator, translatePost, translationLocales } from "../post-translations.mjs";

type Pull = {
  number: number;
  state: "open" | "closed";
  merged_at: string | null;
  head: { sha: string; ref: string; repo: { full_name: string } | null };
  base: { ref: string };
};

type Check = {
  head_sha: string;
  name: string;
  conclusion: string | null;
  app: { slug: string } | null;
};

type Stage = "draft" | "checking" | "failed" | "ready" | "merged" | "closed";
export type Publication = { stage: Stage; url?: string; head?: string };

function branchFor(id: string) {
  return "blog-admin/" + id;
}

async function publicHead(repo: GitHubRepository, branch: string) {
  const base = await repo.branch(branch);
  if (!base) throw new AdminError(503, "공개 블로그 저장소의 기본 브랜치를 찾을 수 없습니다.");
  return base.object.sha;
}

export async function openRevision(settings: AdminSettings, key: PostKey) {
  const [{ repo: privateRepo }, { repo, info }] = await Promise.all([
    getRepository(settings, "draft"), getRepository(settings, "public"),
  ]);
  const original = await publishedSource(repo, key, await publicHead(repo, info.default_branch));
  const draft = readDraft({ ...original.fields, body: original.body });
  let id = editId(original);
  // A PR that was closed without merging must not lock this public version forever.
  while (true) {
    const previous = await getDraft(privateRepo, id).catch(error => {
      if (error instanceof AdminError && error.status === 404) return null;
      throw error;
    });
    if (!previous) {
      try {
        const content = { ...draft, target: original.target };
        const revision = await privateRepo.save(draftPath(id), draftBytes(content), "Start post revision " + id);
        return { ...content, id, revision };
      } catch (error) {
        // Another tab may have created the same revision after the read.
        if (!(error instanceof AdminError && error.status === 409)) throw error;
        const concurrent = await getDraft(privateRepo, id);
        if (concurrent.target?.sha === original.target.sha && concurrent.target.project === key.project
          && concurrent.target.file === key.file) return concurrent;
        throw error;
      }
    }
    if (previous.target?.sha !== original.target.sha || previous.target.project !== key.project || previous.target.file !== key.file) {
      throw new AdminError(409, "기존 수정본의 대상이 다릅니다. 초안 목록을 확인해 주세요.");
    }
    const pull = await findPull(repo, info.owner.login, info.default_branch, id);
    if (pull?.state !== "closed") return previous;
    id = editId(original, pull.number);
  }
}

async function findPull(repo: GitHubRepository, owner: string, base: string, id: string) {
  const branch = branchFor(id);
  const params = new URLSearchParams({ state: "all", head: owner + ":" + branch, base, per_page: "10" });
  const pulls = await repo.request<Pull[]>("/pulls?" + params);
  return pulls.find((pull) => pull.head.repo?.full_name.toLowerCase() === repo.name.toLowerCase()
    && pull.head.ref === branch && pull.base.ref === base);
}

async function describe(repo: GitHubRepository, pull?: Pull): Promise<Publication> {
  if (!pull) return { stage: "draft" };
  const url = "https://github.com/" + repo.name + "/pull/" + pull.number;
  if (pull.merged_at) return { stage: "merged", url };
  if (pull.state === "closed") return { stage: "closed", url };

  const { check_runs } = await repo.request<{ check_runs: Check[] }>("/commits/" + pull.head.sha + "/check-runs?filter=latest&per_page=100");
  const ci = check_runs.find((check) => check.name === "Node 22.x checks" && check.app?.slug === "github-actions"
    && check.head_sha === pull.head.sha);
  const stage = !ci?.conclusion ? "checking" : ci.conclusion === "success" ? "ready" : "failed";
  return { stage, url, head: pull.head.sha };
}

export async function publicationStatus(settings: AdminSettings, id: string) {
  const { repo, info } = await getRepository(settings, "public");
  return describe(repo, await findPull(repo, info.owner.login, info.default_branch, id));
}

export async function requestPublication(settings: AdminSettings, id: string, revision: string) {
  const [{ repo: privateRepo }, { repo, info }] = await Promise.all([
    getRepository(settings, "draft"), getRepository(settings, "public"),
  ]);
  const draft = await getDraft(privateRepo, id);
  if (draft.revision !== revision) throw new AdminError(409, "저장된 초안이 변경되었습니다. 다시 열어 주세요.");
  const existing = await findPull(repo, info.owner.login, info.default_branch, id);
  if (existing) return describe(repo, existing);

  const base = await publicHead(repo, info.default_branch);
  const original = draft.target ? await publishedSource(repo, draft.target, base, draft.target.sha) : undefined;
  const { markdown, images } = publishableFiles(draft, original);
  const attachments = await Promise.all(images.map(async (name) => {
    try {
      return { name, bytes: (await readImage(privateRepo, id, name)).bytes };
    } catch (error) {
      if (error instanceof AdminError && error.status === 404) {
        throw new AdminError(422, "본문의 첨부 이미지가 없습니다. 이미지를 다시 첨부해 주세요.");
      }
      throw error;
    }
  }));

  const branch = branchFor(id);
  const key = draft.target ?? { project: "yonghyun-blog", file: id };
  const paths = postPaths(key);
  const message = "Publish blog draft " + id + "\n\nDraft revision: " + revision;
  let prepared = await repo.branch(branch);
  if (!prepared) {
    if (!draft.target) {
      for (const { post } of paths) {
        if (await repo.file(post, base)) throw new AdminError(409, "이 경로에 발행된 글이 이미 있습니다.");
      }
    }
    const parent = await repo.commit(base);
    const entries: GitTreeEntry[] = paths.map(({ post }) => ({
      path: post, mode: "100644", type: "blob", content: markdown,
    }));
    const apiKey = process.env.BLOG_TRANSLATION_API_KEY;
    if (!apiKey) throw new AdminError(503, "서버에 글 번역 설정이 필요합니다. 초안은 저장되어 있습니다.");
    const translate = cloudTranslator(apiKey);
    try {
      const localized = await Promise.all(translationLocales.map(async (locale): Promise<GitTreeEntry> => ({
        path: `src/content/blog-translations/${locale}/${key.project}/${key.file}.md`,
        mode: "100644", type: "blob", content: await translatePost(markdown, key.project, locale, translate),
      })));
      entries.push(...localized);
    } catch {
      throw new AdminError(502, "영어 또는 일본어 번역을 완료하지 못했습니다. 초안에서 발행을 다시 요청해 주세요.");
    }
    const uploaded = await Promise.all(attachments.map(async ({ name, bytes }) => ({
      name, sha: (await repo.blob(bytes)).sha,
    })));
    for (const { name, sha } of uploaded) {
      for (const { image } of paths) entries.push({ path: image(name), mode: "100644", type: "blob", sha });
    }
    const commit = await repo.commitFiles(parent, entries, message);
    await repo.createBranch(branch, commit.sha);
    prepared = await repo.branch(branch);
  }
  if (!prepared || (await repo.commit(prepared.object.sha)).message !== message) {
    throw new AdminError(409, "이 글의 다른 버전으로 발행 작업이 시작되었습니다. 기존 요청을 확인해 주세요.");
  }

  try {
    const pull = await repo.request<Pull>("/pulls", {
      method: "POST", body: { title: (draft.target ? "Update: " : "Publish: ") + draft.title, head: branch, base: info.default_branch,
        body: "Review the Korean source and its English and Japanese translations.\n\nPost: " + paths.at(-1)!.post },
    });
    return describe(repo, pull);
  } catch (error) {
    const pull = await findPull(repo, info.owner.login, info.default_branch, id);
    if (pull) return describe(repo, pull);
    throw error;
  }
}

export async function mergePublication(settings: AdminSettings, id: string, expectedHead: string) {
  const { repo, info } = await getRepository(settings, "public");
  const pull = await findPull(repo, info.owner.login, info.default_branch, id);
  if (!pull) throw new AdminError(404, "발행 요청을 찾을 수 없습니다.");
  const publication = await describe(repo, pull);
  if (publication.stage === "merged") return publication;
  if (publication.stage !== "ready" || pull.head.sha !== expectedHead) {
    throw new AdminError(409, "현재 PR의 CI가 통과해야 병합할 수 있습니다. 상태를 새로고침해 주세요.");
  }
  const actual = await repo.commit(expectedHead);
  const { repo: privateRepo } = await getRepository(settings, "draft");
  const draft = await getDraft(privateRepo, id);
  if (actual.message !== "Publish blog draft " + id + "\n\nDraft revision: " + draft.revision) {
    throw new AdminError(409, "발행 브랜치가 변경되었습니다. GitHub에서 PR을 확인해 주세요.");
  }
  if (draft.target) {
    await publishedSource(repo, draft.target, await publicHead(repo, info.default_branch), draft.target.sha);
  }
  try {
    const result = await repo.request<{ merged: boolean }>("/pulls/" + pull.number + "/merge", {
      method: "PUT", body: { sha: expectedHead },
    });
    if (result.merged) return { stage: "merged", url: publication.url } satisfies Publication;
  } catch {
    const current = await findPull(repo, info.owner.login, info.default_branch, id);
    if (current?.merged_at) return describe(repo, current);
  }
  throw new AdminError(409, "GitHub에서 병합할 수 없습니다. PR에서 충돌이나 브랜치 규칙을 확인해 주세요.");
}
