import { getLocale, locales, localPath } from "./locales.mjs";
import extraEn from "./locales/en.json";
import extraJa from "./locales/ja.json";

export type Locale = (typeof locales)[number];
export { getLocale, localPath, locales };

const common = {
  ko: {
    home: "홈", projects: "프로젝트", blog: "블로그", about: "소개",
    mainMenu: "주요 메뉴", language: "언어", skip: "본문으로 이동", theme: "테마 전환",
    lightTheme: "라이트 모드로 전환", darkTheme: "다크 모드로 전환",
    siteDescription: "설계 판단, 기술 선택, 디버깅, 검색/RAG 개발 과정을 기록하는 포트폴리오 기술 블로그",
    footer: "엔지니어링 기록과 프로젝트 포트폴리오.",
    search: "검색", searchPosts: "글 검색", closeSearch: "검색 닫기", close: "닫기",
    searchPlaceholder: "제목이나 본문에서 검색", searchResults: "검색 결과",
    searchEmpty: "일치하는 글이 없습니다. 다른 검색어를 입력해 보세요.",
    searchSome: "검색 결과 {total}개 중 {shown}개", searchCount: "검색 결과 {shown}개",
    searchMore: "다음 {count}개 더 보기 ↓", loading: "불러오는 중…", retry: "다시 시도",
    resultError: "결과를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
    searchError: "검색을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.", searching: "검색 중…",
    tags: "태그", toc: "목차", emptyToc: "섹션 목차가 없습니다.", related: "관련 글",
    copy: "링크 복사", copied: "복사 완료", copyError: "주소창에서 링크를 복사해 주세요.",
    postNav: "이전 다음 글", previousPost: "← 이전 글", nextPost: "다음 글 →",
    empty: "아직 공개된 글이 없습니다.", emptyProject: "{name} 프로젝트에 공개된 글이 아직 없습니다.",
    emptyProjectHint: "새 글이 동기화되면 이곳에 최신순으로 표시됩니다.",
    first: "처음", previous: "이전", next: "다음", last: "마지막", pagination: "페이지 이동",
    comments: "댓글", postTypes: "글 유형", all: "전체", writing: "글 아카이브",
    blogDescription: "공개된 개발 로그와 기술 딥다이브 글",
    blogIntro: "개발하면서 남긴 기록과 깊게 파고든 기술적 판단을 모았습니다.",
    projectArchive: "프로젝트 아카이브", projectDescription: "프로젝트 포트폴리오",
    projectIntro: "각 프로젝트의 목표, 기술 스택, 개발 기록을 한 곳에서 확인할 수 있게 정리합니다.",
    projectList: "← 프로젝트 목록", repository: "GitHub 저장소 ↗", demo: "데모 열기 ↗",
    active: "진행 중", paused: "보류", complete: "완료", notFound: "페이지를 찾을 수 없습니다.",
    goBlog: "블로그로 이동", admin: "블로그 관리", adminSignIn: "로그인 후 블로그 관리", manage: "관리",
    translated: "", original: "",
  },
  en: {
    home: "Home", projects: "Projects", blog: "Blog", about: "About",
    mainMenu: "Main navigation", language: "Language", skip: "Skip to content", theme: "Switch theme",
    lightTheme: "Switch to light mode", darkTheme: "Switch to dark mode",
    siteDescription: "An engineering portfolio on design decisions, debugging, search, and RAG.",
    footer: "Engineering notes and project portfolio.",
    search: "Search", searchPosts: "Search posts", closeSearch: "Close search", close: "Close",
    searchPlaceholder: "Search titles and articles", searchResults: "Search results",
    searchEmpty: "No matching posts. Try another search.",
    searchSome: "Showing {shown} of {total} results", searchCount: "{shown} results",
    searchMore: "Show {count} more ↓", loading: "Loading…", retry: "Try again",
    resultError: "Couldn't load the results. Try again in a moment.",
    searchError: "Couldn't load search. Try again in a moment.", searching: "Searching…",
    tags: "Tags", toc: "Contents", emptyToc: "This post has no sections.", related: "Related posts",
    copy: "Copy link", copied: "Link copied", copyError: "Copy the link from the address bar.",
    postNav: "Previous and next posts", previousPost: "← Previous post", nextPost: "Next post →",
    empty: "No published posts yet.", emptyProject: "There are no published posts for {name} yet.",
    emptyProjectHint: "New posts will appear here in reverse chronological order.",
    first: "First", previous: "Previous", next: "Next", last: "Last", pagination: "Pagination",
    comments: "Comments", postTypes: "Post types", all: "All", writing: "Writing archive",
    blogDescription: "Published development logs and technical deep dives.",
    blogIntro: "Development logs and in-depth notes on technical decisions.",
    projectArchive: "Project archive", projectDescription: "Project portfolio",
    projectIntro: "Explore each project's goals, technology stack, and development notes.",
    projectList: "← All projects", repository: "GitHub repository ↗", demo: "Open demo ↗",
    active: "In progress", paused: "Paused", complete: "Complete", notFound: "Page not found.",
    goBlog: "Go to the blog", admin: "Blog admin", adminSignIn: "Sign in to Blog Admin", manage: "Admin",
    translated: "Machine-translated from Korean.", original: "Read the original",
  },
  ja: {
    home: "ホーム", projects: "プロジェクト", blog: "ブログ", about: "プロフィール",
    mainMenu: "メインメニュー", language: "言語", skip: "本文へ移動", theme: "テーマを切り替える",
    lightTheme: "ライトモードに切り替える", darkTheme: "ダークモードに切り替える",
    siteDescription: "設計判断、技術選定、デバッグ、検索・RAGの開発過程を記録する技術ブログです。",
    footer: "技術ノートとプロジェクトポートフォリオ。",
    search: "検索", searchPosts: "記事を検索", closeSearch: "検索を閉じる", close: "閉じる",
    searchPlaceholder: "タイトルや本文から検索", searchResults: "検索結果",
    searchEmpty: "該当する記事がありません。別のキーワードで検索してください。",
    searchSome: "{total}件中{shown}件を表示", searchCount: "検索結果 {shown}件",
    searchMore: "さらに{count}件表示 ↓", loading: "読み込み中…", retry: "再試行",
    resultError: "結果を読み込めませんでした。しばらくしてから再試行してください。",
    searchError: "検索を読み込めませんでした。しばらくしてから再試行してください。", searching: "検索中…",
    tags: "タグ", toc: "目次", emptyToc: "この記事に目次はありません。", related: "関連記事",
    copy: "リンクをコピー", copied: "コピーしました", copyError: "アドレスバーからリンクをコピーしてください。",
    postNav: "前後の記事", previousPost: "← 前の記事", nextPost: "次の記事 →",
    empty: "公開済みの記事はまだありません。", emptyProject: "{name}の公開記事はまだありません。",
    emptyProjectHint: "新しい記事はここに新着順で表示されます。",
    first: "最初", previous: "前へ", next: "次へ", last: "最後", pagination: "ページ移動",
    comments: "コメント", postTypes: "記事の種類", all: "すべて", writing: "記事アーカイブ",
    blogDescription: "公開済みの開発ログと技術解説。",
    blogIntro: "開発の記録と技術的な判断の背景をまとめています。",
    projectArchive: "プロジェクトアーカイブ", projectDescription: "プロジェクトポートフォリオ",
    projectIntro: "各プロジェクトの目標、技術スタック、開発記録をまとめています。",
    projectList: "← プロジェクト一覧", repository: "GitHub リポジトリ ↗", demo: "デモを開く ↗",
    active: "進行中", paused: "保留", complete: "完了", notFound: "ページが見つかりません。",
    goBlog: "ブログへ移動", admin: "ブログ管理", adminSignIn: "管理画面にログイン", manage: "管理",
    translated: "韓国語の原文を機械翻訳しています。", original: "原文を読む",
  },
};

const extra: Record<Exclude<Locale, "ko">, Record<string, string>> = { en: extraEn, ja: extraJa };

export function messages(pathname: string) {
  return common[getLocale(pathname)];
}

export function translateLabel(pathname: string, source: string) {
  const locale = getLocale(pathname);
  return locale === "ko" ? source : extra[locale][source] ?? source;
}
