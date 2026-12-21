---
title: Why Elasticsearch search has a PostgreSQL fallback and metrics
date: 2026-05-28
type: deep-dive
project: sigak
tags:
  - Search
  - Elasticsearch
  - Observability
  - Backend
summary: By connecting public article search to Elasticsearch, it separates
  PostgreSQL fallback and internal metric to fix the process that has kept user
  response stability and disability observation together.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-28-elasticsearch-fallback-metrics.md
relatedPosts:
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
  - sigak/2026-05-30-dev-log
translationLocale: en
translationSource: 777388c4aa271eaaa7648af528bd69fcd75499ab3022f396f7eb95ffe05a5acc
translationAnchors:
  - elasticsearch-검색에-postgresql-fallback과-metric을-붙인-이유
  - 배경과-문제
  - 선택지와-결정
  - 구현
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - ai와-검토-경계
  - 다시-볼-코드
  - 면접-질문
---

# Why I attach PostgreSQL Fallback and Metric to the Elasticsearch search

> One line summary: Sigak `/api/articles?query=...` While linking to Elasticsearch keyword search, Elasticsearch has ⁇ ined PostgreSQL fallback during the disorder. at the same time, it has left fallback and latency to internal metric so that the disorder is not hidden.

## background and problem.

If you attach the search function to Elasticsearch, the public API should be better, but when the search infrastructure increases one, the failure points will also increase.

```txt
Frontend
-> GET /api/articles?query=graph
-> Spring Boot
-> Elasticsearch keyword search
-> PostgreSQL article reload
```

The problem is that Elasticsearch is not guaranteed that it’s always alive.In the local Docker Compose, containers may be late and index rebuilded.When Elasticsearch goes down during MVP demo, it’s not good for public article search to break down to 500.

The user sees the results but the developer can miss the Elasticsearch disorder. Fallback keeps the user experience, but if it is too quiet it hides the disorder.

So Sigak's search slice got two goals together.

```txt
사용자 API: 가능한 한 article response를 유지한다.
Internal metric: 어떤 검색 경로가 사용됐는지 기록한다.
```

## Choice and Decision

| Choice | Benefits | The limits |
| --- | --- | --- |
| Elasticsearch returns 500 if failed | Disorder is clear. | MVP demo and user experience are unstable |
| Always use PostgreSQL. | Stable and simple. | Search projection introduction meaning and metric learning disappears |
| Elasticsearch first + PostgreSQL fallback + internal metric | Keep user response and disability observation together. | The fallback/metric limit is required. |

Sigak chose the third way.

Elasticsearch is used to find the keyword candidate, and the final article response is re-read in PostgreSQL. If Elasticsearch fails, it fallback to PostgreSQL field filtering. And if fallback, the number of results, and the search time are verified in the internal endpoint.

## and the

The core structure of the initial keyword search slice is:

```txt
ArticleService
-> ArticleKeywordSearchService
-> ElasticsearchArticleKeywordSearchService
-> article IDs
-> PostgreSQL article reload
-> ArticleSearchMetricsRecorder
```

`ElasticsearchArticleKeywordSearchService` Not bringing the whole article document. `_source=false` Bring the ID.

```kotlin
"_source" to false
```

The search target field is a meaningful text center for the article reader.

```txt
title^3
summary^2
topics^2
primaryCategory
whyItMatters
```

Thanks to this design, Elasticsearch only serves as a "Search Candidate Generator."The final article response re-readed the API-ready article in PostgreSQL.

Metric was not mixed with public response. `/api/internal/search-metrics/articles` After expanding to the current hybrid search, it will record mode, candidate count, stale candidate count, failure flag, and latency breakdown.

```txt
Public API response: List<ArticleResponse>
Internal metrics: mode, fallback, candidate count, latency
```

The Fallback Slice. `fallback=false/true` This is the key signal, and after that hybrid search. `HYBRID`, `KEYWORD_ONLY`, `VECTOR_ONLY`, `POSTGRES_FALLBACK` extended to mode.

## The Trade.

Fallback stabilizes user experience.Elasticsearch goes down and the search requests do not fail completely, and at least with PostgreSQL field filtering you can return results.

However, fallback is also a danger. the disorder can be silently covered. especially in operating environments after MVP, it should not be seen in the same meaning as "the user has resulted" and "the search infrastructure is normal".

So Sigak put fallback as a stability device of the public API, separating internal metric as a disruptive observation device. This separation was not complete production observability, but sufficient to the first boundary required in MVP.

## Verification

In this writing session, no backend test or Docker smoke was executed again. `topic-queue.md` The recorded verification.

| Verification | The recorded result. |
| --- | --- |
| `./gradlew test --tests com.sigak.search.service.ElasticsearchArticleKeywordSearchServiceTest --tests com.sigak.article.service.ArticleServiceTest` | passed by |
| `./gradlew test --tests com.sigak.search.metrics.ArticleSearchMetricsRecorderTest --tests com.sigak.search.metrics.ArticleSearchMetricsControllerTest --tests com.sigak.article.service.ArticleServiceTest` | passed by |
| `./gradlew test --tests com.sigak.article.controller.ArticleControllerTest` | passed by |
| Projection rebuild smoke | `indexedCount=5` |
| Elasticsearch `_count` | `count=5` |
| `/api/articles?query=graph` | article `4` Return from backend log. `fallback=false` Checked |
| Elasticsearch stops after the same query | article `4` Return from backend log. `fallback=true` Checked |
| `/api/internal/search-metrics/articles` | The mode-aware metric `hybridSearchCount`, `postgresFallbackSearchCount`, `lastSearch.mode` Checked |

The important thing here is not that there’s “fallback” but that “fallback is actually observed.”

## What I Understood

Fallback is not the elimination of failure, it is the reduction of the shock that failure gives users, so when putting a fallback you must be able to see the fact that there was a disorder in a different way.

The more external boundaries, such as Elasticsearch, Qdrant, FastAPI embedding server, and Neo4j, the more public API stability and internal observability should be separated.

## AI and review boundaries

This article is written in the file. `topic-queue.md` The verification record was written on the basis of this post writing session did not turn the search smoke again. therefore the verification results were expressed only as the facts acquired in the development session at that time.

## See the code again.

- `backend/src/main/kotlin/com/sigak/article/service/ArticleService.kt`
  - Reassemble the public search results to PostgreSQL article response and record metric.
- `backend/src/main/kotlin/com/sigak/search/service/ElasticsearchArticleKeywordSearchService.kt`
  - Elasticsearch is the keyword search limit that imports only article ID candidates.
- `backend/src/main/kotlin/com/sigak/search/metrics/ArticleSearchMetricsRecorder.kt`
  - Search mode, fallback and latency are recorded in-memory.
- `backend/src/main/kotlin/com/sigak/search/metrics/ArticleSearchMetricsController.kt`
  - Internal metric endpoint and public API.
- `docs/API_SPEC.md`
  - Public search behavior and internal metrics contract.

## Interview Questions

1. Why was PostgreSQL fallback when Elasticsearch went down?
2. Fallback improves user experience, but may hide disadvantages, how did you complement it?
3. Why do Elasticsearch imports not the entire article payload, but only ID candidates?
4. Why do you not put a search score or latency in the Public API response?
5. What are the reasons and limits for starting Metric with in-memory?
6. `fallback=true` The Hybrid Search. `POSTGRES_FALLBACK` What does fashion have to do?
7. Why should we separate public API stability and internal observability in Search/RAG systems?
