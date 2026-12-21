---
title: Why I evaluated hybrid search quality and failure handling separately
date: 2026-11-03
type: deep-dive
project: sigak
tags:
  - Search
  - Evaluation
  - Backend
  - Architecture
  - Testing
summary: If one search fails, it separates the public API that returns the
  results, and the HYBRID experiment that requires success in both routes. The
  scatter of indicators including failure, test embeddings and candidate reuse
  to the limits of interpretation.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-strict-hybrid-public-search-evaluation.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
  - sigak/2026-11-02-on-demand-ai-summary-budget
translationLocale: en
translationSource: c6ceadf13171a29f2990dfb40aaeb030ab5e46aef3603df224da11a08ea6849b
translationAnchors:
  - hybrid-검색-품질과-장애-대응을-따로-평가한-이유
  - 결과가-나왔는데-hybrid는-실패할-수-있다
  - 공개-api를-바꾸지-않고-비교-경로를-만들었다
  - 같은-장애를-서로-다르게-기록한다
  - 실패를-평균에서-빼면-분모도-알려-줘야-한다
  - postgresql에서-다시-읽고-실행-근거를-남겼다
  - 측정-도구가-가진-한계도-결과의-일부다
  - 과거-smoke-결과가-보여-준-것
  - 검증-이번에-다시-실행한-검사
  - 이번에-이해한-기준과-남은-일
  - 코드에서-다시-볼-지점
  - 작성과-검토-범위
---

# Why HYBRID search quality and disability response were evaluated separately

> Comparing the search method with the same question, the public API that returns the results with disabilities has been recorded separately and has also divided the score including the score of the completed search and failure.

## The result is out, and the hybrid may fail.

Sigak is a service that collects technical texts and provides search and summary. In Elasticsearch, the keyword candidates, the vector candidates from Qdrant are imported and ranked together. The two lists are combined with RRF (Reciprocal Rank Fusion).

Assume that the Qdrant call has failed. If the keyword search is alive, it will be helpful for the one who learns the result. The real public search also works so. But if the response is evaluated as ‘HYBRID search results’, the vector path will interpret the result missed as the combination performance of the two routes.

There were two things to check in the assessment.

- Are you looking for relevant articles when combining two search routes?
- If some search routes fail, can the user get results?

This article explains how you split the two questions and how much you can trust the evaluation results. This is an example of reference when evaluating functions that have multiple search engines or externally dependent.

## We created a comparative path without changing the public API.

The choice was three.

| Method | to obtain | to take. |
| --- | --- | --- |
| The public search is named Hybrid. | Possible for requests. | The result of the disorder returned in a different way. |
| Add the search method option to the open API | The caller can get the results. | The product API must be responsible for testing. |
| Internal Experiment API and Public Search Sharing | The method of execution and user response. | Keep the experimental pathways and tools separate. |

I chose the third. normal screen exists `GET /api/articles?query=...` The tool is the assessment tool. `PUBLIC` and in a separate internal fire. `KEYWORD`, `VECTOR` Strictly `HYBRID` The word “hard” here means that if one of the two routes fails, it will not be replaced by another search.

```txt
같은 질문·관련도 라벨
  ├─ 내부 평가 POST
  │    ├─ KEYWORD
  │    ├─ VECTOR
  │    └─ HYBRID: 두 경로 중 하나라도 실패하면 FAILED
  │
  └─ 공개 검색 GET
       └─ PUBLIC: 실제 응답과 사용한 검색 모드를 기록
```

`PUBLIC` It is not a search method permitted by the internal API. Node assessment tool is a comparative item created by calling the public API separately. `PUBLIC` We refuse to put it.

## Write the same disorders differently.

In the default HYBRID settings, according to the running state of the two routes record as follows:

| The Failure Route | Strict Hybrid / Public Search |
| --- | --- |
| No | RRF Completed / Hybrid |
| by Vector | FAILED / KEYWORD_ONLY |
| Keyword | FAILED / VECTOR_ONLY |
| all | Failed / Postgres\_FALLBACK |

PostgreSQL in the last line. `ArticleService` It is not guaranteeing the success of the public API that both routes have failed. PostgreSQL or response processing errors may also fail public requests.

Also, if ‘successful but the results are empty list’ is different from the call failure. Current public search does not try the PostgreSQL search again because both routes have returned normal empty results. This difference is also tested.

Strict judgment. `ArticleRetrievalEvaluationService.runHybrid()` This is the key condition of returning.

```kotlin
val keyword = candidates.keyword
val vector = candidates.vector
if (keyword.failed || vector.failed) {
    return failedRun(/* 실패 사유와 각 단계 시간을 기록 */)
}
```

Public searches use the same candidate collection boundaries and choose the successful side.The responsibility to bring the candidate and the responsibility to decide what to return after failure.The choice was to reduce the scope in which experiments and products divide into different search implementations.

