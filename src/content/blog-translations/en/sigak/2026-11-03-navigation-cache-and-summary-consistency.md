---
title: Making return navigation faster while preserving completed AI summaries
date: 2026-11-03
type: performance
project: sigak
tags:
  - Frontend
  - Architecture
  - Testing
summary: The list and detailed verified DTO is reused in the tab memory to
  reduce the expectation of screen return. The late GET and big list cache
  replacement have also set a combined order so that the completed text summary
  does not be deleted.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-navigation-cache-and-summary-consistency.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-02-on-demand-ai-summary-budget
translationLocale: en
translationSource: 8c5f5cf380c3e1ae19343f383ba82b75fde87766730d890c8819c9be1e59481a
translationAnchors:
  - 화면-복귀의-대기를-줄이면서-완성된-ai-요약을-지키기
  - 읽고-돌아왔는데-목록을-다시-기다렸다
  - 탭-안에서-짧게-재사용하는-쪽을-택했다
  - 가장-늦게-온-응답이-가장-새로운-정보는-아니다
  - 큰-목록에서는-병합과-제거의-순서도-중요했다
  - 검증
  - 남은-대기와-다시-설명할-질문
---

# Reduce the expectation of screen return and keep the completed AI summary

> Reduce the time of waiting for the same data again, but the newly completed summary has not been deleted by the old response.

## I read and waited for the list again.

In Sigak, you can open the article from the Technical Post List and return home. Even in the list already seen, when the Home is mounted again, we left the data and waited for the full list GET. The article details also showed the loading screen until the title and introduction received from the list were returned.

The list of 2026-10-30 records was 173 bytes, 238,743 bytes. the local GET of the same response was 0.224 seconds but the external identity transmission was 28.430 seconds, and the gzip transmission was 4.795 seconds to 76,571 bytes. Caddy compression was already enabled. There was a reason to change the structure first waiting for the same data again every screen move rather than reactivating the server compression.

This problem also occurs in the list and other services that come with details. In addition to storing data, you need to determine when to show it, when to update it, and how to deal with late response. In Sigak, after opening the details, the AI summary is completed unmotively, so the content of the cacheed article has also changed between requests.

## I have chosen a short reuse in the tab.

| Method | to obtain | to take. |
| --- | --- | --- |
| GET every entry. | Check the server response every time. | Waiting for the return. |
| Keep DTO in memory. | Sign up immediately. | We need to deal with the failure. |
| Browser Permanent Storage or Star Search Library | Restart after reuse or wider cache management. | You need to manage a stored version, disable or new tools. |

This implementation is the second. The last line is an alternative to compare when expanding, and it is not the result of all tools actually introduced and performance compared. The current requirement has begun with a range of recycling of the same list and detailed DTO for a while.

For 60 seconds after storage, it is reused without GET. 60 seconds later, until 5 minutes, it first shows the previous content and waits for renewal. Items over 5 minutes are removed when reading. List is limited to 12 search keys, details are limited to 256 article IDs. This limit is the number of items in the Map, and it is not the byte limit of the entire memory including list layout.

```txt
화면 진입
  ├─ 5분 이내 DTO가 있으면 먼저 표시
  └─ 데이터 요청
       ├─ 60초 이내면 캐시 반환
       └─ 그보다 오래됐으면 GET 공유 → 검증 → 병합 → 저장
```

`articles.ts` The search word is divided into the keys that removed the front-back empty, and during the progress of the same key GET shares one Promise. The empty list is also reused as a normal result. If the update fails, HomePage shows the previous list and the update failure guide together.

The list also fills the detailed cache with the DTO received. This path reused the article data searched. Summary generating POST only sends when the actual detail screen is opened as usual. If there is a stored GPT text summary, it will be displayed directly and the basic metadata will be received as GET. graph context and related article searches will also remain as separate requests.

## The latest answer is not the latest information.

After reuse, the data from different points could enter the same article cache.

```txt
1. 요약이 비어 있는 상세 GET 시작
2. 비동기 요약이 READY가 됨 → 캐시 갱신
3. 1번의 GET이 늦게 완료됨 → 빈 요약 DTO 도착
```

