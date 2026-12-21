---
title: An experiment dashboard needs to distinguish 0% from missing data
date: 2026-11-03
type: architecture
project: sigak
tags:
  - Evaluation
  - Backend
  - Frontend
  - Architecture
  - Testing
summary: The experimental JSON was connected to the study screen through Spring
  Boot DTO and Zod verification. null, some output lack, retained the limits of
  small smoke samples so that the dashboard did not change the meaning of the
  numbers.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-research-artifact-dashboard.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
translationLocale: en
translationSource: df679a108d69920d24415b0c403067f569f26069d2a9c08b2e6e728098262447
translationAnchors:
  - 실험-대시보드에서-0와-측정-없음은-다르다
  - 숫자를-화면으로-옮길-때-잃기-쉬운-정보
  - 결과를-복사하지-않고-읽는-경로를-만들었다
  - null을-0로-바꾸면-다른-질문에-답하게-된다
  - 한-파일이-없다고-모든-근거를-감추지-않았다
  - 검증
  - 화면이-완성돼도-실험-범위는-그대로다
---

# 0 % and no measurements in the experimental dashboard.

> The results of the experiment were read inside the product, but they were given together with the sample and the missing basis.

## Easy to lose information when moving numbers to the screen

After the search experiment is completed, the score and time are left in the JSON file. If you open the file one by one, you can check the basis, but it’s difficult for the first person to see the result and the scope of evaluation together. `/research` It shows the search method-specific results and assessment range from the stored experimental output.

The existing retrieval·graph smoke used six articles and three reviewed questions. the extension catalog contains 41 articles but does not mean a benchmark with the same scale review labels. If you mix two range in the process of moving the numbers, the screen makes a stronger claim than the original.

This article addresses how to keep the interpretation conditions by moving the stored base to API and UI rather than how to re-calculate the indicators. Experimental results, operating reports, quality indicators are required for similar judgment when linking to the product screen.

## Created a path to read without copying the results.

| Method | Benefits | What to maintain. |
| --- | --- | --- |
| Copy to the frontend. | Easy to start small. | Make sure the original change and screen value are contrary. |
| Reporting link only. | The scope and error are small. | The reader connects the range of multiple files directly. |
| Backend provides output to DTO | File failure processing and screen contract separation | Route settings·mapping·API·screen management together |

The chosen structure is the third. frontend keeps the project boundaries that only call Spring Boot, and puts the responsibility to read the experimental file on the backend. Chart library started with tables·indicator panels·limits without adding.

```txt
저장된 retrieval / graph / catalog JSON
  → ResearchArtifactReader: 파일 읽기와 JSON 파싱
  → ResearchOverviewService: 영역별 DTO와 경고 구성
  → GET /api/research/overview
  → frontend Zod 검증
  → /research의 표·상태·제한 사항
```

This GET does not run the experiment runner or projection rebuild. the reading file route is also fixed on the service. `latest` This does not mean a new experiment, so you need to check the catalog ID and the production view of the output together.

The best response. `generatedAt` the API response, and each area of `generatedAt` It is read in the original JSON. You should not only see the Generated date on the top of the screen and interpret that you have run the experiment again on that day. API offers two types of view but the screen shows only the upper response view and the extended catalog view. The work to display the original generation view of Retrieval·graph on the screen is followed.

## If you change null to 0%, you will answer another question.

In the graphic question. `postgres vector search` of `reasonCoverage` Go to `null` This is the item. `graphReasonedCoverageAtK` It is 0 and the two values must be kept together.

| Priced | The meaning of this contract. | If |
| --- | --- | --- |
| `reasonCoverage: null` | No value to cover. | `n/a` |
| Coverage Price `0` | The value of the indicator is 0. | `0%` |
| `available: false` | They do not provide the output of the area. | Unavailable for reasons. |

`reasonCoverage` It is nullable in the backend DTO and frontend Zod schema. `formatPercent()` If all conclusions are filled with zero, it makes it easy to read, but the original does not say failure.

Zod checks the field form and does not judge the validity of the labels or the reality of graph reason. The graph reason displayed by this dashboard is no guarantee that it is a description stored in the projection and an independently verified fact description.

## I didn't hide all the bases that there was no one file.