## If the failure is out of the average, it is necessary to inform you.

To score the search results, you must first determine which text is related to each question.This tool provides a strongly related text. `strong` Related articles to read. `acceptable` Sign and calculate the score.

| Indications | The value calculated by this tool. |
| --- | --- |
| Top1 Strong Hit | If the first result is strong 1, or 0 |
| Recall@K | The full number of strong or acceptable posts found in Top K/Label |
| MRR@K | The first out of the top K strong's rankings, if not 0 |

Especially in this area. `strong` If you assume that you use a set of relations such as Recall, you’ll read the indicator incorrectly.The relevance of the text not on the label is not judged by this value.

The failure is a score. `null` Instead, count the two average together.

```txt
macro Recall = 완료한 실행의 Recall 합 / 완료한 실행 수
effective Recall = 완료한 실행의 Recall 합 / 전체 시도 수
```

The second processes the failed execution to 0 points. Thus you can share the results of the entire attempt, including the search quality and failure of the completed case. If there is no one completed execution, the macro value of the current execution is `null` The effective value is 0.

To check the current calculation. **The two operations.** Not operational observation, but the fact that failure affects the spheres.

| Input Results | Priced |
| --- | --- |
| The first execution. | COMPLETED, Recall 1 |
| The second operation. | FAILED |
| macro Recall | 1 |
| effective Recall | 0.5 |
| Failure rate | 0.5 |

If you only see the macro values, there is a mistake that we have found it well in every attempt. so we have left the number of completed and failure and failure rate together. that is not to prove operating reliability with one effective value. how often you have run the query, what the real traffic and disruption conditions are to look separately.

Public search. `COMPLETED` and `degraded=true` The result returned using only keywords also calculates the relevant score, and the number of times used other routes instead of HYBRID is separate.

## Re-read in PostgreSQL and leave the basis for running

The search store’s candidate ID has not been used as the correct answer. Strict search also re-read the publicable articles in PostgreSQL after receiving a candidate. The candidate who has disappeared or missed from the public conditions is excluded from the results. `staleCandidateCount` The current implementation does not bring additional candidates back to fill the missing places.

The evaluation tool delivers the following data.

| Data | Check it again. |
| --- | --- |
| Tagged JSON | What questions are related to writing? |
| `runs.<system>.json` | Return order, running status, failure reasons, real mode, embedded information |
| `metrics.by-query.json` | Why the score of a particular question changed? |
| `metrics.by-system.json` | Completed; Failure; Alternative route use and aggregation |
| `metrics.comparison.json`, `report.md` | Comparison with small sample warnings on the same label |

Not to change the winner. `bestObservedSystemsByMetric` The name of the file. `latest` As it can be changed to a new experiment, the basic link in this article is fixed on the confirmed Git commit.

## The measurement tool is part of the result.

I read the code again and checked not only the score of the report, but also the following conditions.

**Public search mode information is not linked to the request.** The tool read the ‘last search’ indicator inside immediately after a public request. If other requests are included, the indicator can be mixed, so the current method predicts a sequence run without search traffic at the same time. If the indicator search fails, it only leaves the results, and the current aggregation is a line without mode information. `degraded=false` Therefore, even if the alternative route is 0 it cannot be determined that all requests were HYBRID.

**It is not to leave all failures on track.** Internal collection failure. `FAILED` However, if the public HTTP request itself fails or the internal evaluation HTTP call fails, the current tool will be stopped as an exception.

**The delay time of each system cannot be compared as an independent experiment.** The internal API prepares the keyword-vector candidate for the same question once and again. `KEYWORD`, `VECTOR` The next `HYBRID` If you run it, the entire time of HYBRID may have a previously completed candidate collection expectancy; while the public search time is the reversal time until the client receives the response text. These values are seen in the same table and cannot be concluded that ‘HYBRID is faster’.

Now the tool can be used to verify rankings and status processing using the same candidate. Independent execution-specific delays comparison requires a subsequent work to separate the candidate reuse policy and control the repeated number, execution order and cache status.

## The past smoke results showed.

Compared data. **2026-06-02T15:06:29.546Z** 6 articles, reviewed state 3 questions, K=5, candidate limit 20 used. `sigak-deterministic-hash-v1` of **8 Dimensional Testing.** It was. not interpreted as a quality experiment of the learned meaning.

The value below is that this time the file that was stored was countered. not the result of re-measureing the search with the current article list.

| Method | Completed / Failed | macro Recall@5 | Top1 Strong Hit |
| --- | --- | ---: | ---: |
| KEYWORD | 3 / 0 | 0.667 | 1.000 |
| VECTOR | 3 / 0 | 0.833 | 0.000 |
| HYBRID | 3 / 0 | 0.833 | 0.667 |
| PUBLIC | 3 / 0 | 0.833 | 0.667 |

