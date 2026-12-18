export const postTypes = [
  "dev-log",
  "deep-dive",
  "debugging",
  "architecture",
  "performance",
  "research",
] as const;

export type PostType = (typeof postTypes)[number];

export type PostTypePage = {
  type: PostType;
  path: `/blog/${string}`;
  title: string;
  description: string;
  eyebrow: string;
  heading: string;
  summary: string;
};

export const postTypePages = [
  {
    type: "dev-log",
    path: "/blog/dev-log",
    title: "개발 로그",
    description: "매일의 구현 흐름과 다음 단계를 정리한 개발 로그",
    eyebrow: "Development Log",
    heading: "개발 로그",
    summary: "하루 단위로 무엇을 만들었고 어떤 판단을 남겼는지 정리합니다.",
  },
  {
    type: "deep-dive",
    path: "/blog/deep-dive",
    title: "기술 딥다이브",
    description: "스택 선택과 설계 판단을 깊게 정리한 글",
    eyebrow: "Deep Dive Archive",
    heading: "기술 딥다이브",
    summary: "왜 그 스택과 모델을 선택했는지, 무엇을 검증했는지 기록합니다.",
  },
  {
    type: "debugging",
    path: "/blog/debugging",
    title: "디버깅",
    description: "오류를 재현하고 원인을 찾은 기록",
    eyebrow: "Debugging",
    heading: "디버깅",
    summary: "문제를 재현하고 원인을 좁혀 수정한 과정을 모았습니다.",
  },
  {
    type: "architecture",
    path: "/blog/architecture",
    title: "아키텍처",
    description: "시스템 구조와 설계 결정에 관한 글",
    eyebrow: "Architecture",
    heading: "아키텍처",
    summary: "서비스와 데이터의 경계를 어디에 두고 왜 그렇게 나눴는지 기록합니다.",
  },
  {
    type: "performance",
    path: "/blog/performance",
    title: "성능",
    description: "성능을 측정하고 병목을 개선한 기록",
    eyebrow: "Performance",
    heading: "성능",
    summary: "어떤 조건에서 성능을 측정했고 무엇을 바꿨는지 정리합니다.",
  },
  {
    type: "research",
    path: "/blog/research",
    title: "연구",
    description: "연구와 실험 결과를 해석한 글",
    eyebrow: "Research",
    heading: "연구",
    summary: "실험에서 확인한 결과와 그 해석의 한계를 기록합니다.",
  },
] as const satisfies readonly PostTypePage[];