`ResearchArtifactReader` If there is no file or a failure in JSON `Unavailable` Returns. service configures a retrieval·graph·extension catalog each, leaving the results of the other area without reading one area. The route guide uses the relative output path instead of the internal absolute path.

If the summary is normal, there are no questions or you can’t read the required fields, you don’t change the whole graph to unavailable. keep the summary and empty the question table and then add warning.

This processing is the action when the backend creates a valid unavailable DTO. If the entire API fails or the response breaks the Zod contract, the frontend shows the full error and Retry. It is not a structure that guarantees that ‘some errors I always see the rest of the area’.

## Verification

In the 2026-11-03 placement, a total of 344 backend tests and check, 70 frontends and lint·builds passed. file maping·API·Zod and screen fixture agreements were confirmed, operating dashboard was re-mounted or the experiment was not run again.

Implementation·fixture and the stored JSON also countered. the file read and verified range is as follows.

| The stored. | Read the checked range. |
| --- | --- |
| retrieval comparison | `api-ready-2026-06-02`, 6 articles·3 questions·K=5, 2026-06-02 generated |
| graph summary | The same 6·3 range, 2026-06-04 generated, small samples and latency interpretation warning |
| graph by-query | `postgres vector search` of `reasonCoverage=null` |
| Extended catalogue | `api-ready-2026-06-05` 41 articles. |

This is the result of reading the file and is not the result of verifying that the current service is distributing and providing the same file. `draft_only` Come `blocked_until_reviewed_labels` It is the current response policy specified by the service. it should not be interpreted as the ability to automatically aggregate the real-time label review situation.

[2026-07-12 implementation record](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-07-12-dev-log.md) In research backend focused inspection passed and frontend focused four files, 11 tests, a total of eight files, 41 tests and lint·build passed. at that time the entire backend inspection failed to connect to Docker, 30 out of 218 failed, and the API engine was blocked by rejection of PostgreSQL connection.

After that [2026-10-10 record](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-10-10-dev-log.md) In the backend total test/check 218 and research runtime smoke using PostgreSQL were confirmed.The fact that there was a follow-up confirmation and the fact that it was not confirmed in July should be shared the date.

The command below is the path to only re-confirm that contract. In this placement we conducted a full test including this check.

```bash
# backend/에서: 운영 서비스와 별개인 research fixture 검사
./gradlew test --tests 'com.sigak.research.*'

# frontend/에서: overview 계약과 화면 fixture 검사
npm test -- research.test.ts ResearchPage.test.tsx
```

The test code [ResearchOverviewServiceTest](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/test/kotlin/com/sigak/research/service/ResearchOverviewServiceTest.kt) The null storage and question-by-file error parts are ⁇ ined, [ResearchPage Testing](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/pages/ResearchPage.test.tsx) In the area unavailable and total request failure are divided. only the fact that I read fixture did not claim running success or search quality.

## When the screen is finished, the experiment range is the same.

This structure reduces the work of finding and reading the stored basis. instead, backend must continue to adjust the file location and schema, and there is an explicit agreement with the indicators that the frontend can express. The bigger data does not automatically become a better benchmark. Label review and a broader set of questions are needed first.

The macro indicators in the current retrieval system require numbers. If the macro value is null in all failure experiments, the code mapper will treat that retrieval area as unavailable. `reasonCoverage` Null support can not be generalized to all indicators. To show the failure remaining experiments on the screen, you need to extend the aggregation and DTO·Zod·indications agreement together.

RAG response quality·token·cost· failure case area is not the implementation range of the initial dashboard. After the subsequent evaluation output is prepared, it must be connected to a separate contract. [Search for evaluation.](https://yonghyun-blog.vercel.app/blog/sigak/2026-11-03-strict-hybrid-public-search-evaluation) dealing with.

to verify judgment. [Area Maping Service](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/research/service/ResearchOverviewService.kt), [The Zod Contract](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/api/research.ts), [Format of the screen unavailable](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/pages/ResearchPage.tsx) You can read it in order.

- If the 0%, n/a, unavailable is combined to one value, what information will disappear?
- Why do graph summary and query evidence treat each other differently when they fail?
- What is the difference between the fact that the API has responded today and the fact that the experiment has been conducted today?

Codex is used for code-production contrast and text writing and text review, not a text that claims the results assessed by separate readers or employers.