All the four methods stored are used as a substitute path and the stale candidate was 0. the percentage that the vector increased strong in the first result was 0. the indicator to be read depending on what you found well. Three questions and six articles cannot claim the superiority of a particular way.

This smoke confirmed is that you can use the same labels to create four comparative data, and track the results order and indicators. The behavior among real disorders was verified separately by the fixture test below. This result alone did not guarantee long-term availability or actual search quality.

## Testing: This time the test is performed again.

In 2026-11-03 the real service was stopped or the projection was rebuilt, without using the false dependence of that feature.

```bash
# 저장소 루트: 후보·공개 검색·내부 평가의 동작
./backend/gradlew -p backend test \
  --tests 'com.sigak.search.hybrid.ArticleRetrievalCandidateServiceTest' \
  --tests 'com.sigak.search.hybrid.ArticlePublicSearchServiceTest' \
  --tests 'com.sigak.search.evaluation.retrieval.*'

# 평가 도구의 가짜 응답·로컬 HTTP fixture
node --test experiments/scripts/retrieval-benchmark/*.test.mjs
```

Backend passed 22 of five test classes, Node tools passed 81. rigorous HYBRID dependence failure, one-sided use of public search routes, normal empty results, publicable article review, indicator scraping, internal API’s default inactivity status. The app has not run the entire test again. The real search engine has not performed a new comparative experiment or paid AI call.

Internal Assessment API is a basic disability. local comparison `SIGAK_INTERNAL_SEARCH_EVALUATION_ENABLED=true` This setting does not replace authentication.The current distribution proxy does not allow internal APIs on public routes, so the way to send assessment requests on the operating site is not used.

## This time I understand the rules.

Before reading the search score, you have to determine what the running means, withstanding the disruption and distinguishing the results that combined the returned results and the two search methods, without eliminating the number of failures, we were able to explain the behavior of public search.

Instead, there was a burden to keep the evaluation path and material. Public results and indicators requested to connect with IDs, HTTP failure also kept in placement, the delay measurement of independent execution left behind. Real meaning search quality is needed to say learned embeddings, broader articles and reviewed questions, repeated execution.

## Viewing the code again.

The link below is fixed on the commit that this time was verified.

| Based | to verify judgment. |
| --- | --- |
| [Candidate Collections](https://github.com/yh4752/sigak/blob/409ae7bb95adfbd47b373893a70e308911aef6bc/backend/src/main/kotlin/com/sigak/search/hybrid/ArticleRetrievalCandidateService.kt) | How to Difference Results from Empty and Call Failure |
| [Public search.](https://github.com/yh4752/sigak/blob/409ae7bb95adfbd47b373893a70e308911aef6bc/backend/src/main/kotlin/com/sigak/search/hybrid/ArticlePublicSearchService.kt) | Which search fails to choose. |
| [Strict assessment service.](https://github.com/yh4752/sigak/blob/409ae7bb95adfbd47b373893a70e308911aef6bc/backend/src/main/kotlin/com/sigak/search/evaluation/retrieval/ArticleRetrievalEvaluationService.kt) | Where to deal with failure re-application? |
| [Indicator Calculation](https://github.com/yh4752/sigak/blob/409ae7bb95adfbd47b373893a70e308911aef6bc/experiments/scripts/retrieval-benchmark/metrics.mjs) | How to share the full and complete test. |
| [Internal calling tools.](https://github.com/yh4752/sigak/blob/409ae7bb95adfbd47b373893a70e308911aef6bc/experiments/scripts/retrieval-benchmark/search-client.mjs) | How far to deal with mode information failure and transmission failure |
| [The Backend Test.](https://github.com/yh4752/sigak/tree/409ae7bb95adfbd47b373893a70e308911aef6bc/backend/src/test/kotlin/com/sigak/search) | Repeated a fixture. |
| [Execution calculation test.](https://github.com/yh4752/sigak/tree/409ae7bb95adfbd47b373893a70e308911aef6bc/experiments/scripts/retrieval-benchmark) | Check each of the failure lines and the alternative routes of public search. |
| [Comparison of data and file.](https://github.com/yh4752/sigak/tree/409ae7bb95adfbd47b373893a70e308911aef6bc/experiments/results/retrieval/latest) | Can I re-examinate the display. |

To explain it again, you must be able to answer the next question.

- Why does the public API fail to record the HYBRID experiment while it responds normally?
- What is the mean value of only completed search and the value containing failure to 0 each?
- How do the limitations of related labels and test embeddings affect the indicator interpretation?
- When re-use the candidate, what is different in ranking comparison and delay comparison?
- What do I need to change to connect the request-specific observations instead of the last search indicator?

## Writing and review.

The criteria I have to emphasize in this article is ‘search quality and disadvantage response to the reason of sharing assessment’. implementation and test execution, material contrast and writing used Codex. existing implementation behavior and then experimental data, this time conducted testing and verified the scope and remaining limits that the code guaranteed.
