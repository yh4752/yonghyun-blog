import type { Crepe } from "@milkdown/crepe";
import type { Draft, DraftSummary, EditorDraft } from "./drafts";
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
  const title = element<HTMLTextAreaElement>("[name=title]");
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
  const homeShortcut = element<HTMLInputElement>("[data-home-shortcut]");
  const logoutButton = element<HTMLButtonElement>("[data-logout]");
  const newButton = element<HTMLButtonElement>("[data-new]");
  const dashboardHeading = element("[data-dashboard-heading]");
  const composerHeading = element("[data-composer-heading]");
  const editorActions = element("[data-editor-actions]");

  const saveState = element("[data-save-state]");
  const settingsButton = element<HTMLButtonElement>("[data-settings]");
  const tagSearch = element<HTMLInputElement>("[data-tag-search]");
  const tags = all("[data-tag]");
  const compact = matchMedia("(max-width: 800px)");
  const modeButtons = all<HTMLButtonElement>("[data-mode]");
  if (/Mac|iPhone|iPad/.test(navigator.platform)) element("[data-save-keys]").textContent = "⌘ S";

  const toolbarNames: Record<string, string> = {
    bold: "굵게", italic: "기울임", strikethrough: "취소선", code: "인라인 코드",
    "bullet-list": "글머리 기호", "ordered-list": "번호 매기기", "task-list": "체크리스트",
    link: "링크", image: "이미지", table: "표", "code-block": "코드 블록", quote: "인용", hr: "구분선",
  };
  let toolbarLabels: string[] = [];
  let editor: Crepe | undefined;
  let editorFailed = false;
  let mode: Mode = "edit";
  let saved: EditorDraft | undefined;
  let baseline = "";
  type Operation = "open" | "save" | "publish" | "other";
  let busy: Operation | undefined;
  let savedAt = "";
  let page = 1;
  let publication: Publication = { stage: "draft" };
  const publishedRows = all("[data-public-row]");
  const editButtons = all<HTMLButtonElement>("[data-edit-post]");
  const editAgain = element<HTMLButtonElement>("[data-edit-again]");
  const originalLink = element<HTMLAnchorElement>("[data-original]");
  let returnToPost: HTMLButtonElement | undefined;

  function publishedButton(draft: DraftSummary) {
    return editButtons.find(button => draft.target
      ? button.dataset.project === draft.target.project && button.dataset.file === draft.target.file
      : button.closest("li")?.querySelector("a")?.getAttribute("href") === "/blog/yonghyun-blog/" + draft.id);
  }

  function announce(message: string, error = false) {
    status.hidden = !message;
    status.textContent = message;
    status.toggleAttribute("data-error", error);
  }

  function setButtons() {
    homeShortcut.disabled = !!busy;
    const submitted = publication.stage !== "draft";
    const locked = submitted || busy === "open" || busy === "publish";
    for (const button of [newButton, saveButton, publishButton, refreshButton, mergeButton,
      logoutButton, element<HTMLButtonElement>("[data-back]")]) button.disabled = !!busy;
    for (const button of [editAgain, ...editButtons]) button.disabled = !!busy;
    for (const button of modeButtons) button.disabled = !!busy || (editorFailed && button.dataset.mode !== "source");
    saveButton.hidden = publishButton.hidden = submitted;
    attachButton.hidden = submitted || mode === "preview";
    attachButton.disabled = !!busy;
    for (const control of [title, date, summary, type]) control.disabled = locked;
    source.readOnly = locked;
    const readonly = locked || mode !== "edit";
    if (editor && editor.readonly !== readonly) {
      editor.setReadonly(readonly);
      if (!readonly) requestAnimationFrame(labelToolbar);
    }
    updateTags(locked);
    updateState();
  }

  async function run<T>(action: () => Promise<T>, operation: Operation = "other"): Promise<T> {
    if (busy) throw new Error("처리 중인 작업이 끝난 뒤 다시 시도해 주세요.");
    busy = operation;
    setButtons();
    try {
      return await action();
    } finally {
      busy = undefined;
      setButtons();
    }
  }

  function showError(error: unknown) {
    const message = error instanceof Error ? error.message : "다시 시도해 주세요.";
    if (composer.hidden && !element("[data-panel=drafts]").hidden) {
      element("[data-list-info]").textContent = message;
      element("[data-reload]").hidden = false;
    } else announce(message, true);
  }

  function readBody() {
    return mode === "source" || !editor ? source.value : editor.getMarkdown();
  }

  function readForm(): Draft {
    const selected = new Set(tagInputs.filter(input => input.checked).map(input => input.value));
    const retained = saved?.tags.filter(tag => selected.delete(tag)) ?? [];
    return {
      title: title.value, date: date.value, summary: summary.value, type: type.value as Draft["type"],
      tags: [...retained, ...selected], body: readBody(),
    };
  }

  function missingFields(draft: Draft) {
    const fields: [string, HTMLElement, boolean][] = [
      ["제목", title, !!draft.title.trim()],
      ["본문", mode === "source" ? source : element("[data-editor] .ProseMirror"), !!draft.body.trim()],
      ["날짜", date, !!draft.date],
      ["요약", summary, !!draft.summary.trim()],
      ["태그", tagSearch, draft.tags.length > 0],
    ];
    return fields.filter(([, , complete]) => !complete);
  }

  function updateState() {
    if (composer.hidden || busy === "open") return;
    const draft = readForm();
    const dirty = JSON.stringify(draft) !== baseline;
    const submitted = publication.stage !== "draft";
    const state = submitted ? "읽기 전용" : busy === "save" ? "저장 중…" : busy === "publish" ? "PR 만드는 중…"
      : dirty ? "저장하지 않은 변경" : saved ? "✓ 저장됨" + savedAt : "새 초안";
    if (state !== saveState.textContent) saveState.textContent = state;
    saveState.toggleAttribute("data-dirty", dirty && !busy && !submitted);
    element("[data-save-label]").textContent = busy === "save" ? "저장 중…" : saved?.target ? "수정본 저장" : "초안 저장";
    element("[data-title-count]").textContent = draft.title.length + " / " + title.maxLength;
    element("[data-body-count]").textContent = "본문 " + draft.body.length.toLocaleString("ko-KR") + "자";
    element("[data-summary-count]").textContent = draft.summary.length + " / " + summary.maxLength;
    element("[data-tag-count]").textContent = draft.tags.length + " / 15";
    const missing = missingFields(draft);
    element("[data-progress]").textContent = missing.length ? "필수 항목 " + (5 - missing.length) + " / 5" : "✓ 필수 항목 완료";
    const translationState = element("[data-translation-state]");
    translationState.hidden = submitted || !saved;
    const before = saved && baseline ? JSON.parse(baseline) as Draft : undefined;
    const textChanged = before && (draft.title.trim() !== before.title.trim()
      || draft.summary.trim() !== before.summary.trim() || draft.body.trim() !== before.body.trim());
    translationState.textContent = saved?.translationsReady && !textChanged
      ? "영어·일본어 번역이 저장되어 있습니다."
      : "발행 전에 이 초안 주소를 Codex에 전달해 영어·일본어 번역을 추가하세요.";
    element("[data-editor-hint]").hidden = submitted || mode === "preview";
    if (mode === "preview") {
      element("[data-preview-meta]").textContent = [type.selectedOptions[0].text, draft.date].filter(Boolean).join(" · ");
      element("[data-preview-title]").textContent = draft.title.trim() || "제목 없는 글";
      element("[data-preview-summary]").textContent = draft.summary.trim();
      element("[data-preview-tags]").textContent = draft.tags.map(tag => "#" + tag).join("  ");
    }
  }

  function hasChanges() {
    return !composer.hidden && busy !== "open" && JSON.stringify(readForm()) !== baseline && publication.stage === "draft";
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
        const deployed = !draft.target && !!publishedButton(draft);
        const label = Array.from(type.options).find(option => option.value === draft.type)?.text;
        const detail = draft.target ? draft.target.project + " · 수정본" : deployed ? "발행됨" : label ?? draft.type;
        meta.textContent = draft.date + " · " + detail;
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

  // Crepe recreates these icon buttons on leaving read-only mode.
  function labelToolbar() {
    all<HTMLButtonElement>(".milkdown-top-bar .top-bar-item").forEach((button, i) => {
      button.title = toolbarLabels[i];
      button.setAttribute("aria-label", button.title);
    });
  }

  // Crepe binds formatting commands to pointerdown only. Forward keyboard clicks.
  editorRoot.addEventListener("click", event => {
    if (event.detail !== 0 || !(event.target instanceof Element)) return;
    const button = event.target.closest(".milkdown-top-bar button");
    if (!button) return;
    if (!button.matches(".top-bar-heading-button")) element("[data-editor] .ProseMirror").focus();
    button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
  });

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
          [Crepe.Feature.TopBar]: {
            buildTopBar(builder) {
              toolbarLabels = builder.build().flatMap(group => group.items
                .filter(item => !item.selector && item.onRun)
                .map(item => toolbarNames[item.key] ?? item.key));
            },
            headingOptions: [
              { label: "본문", level: null },
              ...[1, 2, 3, 4, 5, 6].map(level => ({ label: "제목 " + level, level })),
            ],
          },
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
              if (!saved) return "";
              if (saved.target && /^\/news-search\/[a-zA-Z0-9_-]+\.(?:png|jpg|webp)$/.test(path)) return path;
              const prefix = "./assets/" + (saved.target?.file ?? saved.id) + "/";
              const name = path.slice(prefix.length);
              return path.startsWith(prefix) && /^[a-zA-Z0-9_-]+\.(?:png|jpg|webp)$/.test(name)
                ? "/admin/assets/" + saved.id + "/" + name : "";
            },
            inlineUploadButton: "이미지 첨부",
            blockUploadButton: "이미지 첨부",
            blockCaptionPlaceholderText: "대체 텍스트를 입력하세요",
          },
        },
      });
      instance.on(listener => listener.updated(() => {
        if (editor === instance && mode === "edit") updateState();
      }));
      await instance.create();
      editor = instance;
      labelToolbar();
      editorRoot.querySelector("[contenteditable]")?.setAttribute("aria-label", "글 본문");
    } catch {
      editorFailed = true;
      announce("시각 편집기를 불러오지 못해 Markdown 편집으로 전환했습니다.", true);
    }
  }

  async function displayMode(next: Mode) {
    if (next === "source") source.value = readBody();
    else if (!editor) await initializeEditor();
    else if (mode === "source" && editor.getMarkdown() !== source.value) {
      editor.setMarkdown(source.value, { origin: "host" });
    }
    mode = editor ? next : "source";
    editorRoot.hidden = mode === "source";
    source.hidden = mode !== "source";
    form.toggleAttribute("data-previewing", mode === "preview");
    element("[data-title-row]").hidden = mode === "preview";
    element("[data-preview]").hidden = mode !== "preview";
    for (const button of modeButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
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
    const editing = !!saved?.target;
    const current = saved && publishedButton(saved);
    const href = current?.closest("li")?.querySelector("a")?.href;
    element("[data-composer-title]").textContent = editing ? "공개 글 수정" : saved ? "글 편집" : "새 글";
    publishButton.textContent = editing ? "재발행 요청" : "발행 요청";
    mergeButton.textContent = editing ? "병합하고 재발행" : "병합하고 발행";
    editAgain.hidden = !current || (publication.stage !== "merged" && !(editing && publication.stage === "closed"));
    element("[data-revision]").hidden = !editing;
    if (saved?.target) {
      originalLink.hidden = !href;
      if (href) originalLink.href = href;
      const external = !["yonghyun-blog", "news-search"].includes(saved.target.project);
      element("[data-revision-info]").textContent = publication.stage === "merged"
        ? "수정본을 병합했습니다. 배포가 끝나면 같은 주소에서 확인할 수 있습니다."
        : "저장해도 현재 글은 그대로 유지됩니다. 재발행하면 같은 주소에 반영됩니다."
          + (external ? " 외부 프로젝트 원본은 유지하고 이후 동기화에서 이 글을 제외합니다." : "");
    }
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
    newButton.hidden = logoutButton.hidden = show;
    root.toggleAttribute("data-composing", show);
    announce("");
    composer.hidden = !show;
    composerHeading.hidden = !show;
    editorActions.hidden = !show;
  }

  async function open(id?: string, published?: HTMLButtonElement) {
    await run(async () => {
      if (published) {
        announce("공개 글의 최신 버전과 저장된 수정본을 확인하고 있습니다.");
        const { project, file } = published.dataset;
        saved = await post<EditorDraft>("revisions", { project, file });
        id = saved.id;
        returnToPost = element("[data-panel=published]").hidden ? undefined : published;
      } else {
        returnToPost = undefined;
        element("[data-list-info]").textContent = id ? "초안을 여는 중입니다." : "";
        saved = id ? await api<EditorDraft>("drafts?id=" + encodeURIComponent(id)) : undefined;
      }
      await editor?.destroy();
      editor = undefined;
      editorRoot.replaceChildren();
      savedAt = "";
      publication = { stage: "draft" };
      showComposer(true);
      saveState.textContent = "여는 중…";
      saveState.removeAttribute("data-dirty");
      mode = "source";
      setDetails(false);
      tagSearch.value = "";
      element(".studio-tags").scrollTop = 0;
      filterTags();
      title.value = saved?.title ?? "";
      date.value = saved?.date ?? today();
      summary.value = saved?.summary ?? "";
      type.value = saved?.type ?? "dev-log";
      source.value = saved?.body ?? "";
      for (const input of tagInputs) input.checked = saved?.tags.includes(input.value) ?? false;
      displayPublication();
      setAddress(id);
      const hasHtml = saved?.hasHtml;
      await displayMode(hasHtml ? "source" : "edit");
      if (hasHtml) announce("기존 HTML을 보존하기 위해 Markdown으로 열었습니다. HTML 블록은 유지해 주세요.");
      baseline = JSON.stringify(readForm());
      await refreshPublication();
    }, "open");
    window.scrollTo(0, 0);
    fitTitle();
    (id ? element("[data-back]") : title).focus({ preventScroll: true });
  }

  async function save() {
    const draft = readForm();
    if (saved && JSON.stringify(draft) === baseline) return saved;
    const originalBody = saved && baseline && draft.body === (JSON.parse(baseline) as Draft).body ? saved.body : draft.body;
    const current = await post<EditorDraft>("drafts", {
      id: saved?.id, revision: saved?.revision, draft: { ...draft, body: originalBody },
    });
    saved = current;
    savedAt = " · " + new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
    if (!current.target) element("[data-composer-title]").textContent = "글 편집";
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

  for (const button of editButtons) {
    button.addEventListener("click", async () => {
      button.textContent = "여는 중…";
      try {
        await open(undefined, button);
      } catch (error) {
        showError(error);
        if (composer.hidden) status.scrollIntoView({ block: "center" });
      } finally {
        button.textContent = "수정";
      }
    });
  }
  editAgain.addEventListener("click", () => {
    const button = saved && publishedButton(saved);
    if (button) void open(undefined, button).catch(showError);
  });
  newButton.addEventListener("click", () => void open().catch(showError));
  element("[data-back]").addEventListener("click", () => {
    if (busy || (hasChanges() && !window.confirm("저장하지 않은 변경 사항이 있습니다. 글 목록으로 돌아갈까요?"))) return;
    showComposer(false);
    (returnToPost ?? newButton).focus();
    setAddress();
    void readList();
  });
  element("[data-prev]").addEventListener("click", () => { page -= 1; void readList(); });
  element("[data-next]").addEventListener("click", () => { page += 1; void readList(); });
  element("[data-reload]").addEventListener("click", () => void readList());
  for (const button of all<HTMLButtonElement>("[data-view]")) {
    button.addEventListener("click", () => {
      announce("");
      for (const tab of all("[data-view]")) tab.setAttribute("aria-pressed", String(tab === button));
      for (const region of all("[data-panel]")) region.hidden = region.dataset.panel !== button.dataset.view;
    });
  }

  element<HTMLInputElement>("[data-public-search]").addEventListener("input", (event) => {
    const term = (event.currentTarget as HTMLInputElement).value.trim().toLowerCase();
    for (const row of publishedRows) row.hidden = !row.textContent?.toLowerCase().includes(term);
    element("[data-public-empty]").hidden = publishedRows.some((row) => !row.hidden);
  });

  function filterTags() {
    const term = tagSearch.value.trim().toLowerCase();
    for (const tag of tags) tag.hidden = !tag.textContent?.toLowerCase().includes(term);
    element("[data-tag-info]").textContent = tags.every(tag => tag.hidden) ? "일치하는 태그가 없습니다." : "";
  }

  function updateTags(locked: boolean) {
    const selected = tagInputs.filter(input => input.checked);
    for (const input of tagInputs) input.disabled = locked || (!input.checked && selected.length >= 15);
    const chips = selected.map(input => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.disabled = locked;
      chip.textContent = input.value + (locked ? "" : " ×");
      chip.setAttribute("aria-label", input.value + (locked ? "" : " 태그 해제"));
      chip.addEventListener("click", () => {
        input.checked = false;
        input.dispatchEvent(new Event("change"));
        tagSearch.focus();
      });
      return chip;
    });
    element("[data-selected]").replaceChildren(...chips);
  }

  tagSearch.addEventListener("input", filterTags);
  tagSearch.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.isComposing) event.preventDefault();
  });
  for (const input of tagInputs) input.addEventListener("change", () => {
    updateTags(false);
    updateState();
  });

  function setDetails(open: boolean) {
    form.toggleAttribute("data-settings-open", open);
    settingsButton.setAttribute("aria-expanded", String(open));
    settingsButton.textContent = open ? "본문으로" : "글 정보";
  }

  let documentScroll = 0;
  function toggleDetails() {
    const open = !form.hasAttribute("data-settings-open");
    if (open) documentScroll = window.scrollY;
    setDetails(open);
    window.scrollTo(0, open ? 0 : documentScroll);
    settingsButton.focus({ preventScroll: true });
  }
  settingsButton.addEventListener("click", toggleDetails);
  element("[data-return]").addEventListener("click", toggleDetails);
  compact.addEventListener("change", () => setDetails(false));

  // Keep the formatting toolbar below the sticky save bar, even with a multi-line error.
  new ResizeObserver(([entry]) => {
    form.style.setProperty("--studio-bar-height", entry.target.getBoundingClientRect().height + "px");
  }).observe(element(".studio-heading"));

  // Resize on wrapping, including when the mobile details panel closes.
  function fitTitle() {
    if (!title.clientWidth) return;
    title.style.height = "auto";
    title.style.height = title.scrollHeight + "px";
  }
  let titleWidth = 0;
  new ResizeObserver(() => {
    if (title.clientWidth === titleWidth) return;
    titleWidth = title.clientWidth;
    fitTitle();
  }).observe(title);
  title.addEventListener("input", () => {
    if (title.value.includes("\n")) title.value = title.value.replace(/\n+/g, " ");
    fitTitle();
  });
  title.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    (mode === "source" ? source : element("[data-editor] .ProseMirror")).focus();
  });
  for (const field of [title, summary, date, type, source]) field.addEventListener("input", updateState);
  for (const button of modeButtons) {
    button.addEventListener("click", () => {
      if (busy || button.dataset.mode === mode) return;
      const next = button.dataset.mode as Mode;
      const change = () => displayMode(next);
      void (editor ? change() : run(change)).catch(showError);
    });
  }
  document.addEventListener("keydown", event => {
    if (composer.hidden || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "s" || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (!event.isComposing && !busy && publication.stage === "draft" && !document.querySelector("dialog[open]")) {
      form.requestSubmit(saveButton);
    }
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (busy || publication.stage !== "draft") return;
    if (!date.value) {
      if (compact.matches && !form.hasAttribute("data-settings-open")) toggleDetails();
      if (mode === "preview" && !compact.matches) void displayMode("edit");
      date.focus();
      return announce("저장할 글의 날짜를 입력해 주세요.", true);
    }
    announce("");
    void run(save, "save").catch(showError);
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
    if (file.size > 2 * 1024 * 1024) return announce("2MB 이하의 이미지를 선택해 주세요.", true);
    const thumbnail = element<HTMLImageElement>("[data-thumbnail]");
    thumbnail.src = URL.createObjectURL(file);
    element("[data-file-info]").textContent = file.name + " · " + Math.ceil(file.size / 1024) + " KB";
    const attach = await ask(altDialog, "attach");
    URL.revokeObjectURL(thumbnail.src);
    thumbnail.removeAttribute("src");
    if (!attach) return;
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
    const draft = readForm();
    const missing = missingFields(draft);
    const dialog = element<HTMLDialogElement>("[data-confirm]");
    const incomplete = missing.length > 0;
    const editing = !!saved?.target;
    element("#studio-confirm-title").textContent = incomplete ? "발행 전에 채워 주세요"
      : editing ? "수정본을 재발행할까요?" : "발행을 요청할까요?";
    element("[data-confirm-caption]").textContent = incomplete
      ? missing.map(([name]) => name).join(" · ") : draft.title + " · " + draft.date;
    element("[data-confirm-message]").textContent = incomplete
      ? (draft.date ? "빠진 항목이 있어도 비공개 초안으로 저장할 수 있습니다." : "초안을 저장하려면 날짜를 입력해 주세요.")
      : editing ? "저장된 세 언어와 새 첨부 파일을 공개 GitHub PR에서 검토한 뒤 병합하면 기존 주소에 반영됩니다."
      : "한국어 원문과 저장된 영어·일본어 번역을 첨부 이미지와 함께 공개 GitHub PR에 올립니다. 검증을 통과하면 병합해서 발행할 수 있습니다.";
    element("[value=fix]").hidden = !incomplete;
    element("[value=publish]").hidden = incomplete;
    if (incomplete) {
      if (!await ask(dialog, "fix")) return;
      const field = missing[0][1];
      const details = !!field.closest("[data-details]");
      if (mode === "preview") await displayMode("edit");
      if (field === tagSearch) {
        tagSearch.value = "";
        filterTags();
      }
      if (compact.matches && details !== form.hasAttribute("data-settings-open")) toggleDetails();
      field.focus();
      field.scrollIntoView({ block: "center" });
      return;
    }
    if (!await ask(dialog, "publish")) return;
    void run(async () => {
      announce("초안을 저장하고 세 언어의 발행 준비 상태를 확인합니다.");
      const draft = await save();
      publication = await post<Publication>("publication", { action: "publish", id: draft.id, revision: draft.revision });
      announce("");
      displayPublication();
    }, "publish").catch(showError);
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

  homeShortcut.addEventListener("change", async () => {
    const pinned = homeShortcut.checked;
    announce("");
    try {
      await run(() => post("session", { pinned }));
      announce(pinned ? "홈에 관리 메뉴를 고정했습니다." : "고정을 해제했습니다. 로그인 중에는 관리 메뉴가 보입니다.");
    } catch (error) {
      homeShortcut.checked = !pinned;
      announce(error instanceof Error ? error.message : "메뉴 설정을 저장하지 못했습니다.", true);
    }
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