If you save the whole response according to the arrival order, you will delete the completed summary three times. Only a check that cancells the request on the screen or ignores the response of the previous route will not solve this match of public cache.

`summaries.ts` Not empty. `READY/FULL_TEXT` The results will be reflected in the existing detail DTO. after article GET or list GET `mergeReadySummary()` Combine the new DTO with the existing summary. the actual protection conditions are as follows.

```ts
cached?.summary &&
cached.summaryScope === 'FULL_TEXT' &&
article.summaryScope !== 'FULL_TEXT' &&
cached.url === article.url
```

If the condition is set, only summary·whyItMatters and the summary scope·provider·status are preserved. Other fields such as title use a new response. `summaryStatus === 'READY'` It is not the general version management that priorizes the existing specialized summary than the whole new response. it prevents the specialized summary of the same URL from returning to an introductory range or empty DTO.

## In the big list, the order of combination and removal was also important.

There are 256 cache details and what happens if a new list is 301.Save one by one and combine the next item, the first-written items can push the existing professional summary from Map.

So `rememberArticles()` After combining the entire response with the existing cache first, the first 256 of the results are recorded in the detailed cache. The returning list is a combined whole order. First use the previous information required for the combination before reducing storage space.

HomePage ignores the responses of the previous search effect. ArticleDetailPage adjusts the current path and article ID, adds the owned article ID to the relevant article and graph context so that the previous screen’s additional information is not mixed.

## Verification

2026-11-03 In this setting, a total of 70 frontend tests and lint·build have passed the contract of false HTTP response and screen fixture, and not newly measured the previous browser movement time below.

The below. **2026-10-30 Record of implementation sessions** I read and countered the stored observation file, and the browser measurement was not running newly.

| Checked at the time. | Record and scope. |
| --- | --- |
| The same public browsers. | 1,864→80ms |
| The same browsers home. | 1,811→50ms |
| Request for modification. | GET 0, summary metadata, graph context GET 2 |
| The full front test. | 10 files·63 tests, lint warning 0, build success |
| Cost state. | 6 times before the test; maintenance gap 120,000micros·UNKNOWN 1 maintenance, new paid calls 0 |

This time of movement is minor observation and not the p50/p95 of the user group. The previous API transfer time and the browser movement time are also different to the subject of measurement, so they are not compared as the same values. [At the time of development.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-10-30-dev-log.md) It remains.

Current fixture includes progressive GET sharing, 61 seconds after renewal, 5 minutes expiration, invalid response except, previous search response neglect, renewal failure previous lists. late GET and 301 list competition [The Cache Test.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/api/summaries.test.ts) Control the order of response. it is not a test calling real paid AI.

The following is the command to be written when the same contract is shrinked and re-confirmed. In this placement, we conducted a full frontend test including this check.

```bash
# frontend/에서 실행: 가짜 HTTP 응답과 화면 fixture 사용
npm test -- articles.test.ts summaries.test.ts HomePage.test.tsx ArticleDetailPage.test.tsx ArticleSummary.test.tsx
npm run lint
npm run build
```

## The remaining question to explain.

First access, forced update, preview is required after the end of the network. If you close the tab, the cache will also disappear. List page differentiation and transmission reduction, long-term memory use, repeated measurement of multiple network conditions are separate tasks. The cache does not guarantee that the summary will be kept forever even after it has already expired or removed.

When I read the code again. [Cache Combination and Storage Order](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/api/articleReadCache.ts), [Sharing and Zod boundaries](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/api/articles.ts), [Ready reflection](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/api/summaries.ts) It is good to see them together.

- Why is it necessary to ignore the old responses on the screen and combine all the common cache?
- 60 seconds of freshness and 5 minutes in advance, which atmospheres are reduced each and what old information is allowed?
- Can I explain in 301 lists why I need to combine before limiting the storage items?

Codex is used for codes and records contrasting and text creation and text review; the performance scores of this article are limited to the specified previous observations range.
