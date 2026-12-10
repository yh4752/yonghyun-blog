import { AdminError, type AdminSettings } from "./auth";
import { getDraft, publishableFiles, readImage } from "./drafts";
import { getRepository, type GitHubRepository, type GitTreeEntry } from "./github";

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

function pathsFor(id: string) {
  return ["docs/blog/", "src/content/blog/yonghyun-blog/"].map((prefix) => ({
    post: prefix + id + ".md",
    image: (name: string) => prefix + "assets/" + id + "/" + name,
  }));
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

  const { markdown, images } = publishableFiles(draft);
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
  const paths = pathsFor(id);
  const message = "Publish blog draft " + id + "\n\nDraft revision: " + revision;
  let prepared = await repo.branch(branch);
  if (!prepared) {
    const base = await repo.branch(info.default_branch);
    if (!base) throw new AdminError(503, "공개 블로그 저장소의 기본 브랜치를 찾을 수 없습니다.");
    for (const { post } of paths) {
      if (await repo.file(post, base.object.sha)) throw new AdminError(409, "이 경로에 발행된 글이 이미 있습니다.");
    }
    const parent = await repo.commit(base.object.sha);
    const entries: GitTreeEntry[] = paths.map(({ post }) => ({
      path: post, mode: "100644", type: "blob", content: markdown,
    }));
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
      method: "POST", body: { title: "Publish: " + draft.title, head: branch, base: info.default_branch,
        body: "Created from the blog admin.\n\nPost: " + id },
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
  if (!actual.message.startsWith("Publish blog draft " + id + "\n\nDraft revision: ")) {
    throw new AdminError(409, "발행 브랜치가 변경되었습니다. GitHub에서 PR을 확인해 주세요.");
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
