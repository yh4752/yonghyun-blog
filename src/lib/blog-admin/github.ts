import { createSign } from "node:crypto";
import { AdminError, type AdminSettings } from "./auth";

type GitHubRequest = { method?: string; body?: unknown; accept?: string };
type RepositoryInfo = { private: boolean; default_branch: string; owner: { login: string } };
type GitFile = { type: "file"; name: string; sha: string; content: string; encoding: string };
type GitEntry = { type: string; name: string; sha: string };
type GitRef = { object: { sha: string } };
type GitCommit = { sha: string; tree: { sha: string }; message: string };
export type GitTreeEntry = { path: string; mode: "100644"; type: "blob"; sha?: string; content?: string };

class GitHubError extends Error {
  constructor(public status: number) {
    super("GitHub API responded with status " + status);
  }
}

export async function githubRequest<T>(token: string, path: string, options: GitHubRequest = {}): Promise<T> {
  const response = await fetch("https://api.github.com" + path, {
    method: options.method ?? "GET",
    headers: {
      Accept: options.accept ?? "application/vnd.github+json",
      Authorization: "Bearer " + token,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new GitHubError(response.status);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

const tokens = new Map<string, { token: string; expires_at: string }>();

async function installationToken(settings: AdminSettings, repo: string, isPrivate: boolean) {
  const cacheKey = [settings.clientId, settings.installationId, repo, isPrivate].join("/");
  const cached = tokens.get(cacheKey);
  if (cached && Date.parse(cached.expires_at) > Date.now() + 60_000) return cached.token;
  const encoded = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const payload = encoded({ alg: "RS256", typ: "JWT" }) + "." +
    encoded({ iss: settings.clientId, iat: now - 60, exp: now + 540 });
  const key = Buffer.from(settings.privateKey, "base64").toString("utf8");
  const signature = createSign("RSA-SHA256").update(payload).sign(key, "base64url");
  const permissions = isPrivate
    ? { contents: "write" }
    : { contents: "write", pull_requests: "write", checks: "read" };
  const token = await githubRequest<{ token: string; expires_at: string }>(payload + "." + signature,
    "/app/installations/" + settings.installationId + "/access_tokens", {
      method: "POST",
      body: { repositories: [repo.split("/")[1]], permissions },
    });
  tokens.set(cacheKey, token);
  return token.token;
}

function encodePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

export class GitHubRepository {
  private url: string;

  constructor(private token: string, public name: string) {
    this.url = "/repos/" + encodePath(name);
  }

  async request<T>(path: string, options?: GitHubRequest): Promise<T> {
    return githubRequest(this.token, this.url + path, options);
  }

  async optional<T>(path: string, options?: GitHubRequest): Promise<T | null> {
    try {
      return await this.request<T>(path, options);
    } catch (error) {
      if (error instanceof GitHubError && error.status === 404) return null;
      throw error;
    }
  }

  info() {
    return this.request<RepositoryInfo>("");
  }

  async file(path: string, ref?: string) {
    const suffix = ref ? "?ref=" + encodeURIComponent(ref) : "";
    const file = await this.optional<GitFile>("/contents/" + encodePath(path) + suffix, { accept: "application/vnd.github.object+json" });
    if (!file) return null;
    if (file.type === "file" && file.encoding === "none" && /^[a-f0-9]{40}$/.test(file.sha)) {
      const blob = await this.request<{ content: string; encoding: string }>("/git/blobs/" + file.sha);
      if (blob.encoding === "base64") return { sha: file.sha, bytes: Buffer.from(blob.content, "base64") };
    }
    if (file.type !== "file" || file.encoding !== "base64") {
      throw new AdminError(422, "저장소에서 지원하지 않는 파일을 읽으려고 했습니다.");
    }
    return { sha: file.sha, bytes: Buffer.from(file.content, "base64") };
  }

  async list(path: string) {
    return await this.optional<GitEntry[]>("/contents/" + encodePath(path)) ?? [];
  }

  async save(path: string, bytes: Buffer, message: string, sha?: string) {
    try {
      const result = await this.request<{ content: { sha: string } }>("/contents/" + encodePath(path), {
        method: "PUT",
        body: { message, content: bytes.toString("base64"), sha },
      });
      return result.content.sha;
    } catch (error) {
      if (error instanceof GitHubError && [409, 422].includes(error.status)) {
        throw new AdminError(409, "저장소 내용이 바뀌었습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.");
      }
      throw error;
    }
  }

  branch(branch: string) {
    return this.optional<GitRef>("/git/ref/heads/" + encodePath(branch));
  }

  commit(sha: string) {
    return this.request<GitCommit>("/git/commits/" + sha);
  }

  async commitFiles(parent: GitCommit, entries: GitTreeEntry[], message: string) {
    const tree = await this.request<{ sha: string }>("/git/trees", {
      method: "POST", body: { base_tree: parent.tree.sha, tree: entries },
    });
    return this.request<GitCommit>("/git/commits", {
      method: "POST", body: { message, tree: tree.sha, parents: [parent.sha] },
    });
  }

  async createBranch(branch: string, sha: string) {
    try {
      await this.request("/git/refs", { method: "POST", body: { ref: "refs/heads/" + branch, sha } });
    } catch (error) {
      if (!(error instanceof GitHubError && [409, 422].includes(error.status)) || !await this.branch(branch)) throw error;
    }
  }

  async advanceBranch(branch: string, sha: string) {
    try {
      await this.request("/git/refs/heads/" + encodePath(branch), { method: "PATCH", body: { sha, force: false } });
    } catch (error) {
      if (error instanceof GitHubError && [409, 422].includes(error.status)) {
        throw new AdminError(409, "초안 저장소의 브랜치가 변경되었거나 업데이트할 수 없습니다.");
      }
      throw error;
    }
  }

  blob(bytes: Buffer) {
    return this.request<{ sha: string }>("/git/blobs", {
      method: "POST", body: { content: bytes.toString("base64"), encoding: "base64" },
    });
  }
}

export async function getRepository(settings: AdminSettings, kind: "draft" | "public") {
  const isPrivate = kind === "draft";
  const name = isPrivate ? settings.draftRepo : settings.publicRepo;
  try {
    const repo = new GitHubRepository(await installationToken(settings, name, isPrivate), name);
    const info = await repo.info();
    if (info.private !== isPrivate) {
      throw new AdminError(503, isPrivate ? "초안 저장소는 GitHub에서 비공개로 설정해야 합니다." : "발행 저장소가 공개 저장소인지 확인해 주세요.");
    }
    return { repo, info };
  } catch (error) {
    if (error instanceof GitHubError && [401, 403, 404, 422].includes(error.status)) {
      throw new AdminError(503, "GitHub App이 지정한 저장소에 설치되어 있는지와 권한 설정을 확인해 주세요.");
    }
    throw error;
  }
}
