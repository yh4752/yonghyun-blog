---
title: Why Qdrant vector search started as an internal API
date: 2026-05-29
type: deep-dive
project: sigak
tags:
  - Search
  - Qdrant
  - Vector Search
  - RAG
summary: Repeat the Qdrant article vector projection in PostgreSQL source of
  truth, and determine why it was verified with internal API and metrics before
  it is directly attached to public search.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-29-qdrant-vector-projection-internal-api.md
relatedPosts:
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
  - sigak/2026-05-30-dev-log
translationLocale: en
translationSource: 5d66ea1d96b107c0bc2d6869476baedcb70f26009cf0a3ce965a0511d7a11ac9
translationAnchors:
  - qdrant-vector-search를-public-api-전에-internal-api로-만든-이유
  - 배경과-문제
  - 선택지와-결정
  - 구현
  - 1-article을-embedding-input으로-변환
  - 2-projection-rebuild
  - 3-qdrant-collection과-payload
  - 4-internal-vector-search와-metrics
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - ai와-검토-경계
  - 다시-볼-코드
  - 면접-질문
---

# Why Qdrant Vector Search was created as an Internal API before the Public API

> A line summary: Sigak did not link Qdrant vector search directly to public article search. First, it reproduced Qdrant projection in PostgreSQL and verified embedding, Qdrant search, article reload, and latency as internal vector search API.

## background and problem.

Vector search is an attractive feature in the portfolio, but the fact that Qdrant is attached does not generate semantic search quality.

When you connect Qdrant directly to the public API, you have to make too many decisions at once.

- Which article field will be embedding input?
- Which embedding provider and model will you use?
- How will the vector dimension change to re-create the collection?
- Will Qdrant score be exposed to public response?
- How does Stale Vector hit work?
- How do we combine keyword search and vector search?

If all of these questions are solved at the same time within the public API, it is difficult to separate the cause when it fails. So Sigak first created Qdrant as an internal API.

```txt
PostgreSQL API-ready articles
-> FastAPI embedding
-> Qdrant vector projection
-> internal vector search
-> PostgreSQL article reload
```

## Choice and Decision

| Choice | Benefits | The limits |
| --- | --- | --- |
| Qdrant projection rebuild | The smallest and safest. | You can't see the real vector search results. |
| Internal vector search and public connection. | Projection, search, reload, metric can be verified | Not used in frontend yet. |
| Link to Public article search. | Demo is effective. | Ranking, Fallback, and Quality Verification |

After running the vector search to the end with the Internal API, it is the way to bring the result to the public hybrid search.

## and the

### Convert the article into embedding input

`ArticleVectorTextBuilder` Select the field that is required to search for meaning in article response and create text.

```txt
Title: ...
Summary: ...
Why it matters: ...
Category: ...
Topics: ...
Event type: ...
```

`url`, `publishedAt`, `importanceScore`, `relatedArticleIds` URLs can be semantic noise, and time/importance/relation information is better dealt with in filtering, ranking adjustment, and graph projection than vector itself.

### 2. Projection rebuild

`ArticleVectorProjectionRebuildService` Read the API-ready article, call FastAPI embedding endpoint and then play the Qdrant collection.

Check the embedding metadata.

```txt
provider
modelName
dimension
vector size
```

Vector DB collection is sensitive to dimension and distance metric, so model change is not a simple payload change but a recolored basis.

### Qdrant collection and payload

`QdrantArticleVectorProjectionIndexer` Remove the collection and upsert the article vector point.

Payload leaves article id and debugging metadata.

```txt
articleId
title
source
topics
embeddingProvider
embeddingModelName
embeddingDimension
```

Qdrant results are only written as article ID and score candidates, and the final article is read again in PostgreSQL.

### Internal vector search and metrics

`POST /api/internal/vector-search/articles` Embedding the query, search Qdrant and then reassemble PostgreSQL article response.

The response and metrics separate the next time.

- embedding elapsed
- Qdrant search elapsed
- PostgreSQL article load elapsed
- total elapsed

This separation is a device for verifying the pre-API connectivity. In Local MVP, it is more important to see which boundaries are slower than the absolute latency numbers.

## The Trade.

When created first with the Internal API, it will not be visible directly on the user screen. The demo effect is weaker than the public API connection.

Vector projection is actually created, embedding model metadata is consistent, Qdrant search results match PostgreSQL article reload, and how to exclude stale hit can be verified without trembling the public API contract.

Public hybrid search could reuse a lower level of vector candidate boundary without calling the internal vector diagnostics endpoint directly.

## Verification

In this article writing session, the test and smoke check were not performed again. `topic-queue.md`, `docs/DEMO_FLOW.md` It is based on the verification recorded in the dev-log.

| Verification | The recorded result. |
| --- | --- |
| `./gradlew test --tests 'com.sigak.search.vector.*'` | passed by |
| `POST /api/internal/search-projections/article-vectors/rebuild` | The local demo. `indexedCount=6`, `embeddingProvider=local`, `embeddingDimension=384` |
| The Qdrant Collection | `points_count=6` |
| `POST /api/internal/vector-search/articles` with `graph rag` | top result article `4`, score `0.4870288` |
| Vector timing smoke | embedding `19ms`, Qdrant `10ms`, article load `14ms`, total `45ms` |
| `GET /api/internal/search-metrics/article-vectors` | `totalSearchCount=1`, `averageTotalElapsedMs=45.0`, `lastSearch.resultCount=3` |

This number is not a search quality claim but wiring and observability verification. meaningful quality assessment requires more query and relevance labels.

## What I Understood

The important thing in Vector search is not that you’ve created the embedding. it’s important to know which text you’ve embedding, what model and dimension you’ve created the collection, and to re-verify the search results with what original data.

Qdrant is a projection store that quickly finds semantic candidate.Through the structure of re-reading the final response in PostgreSQL, the vector projection is stale and the public article contract can be preserved.

## AI and review boundaries

This article was written on the basis of the verification results acquired in design documents, implementation files, dev-log and topic queue. At the current writing session there was no new Qdrant rebuild or vector search smoke running.

## See the code again.

- `backend/src/main/kotlin/com/sigak/search/vector/ArticleVectorTextBuilder.kt`
  - Decide which information in the article field is used as embedding input.
- `backend/src/main/kotlin/com/sigak/search/vector/ArticleVectorProjectionRebuildService.kt`
  - The embedding metadata consistency and projection rebuild.
- `backend/src/main/kotlin/com/sigak/search/vector/QdrantArticleVectorProjectionIndexer.kt`
  - Qdrant collection is responsible for recreate, upsert, search REST calls.
- `backend/src/main/kotlin/com/sigak/search/vector/ArticleVectorSearchService.kt`
  - Internal vector search, PostgreSQL reload, timing response, and metrics records.
- `docs/superpowers/specs/2026-05-29-qdrant-vector-search-design.md`
  - The public API connection is closed and non-goals are fixed.

## Interview Questions

1. Why is Qdrant not a source of truth, but a projection store?
2. Why is Vector Search not linked directly to the public API?
3. Why should Embedding provider/model/dimension metadata be left in projection?
4. Why does Qdrant payload not create an article response?
5. What if Stale Qdrant hits?
6. `embeddingElapsedMs`, `qdrantElapsedMs`, `articleLoadElapsedMs` What is the reason to see them separated?
7. Why is it dangerous to use the internal vector search results directly as a quality claim?
