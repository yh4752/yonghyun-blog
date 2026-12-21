---
title: Breaking the demo into stages from collection to hybrid search
date: 2026-05-31
type: deep-dive
project: sigak
tags:
  - Search
  - Collection
  - Testing
  - Architecture
summary: Collect, failure diagnostics, Elasticsearch/Qdrant rebuild, and public
  hybrid search automatically do not link and determine why it is separated into
  the local demo phase.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-31-collection-to-projection-demo-flow.md
relatedPosts:
  - sigak/2026-05-31-dev-log
  - sigak/2026-05-31-collection-failure-evidence
  - sigak/2026-05-29-qdrant-vector-projection-internal-api
translationLocale: en
translationSource: 955eb074551322986d21f69083e24d7a7aa178b241d447fcb29e884abca1e15e
translationAnchors:
  - collection에서-hybrid-search까지-데모-흐름을-단계별로-분리한-이유
  - 배경과-문제
  - 선택지와-결정
  - 구현된-데모-흐름
  - 1-선택-source-collection
  - 2-failure-diagnostics-조회
  - 3-elasticsearch-projection-rebuild
  - 4-qdrant-vector-projection-rebuild
  - 5-public-hybrid-search와-metrics
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - ai와-검토-경계
  - 다시-볼-문서
  - 면접-질문
---

# Why to separate the demo flow from Collection to Hybrid Search step by step

> Sigak has not automatically linked Elasticsearch/Qdrant rebuild since collection; instead, it separated each step into local demo flow, allowing you to observe PostgreSQL source of truth, failure diagnostics, projection rebuild, and hybrid search mode.

## background and problem.

In the portfolio MVP, the demo flow is not a simple run commands set. It is a reproductible proof that the reviewer verifies "Is this system really connected?"

Sigak's backend slice had to show the next flow.

```txt
selected source collection
-> PostgreSQL article persistence
-> collection failure diagnostics
-> Elasticsearch keyword projection rebuild
-> Qdrant vector projection rebuild
-> public hybrid search
-> search metrics inspection
```

At first, it seems easy to run the projection rebuild automatically as soon as the collection is over and then turn to search at once, but if you do so, it’s hard to observe which steps have succeeded and which steps have failed.

Sigak's core principle is to separate PostgreSQL source of truth from the rebuildable projection store.

## Choice and Decision

| Choice | Benefits | The limits |
| --- | --- | --- |
| Projection rebuild automatically run. | The user can only run once. | collection, indexing, vector embedding failures mixed in one flow |
| Separate all stages completely manually. | Each endpoint is independent. | Difficulty to see in what order the reviewer should look at. |
| The local demo flow. | Observing each success signal, the entire flow is recovered. | Execution stage is long. |

Sigak chose the third. `docs/DEMO_FLOW.md` With the Korean document left command order, expectation signals, real observation values together.

## Implemented demo flow.

### Selection of Source Collection

The first step `github-blog` To run the collection run.

```http
POST /api/internal/collections/runs
```

Observed Signals `COMPLETED`, `publishedArticleCount`, `skippedArticleCount`, `failedArticleCount`, `runId` Duplicate article is not a failure, but skipped.

### The Failure Diagnostics

If the collection results fail, the persisted failure event will be viewed in the next endpoint.

```http
GET /api/internal/collections/failure-events
```

Success or duplicate skip. `returnedCount=0` This is a bad local proxy. `TRANSIENT_FETCH` The failure event was created.

### 3. Elasticsearch projection rebuild

The collection changes the PostgreSQL source of truth. Elasticsearch does not change automatically. so it is explicitly rebuilded in the next step.

```http
POST /api/internal/search-projections/articles/rebuild
```

Elasticsearch `_count` and rebuild. `indexedCount` Check if it is right.

### 4. Qdrant vector projection rebuild

Qdrant is also re-created in PostgreSQL article.

```http
POST /api/internal/search-projections/article-vectors/rebuild
```

here is `indexedCount`, `embeddingProvider`, `embeddingDimension`, Qdrant `points_count` It is a key signal.

### Public hybrid search and metrics

Finally, call the public API.

```http
GET /api/articles?query=graph
GET /api/internal/search-metrics/articles
```

Public response is not projection payload, but article response. `HYBRID` See mode, keyword/vector candidate count and stale candidate count.

## The Trade.

There are unautomated costs: the demo command is long, and the executor must follow each step.

Each can determine whether the collection has succeeded, whether failure evidence remains, how many Elasticsearch rebuilds have colored, what is the Qdrant vector dimension, and whether public search is actually hybrid mode.

In particular in MVP, this separation is important. yet Neo4j projection, greater benchmark, production observability are unchanged. then the current linked slice should be able to be accurately observed.

## Verification

This post session did not run the local demo again. `docs/DEMO_FLOW.md`, `topic-queue.md` It is the 2026-05-31 observation value recorded in dev-log.

| Stage | The recorded result. |
| --- | --- |
| Infra startup | PostgreSQL, Elasticsearch, Qdrant, AI server four services `healthy` |
| Collection run | `COMPLETED`, `publishedArticleCount=0`, `skippedArticleCount=1`, `skippedArticleIds=[6]` |
| Failure diagnostics success-run lookup | `returnedCount=0`, `events=[]` |
| Forced failure smoke | `failureKind=TRANSIENT_FETCH`, `retryable=true`, `failureEventId=1` |
| Failure diagnostics lookup | `returnedCount=1` |
| Elasticsearch rebuild | `indexedCount=6`, Elasticsearch `_count=6` |
| Qdrant rebuild | `indexedCount=6`, `embeddingProvider=local`, `embeddingDimension=384`, Qdrant `points_count=6` |
| Public hybrid search | `query=graph`, first result article `4`, metrics `mode=HYBRID`, `keywordCandidateCount=1`, `vectorCandidateCount=6`, `staleCandidateCount=0` |
| Internal vector search | `graph rag` top result article `4`, total `45ms` |
| Frontend/API check | `npm test`, `npm run lint`, `npm run build`, Vite HTML fetch, `GET /api/articles/4` passed by |

Neo4j graph projection has not yet been included in the demo flow, and in-app browser screenshot-based screen verification has not been blocked by local URL security policy.

## What I Understood

A good demo is not to automatically hide everything, but to make you able to see important boundaries.

If PostgreSQL is original and Elasticsearch/Qdrant is projection, the demo flow should also show "writing in the original" and "projection rebuild" in a different step.

## AI and review boundaries

This article was written on the basis of the existing demo flow document and the observations gained in the topic queue. In this post writing session, Docker Compose demo or frontend build were not run newly.

## See the document again.

- `docs/DEMO_FLOW.md`
  - Currently, it contains the run order and observation values that reproduce local backend slice.
- `docs/API_SPEC.md`
  - Description of collection, diagnostics, search projection, vector search, metrics API contract.
- `docs/STATUS.md`
  - It shows what slice is completed and what remains on the Neo4j/benchmark side.
- `docs/ROADMAP.md`
  - In v0.1 you can see which milestone the demo flow belongs to.

## Interview Questions

1. Why didn’t I run the projection rebuild automatically after collection?
2. How did Source of Truth and Projection Store Separate Affect the Demo Design?
3. Why do I leave count, mode, and stale candidate count on Local demo flow?
4. Why is Failure Diagnostics endpoint included in the demo flow?
5. Why is Duplicate skip not a failure, but a valid persistence signal?
6. Why should public hybrid search return article response rather than projection payload?
7. What is still untouched or untouched in the demo flow?
