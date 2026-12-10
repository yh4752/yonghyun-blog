import type { Crepe } from "@milkdown/crepe";
import type { Draft, DraftSummary, StoredDraft } from "./drafts";
import type { Publication } from "./publish";
import { adminPath } from "./locations";

type DraftPage = { drafts: DraftSummary[]; hasMore: boolean };
type Mode = "edit" | "source" | "preview";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/admin/api/" + path, { ...init, credentials: "same-origin" });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error ?? "요청을 처리하지 못했습니다. 다시 시도해 주세요.");
  }
  return response.json();
}

function post<T>(path: string, payload: unknown) {
  return api<T>(path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
}

function today() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date());
}

function ask(dialog: HTMLDialogElement, value: string) {
  return new Promise<boolean>((resolve) => {
    dialog.returnValue = "";
    dialog.addEventListener("close", () => resolve(dialog.returnValue === value), { once: true });
    dialog.showModal();
  });
}

export function initStudio(root: HTMLElement) {
  const element = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const all = <T extends HTMLElement>(selector: string) => Array.from(root.querySelectorAll<T>(selector));
  const dashboard = element("[data-dashboard]");
  const composer = element("[data-composer]");
  const form = element<HTMLFormElement>("#blog-draft");
  const title = element<HTMLInputElement>("[name=title]");
  const date = element<HTMLInputElement>("[name=date]");
  const summary = element<HTMLTextAreaElement>("[name=summary]");
  const type = element<HTMLSelectElement>("[name=type]");
  const source = element<HTMLTextAreaElement>("[name=body]");
  const editorRoot = element("[data-editor]");
  const tagInputs = all<HTMLInputElement>("[name=tags]");
  const status = element("[data-status]");
  const panel = element("[data-publication]");
  const pullLink = element<HTMLAnchorElement>("[data-pull]");
  const picker = element<HTMLInputElement>("[data-image]");
  const saveButton = element<HTMLButtonElement>("[data-save]");
  const publishButton = element<HTMLButtonElement>("[data-publish]");
  const mergeButton = element<HTMLButtonElement>("[data-merge]");
  const attachButton = element<HTMLButtonElement>("[data-pick-image]");
  const refreshButton = element<HTMLButtonElement>("[data-refresh]");
  const logoutButton = element<HTMLButtonElement>("[data-logout]");
  const newButton = element<HTMLButtonElement>("[data-new]");
  const dashboardHeading = element("[data-dashboard-heading]");
  const composerHeading = element("[data-composer-heading]");
  const editorActions = element("[data-editor-actions]");

  let editor: Crepe | undefined;
  let editorFailed = false;
  let mode: Mode = "edit";
  let saved: StoredDraft | undefined;
  let baseline = "";
  let busy = false;
  let page = 1;
  let publication: Publication = { stage: "draft" };
  const publishedRows = all("[data-public-row]");

  function announce(message: string, error = false) {
    status.textContent = message;
    status.toggleAttribute("data-error", error);
  }

  function setButtons() {
    const submitted = publication.stage !== "draft";
    saveButton.disabled = busy || submitted;
    publishButton.disabled = busy || submitted;
    attachButton.disabled = busy || submitted || mode === "preview";
    refreshButton.disabled = busy;
    mergeButton.disabled = busy;
    logoutButton.disabled = busy;
    publishButton.hidden = submitted;
    for (const control of [title, date, summary, type, ...tagInputs]) control.disabled = submitted;
    source.readOnly = submitted;
    editor?.setReadonly(submitted || mode !== "edit");
  }

  async function run<T>(action: () => Promise<T>): Promise<T> {
    if (busy) throw new Error("처리 중인 작업이 끝난 뒤 다시 시도해 주세요.");
    busy = true;
    setButtons();
    try {
      return await action();
    } finally {
      busy = false;
      setButtons();
    }
  }

  function showError(error: unknown) {
    const message = error instanceof Error ? error.message : "다시 시도해 주세요.";
    if (composer.hidden) element("[data-list-info]").textContent = message;
    else announce(message, true);
  }

  function readBody() {
    return mode === "source" || !editor ? source.value : editor.getMarkdown();
  }

  function readForm(): Draft {
    return {
      title: title.value, date: date.value, summary: summary.value, type: type.value as Draft["type"],
      tags: tagInputs.filter((input) => input.checked).map((input) => input.value), body: readBody(),
    };
  }

  function hasChanges() {
    return !composer.hidden && JSON.stringify(readForm()) !== baseline && publication.stage === "draft";
  }

  function setAddress(id?: string) {
    window.history.replaceState(null, "", adminPath(id));
  }

  async function readList() {
    const list = element<HTMLUListElement>("[data-drafts-list]");
    const info = element("[data-list-info]");
    const next = element<HTMLButtonElement>("[data-next]");
    const previous = element<HTMLButtonElement>("[data-prev]");
    const retry = element<HTMLButtonElement>("[data-reload]");
    info.textContent = "글을 불러오는 중입니다.";
    list.replaceChildren();
    next.hidden = previous.hidden = retry.hidden = true;
    try {
      const result = await api<DraftPage>("drafts?page=" + page);
      info.textContent = result.drafts.length ? "" : "저장된 초안이 없습니다.";
      for (const draft of result.drafts) {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "studio-list-title";
        button.textContent = draft.title || "제목 없는 글";
        button.addEventListener("click", () => void open(draft.id).catch(showError));
        const meta = document.createElement("span");
        meta.className = "studio-list-meta";
        const deployed = publishedRows.some((row) => row.querySelector("a")?.getAttribute("href") === "/blog/yonghyun-blog/" + draft.id);
        meta.textContent = draft.date + " · " + (deployed ? "발행됨" : draft.type);
        item.append(button, meta);
        list.append(item);
      }
      previous.hidden = page === 1;
      next.hidden = !result.hasMore;
    } catch (error) {
      info.textContent = error instanceof Error ? error.message : "글을 불러오지 못했습니다.";
      retry.hidden = false;
    }
  }

  async function initializeEditor() {
    if (editor || editorFailed) return;
    try {
      const [{ Crepe }] = await Promise.all([
        import("@milkdown/crepe"), import("@milkdown/crepe/theme/common/style.css"), import("@milkdown/crepe/theme/frame.css"),
      ]);
      const instance = new Crepe({
        root: editorRoot,
        defaultValue: source.value,
        preserveSource: true,
        features: { [Crepe.Feature.Latex]: false, [Crepe.Feature.TopBar]: true },
        featureConfigs: {
          [Crepe.Feature.Placeholder]: { text: "본문을 작성하세요." },
          [Crepe.Feature.ImageBlock]: {
            onUpload: async (file) => {
              try {
                return await run(() => upload(file));
              } catch (error) {
                showError(error);
                throw error;
              }
            },
            proxyDomURL: (path) => {
              const prefix = "./assets/" + saved?.id + "/";
              return saved && path.startsWith(prefix) && /^[a-f0-9]{32}\.(?:png|jpg|webp)$/.test(path.slice(prefix.length))
                ? "/admin/" + path.slice(2) : "";
            },
            inlineUploadButton: "이미지 첨부",
            blockUploadButton: "이미지 첨부",
            blockCaptionPlaceholderText: "대체 텍스트를 입력하세요",
          },
        },
      });
      await instance.create();
      editor = instance;
      editorRoot.querySelector("[contenteditable]")?.setAttribute("aria-label", "글 본문");
    } catch {
      editorFailed = true;
      announce("시각 편집기를 불러오지 못해 Markdown 편집으로 전환했습니다.", true);
    }
  }

  async function displayMode(next: Mode) {
    const body = readBody();
    source.value = body;
    if (next !== "source") {
      await initializeEditor();
      editor?.setMarkdown(body, { origin: "host" });
    }
    mode = editor ? next : "source";
    editorRoot.hidden = mode === "source";
    source.hidden = mode !== "source";
    for (const button of all<HTMLButtonElement>("[data-mode]")) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
      button.disabled = editorFailed && button.dataset.mode !== "source";
    }
    setButtons();
  }

  function displayPublication() {
    const message: Record<Publication["stage"], string> = {
      draft: "",
      checking: "발행 PR의 CI 검증을 기다리고 있습니다.",
      failed: "CI가 통과하지 못했습니다. GitHub PR에서 실패한 검사를 확인하세요.",
      ready: "CI 검증을 통과했습니다. 병합하면 Vercel 배포가 시작됩니다.",
      merged: "PR이 병합되었습니다. 공개 블로그에 반영되기까지 시간이 걸릴 수 있습니다.",
      closed: "발행 PR이 닫혔습니다. GitHub에서 요청을 확인하세요.",
    };
    panel.hidden = publication.stage === "draft";
    element("[data-publication-text]").textContent = message[publication.stage];
    pullLink.hidden = !publication.url;
    if (publication.url) pullLink.href = publication.url;
    mergeButton.hidden = publication.stage !== "ready";
    setButtons();
  }

  async function refreshPublication() {
    if (!saved) return;
    publication = await api<Publication>("publication?id=" + encodeURIComponent(saved.id));
    displayPublication();
  }

  function showComposer(show: boolean) {
    dashboard.hidden = show;
    dashboardHeading.hidden = show;
    newButton.hidden = show;
    composer.hidden = !show;
    composerHeading.hidden = !show;
    editorActions.hidden = !show;
  }

  async function open(id?: string) {
    await run(async () => {
      element("[data-list-info]").textContent = id ? "초안을 여는 중입니다." : "";
      saved = id ? await api<StoredDraft>("drafts?id=" + encodeURIComponent(id)) : undefined;
      publication = { stage: "draft" };
      showComposer(true);
      mode = "source";
      title.value = saved?.title ?? "";
      date.value = saved?.date ?? today();
      summary.value = saved?.summary ?? "";
      type.value = saved?.type ?? "dev-log";
      source.value = saved?.body ?? "";
      for (const input of tagInputs) input.checked = saved?.tags.includes(input.value) ?? false;
      element("[data-composer-title]").textContent = id ? "글 편집" : "새 글";
      announce("");
      displayPublication();
      setAddress(id);
      await displayMode("edit");
      baseline = JSON.stringify(readForm());
      title.focus();
      await refreshPublication();
    });
  }

  async function save() {
    const draft = readForm();
    const current = await post<StoredDraft>("drafts", { id: saved?.id, revision: saved?.revision, draft });
    saved = current;
    baseline = JSON.stringify(draft);
    setAddress(current.id);
    return current;
  }

  async function upload(file: File) {
    if (file.size > 2 * 1024 * 1024) throw new Error("2MB 이하의 이미지를 선택해 주세요.");
    const draft = saved ?? await save();
    announce("이미지를 올리는 중입니다.");
    const result = await api<{ path: string }>("images?id=" + encodeURIComponent(draft.id), { method: "POST", body: file });
    announce("이미지가 첨부되었습니다. 대체 텍스트를 확인한 뒤 글을 저장해 주세요.");
    return result.path;
  }

  newButton.addEventListener("click", () => void open().catch(showError));
  element("[data-back]").addEventListener("click", () => {
    if (busy || (hasChanges() && !window.confirm("저장하지 않은 변경 사항이 있습니다. 글 목록으로 돌아갈까요?"))) return;
    showComposer(false);
    newButton.focus();
    setAddress();
    void readList();
  });
  element("[data-prev]").addEventListener("click", () => { page -= 1; void readList(); });
  element("[data-next]").addEventListener("click", () => { page += 1; void readList(); });
  element("[data-reload]").addEventListener("click", () => void readList());
  for (const button of all<HTMLButtonElement>("[data-view]")) {
    button.addEventListener("click", () => {
      for (const tab of all("[data-view]")) tab.setAttribute("aria-pressed", String(tab === button));
      for (const region of all("[data-panel]")) region.hidden = region.dataset.panel !== button.dataset.view;
    });
  }

  element<HTMLInputElement>("[data-public-search]").addEventListener("input", (event) => {
    const term = (event.currentTarget as HTMLInputElement).value.trim().toLowerCase();
    for (const row of publishedRows) row.hidden = !row.textContent?.toLowerCase().includes(term);
    element("[data-public-empty]").hidden = publishedRows.some((row) => !row.hidden);
  });
  const tags = all("[data-tag]");
  element<HTMLInputElement>("[data-tag-search]").addEventListener("input", (event) => {
    const term = (event.currentTarget as HTMLInputElement).value.trim().toLowerCase();
    for (const tag of tags) tag.hidden = !tag.textContent?.toLowerCase().includes(term);
  });

  for (const button of all<HTMLButtonElement>("[data-mode]")) {
    button.addEventListener("click", () => {
      if (!busy) void displayMode(button.dataset.mode as Mode).catch(showError);
    });
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (publication.stage !== "draft") return;
    void run(async () => { announce("초안을 저장하는 중입니다."); await save(); announce("비공개 초안을 저장했습니다."); }).catch(showError);
  });

  attachButton.addEventListener("click", () => picker.click());
  const altDialog = element<HTMLDialogElement>("[data-alt-dialog]");
  const altInput = element<HTMLInputElement>("[data-alt]");
  const attachConfirm = element<HTMLButtonElement>("[data-attach]");
  altInput.addEventListener("input", () => { attachConfirm.disabled = !altInput.value.trim(); });
  picker.addEventListener("change", async () => {
    const file = picker.files?.[0];
    picker.value = "";
    if (!file) return;
    altInput.value = "";
    attachConfirm.disabled = true;
    if (!await ask(altDialog, "attach")) return;
    const alt = altInput.value.trim().replace(/[\\[\]]/g, "\\$&");
    void run(async () => {
      const path = await upload(file);
      const markdown = "![" + alt + "](" + path + ")";
      if (mode === "source") {
        source.setRangeText("\n\n" + markdown + "\n", source.selectionStart, source.selectionEnd, "end");
        source.focus();
      } else {
        editor?.setMarkdown(readBody().trimEnd() + "\n\n" + markdown + "\n", { origin: "host" });
      }
    }).catch(showError);
  });

  publishButton.addEventListener("click", async () => {
    if (!await ask(element<HTMLDialogElement>("[data-confirm]"), "publish")) return;
    void run(async () => {
      announce("발행용 검증을 시작하는 중입니다.");
      const draft = await save();
      publication = await post<Publication>("publication", { action: "publish", id: draft.id, revision: draft.revision });
      announce("");
      displayPublication();
    }).catch(showError);
  });
  refreshButton.addEventListener("click", () => void run(refreshPublication).then(() => announce("발행 상태를 확인했습니다.")).catch(showError));
  mergeButton.addEventListener("click", () => {
    const id = saved?.id;
    const head = publication.head;
    if (!id || !head) return;
    void run(async () => {
      publication = await post<Publication>("publication", { action: "merge", id, head });
      announce("");
      displayPublication();
    }).catch(showError);
  });

  logoutButton.addEventListener("click", () => {
    if (hasChanges() && !window.confirm("저장하지 않은 변경 사항이 있습니다. 로그아웃할까요?")) return;
    void run(async () => {
      await post("logout", {});
      baseline = JSON.stringify(readForm());
      window.location.replace("/admin/");
    }).catch(showError);
  });

  window.addEventListener("beforeunload", (event) => {
    if (hasChanges()) event.preventDefault();
  });

  const requested = new URLSearchParams(window.location.search).get("draft");
  if (requested) void open(requested).catch(showError);
  else void readList();
}
