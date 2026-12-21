---
title: Why PostgreSQL is the source of truth and Elasticsearch is a projection
date: 2026-05-28
type: deep-dive
project: sigak
tags:
  - Search
  - PostgreSQL
  - Elasticsearch
  - Architecture
summary: Fix the reasons and implementation boundaries that are placed in a
  projection store that can be re-created in PostgreSQL without writing the
  search index as the original storage.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-28-postgres-source-of-truth-elasticsearch-projection.md
relatedPosts:
  - sigak/2026-05-27-dev-log
  - sigak/2026-05-28-flyway-adoption
translationLocale: en
translationSource: 54aece2cadc11d1a950d8432953e14659557c7770a040595b8a5ca97161f0deb
translationAnchors:
  - postgresql은-원본으로-elasticsearch는-projection으로-둔-이유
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

# PostgreSQL is original, Elasticsearch is Projection.

> A line summary: Sigak kept PostgreSQL as a source of truth without leaving the article original to Elasticsearch. Elasticsearch used only as a playable projection store for keyword search, making it possible to re-create from the original data even if the index is broken or mapping changes.

## background and problem.

Sigak is a project that collects AI and software news, uses summaries and topics and related articles to expand to search/RAG flow.

```txt
PostgreSQL
-> Elasticsearch keyword index
-> Qdrant vector collection
-> Neo4j graph projection
```

The most dangerous option here is to treat all storage as an original. Elasticsearch also has article payload, Qdrant also has payload, PostgreSQL also has article, it seems that data is rich. but what storage is the final standard.

For example, change the search index mapping or adjust the analyzer to delete the Elasticsearch index. If Elasticsearch is original, this task is at risk of data loss. On the contrary, if PostgreSQL is original and Elasticsearch is projection, the index must be deleted and re-created.

Sigak's goal is not to attach a lot of search storage, but to describe the recoverable data flow even in small MVPs. So the core of the first search infrastructure task was not "I attached the Elasticsearch" but "How far I would trust the Elasticsearch."

## Choice and Decision

| Choice | to be | Benefits | The limits |
| --- | --- | --- | --- |
| Use Elasticsearch as an article storage | Put the article document in Elasticsearch and the API responds here. | Search and search is simple. | The original/index boundary is blurred and the recovery description is difficult when schema changes |
| Use of PostgreSQL. | Filtering of keyword in PostgreSQL | Rescue is simple. | Keyword/vector/graph projection scalability |
| PostgreSQL source of truth + Elasticsearch projection | Repeat the Elasticsearch index based on PostgreSQL article | Recoverable and applied the same principle to Qdrant/Neo4j | Rebuild endpoint and synchronization boundaries. |

Sigak chose the third way.

```txt
PostgreSQL API-ready articles
-> ArticleSearchProjectionRebuildService
-> ElasticsearchArticleSearchProjectionIndexer
-> sigak-articles-v1
```

Elasticsearch is a storage for creating a quick keyword candidate. article's final status, whether API-ready, current enrichment standards are left in PostgreSQL.

## and the

The core `POST /api/internal/search-projections/articles/rebuild` is .

`ArticleSearchProjectionRebuildService` Read the API-ready article according to the same criteria as the public article API.

```kotlin
val documents = articleService.getArticles(null)
    .map { article -> article.toProjectionDocument() }
articleSearchProjectionIndexer.replaceAll(documents)
```

The important thing here is that the rebuild input is not the raw table directly viewing. `ArticleResponse` The search projection is created from the article criteria that users can see because if an article has not yet been published or has no current enrichment mixed in the index, the public search results may be trembling.

`ElasticsearchArticleSearchProjectionIndexer` Check whether the index exists, otherwise create mapping and then save article document.

```txt
ensure index exists
-> create mapping if missing
-> PUT /sigak-articles-v1/_doc/{id}
```

The initial mapping indicated only the required field.

- `title`, `summary`, `whyItMatters` Search for text
- `topics`, `primaryCategory`, `eventType` Keyword character search/filter candidate
- `importanceScore`, `relatedArticleIds` Ranking and graph-aware flow.

MVP initially started with bulk API instead of article-specific PUT. the number of seed articles was small, and the first thing to verify was because it was the flow "read in PostgreSQL and play as Elasticsearch" rather than performance.

## The Trade.

The advantage of this method is the possibility of recovery.The Elasticsearch index is broken or mapping changes can be re-created on the basis of PostgreSQL article.Therefore, as search storage is not treated as source of truth, Qdrant and Neo4j can be extended to the same principle.

Instead, complexity increases. rebuild endpoint is needed, and mapping between article response and projection document is also required. there is a problem that the search index can stale more than PostgreSQL.

Sigak is a portfolio MVP, and to explain the reliability of search/RAG systems, you must be able to say "how to recover when search storage fails."

## Verification

In this article writing session, the test and smoke check were not performed again. `topic-queue.md` This is a check-in on Dev-Log.

| Verification | The recorded result. |
| --- | --- |
| `POST /api/internal/search-projections/articles/rebuild` | The first smoke. `indexedCount=5` Checked |
| Elasticsearch `_count` | The first smoke. `count=5` Checked |
| Local demo flow. | After the collection, the API-ready article has been increased to six Elasticsearch rebuild `indexedCount=6`, `_count=6` Checked |

The initial verification focused on verifying whether the projection rebuild itself works, and later demonstrated that up to six articles added to the collection were colored by the same principle.

## What I Understood

The difference between Source of Truth and Projection Store is not the question of "where the data is" but the question of "where it can be recovered based on".

Elasticsearch also has a document that looks like article, but in Sigak the document is not an original. it is a copy converted for search. Keeping this limit can delete and re-create search storage, and the public API response criteria can also be fixed to PostgreSQL.

## AI and review boundaries

This article `topic-queue.md` Codex was responsible for the structuring and drawing of the text, and verification facts used only the commands and results recorded in the existing document. In this writing session no new backend test or Docker smoke was run.

## See the code again.

- `backend/src/main/kotlin/com/sigak/search/projection/ArticleSearchProjectionRebuildService.kt`
  - PostgreSQL API-ready article to a projection document.
- `backend/src/main/kotlin/com/sigak/search/projection/ElasticsearchArticleSearchProjectionIndexer.kt`
  - Elasticsearch is responsible for the creation and storage of documents.
- `backend/src/main/kotlin/com/sigak/search/config/SearchInfrastructureProperties.kt`
  - Link the index name and subsequent Qdrant/Neo4j settings to the same search infrastructure settings.
- `infra/docker-compose.yml`
  - PostgreSQL, Elasticsearch, Qdrant, and Neo4j are provided as local projection experimental environments.

## Interview Questions

1. Why did you not use Elasticsearch as a source of truth?
2. What is the possibility of rebuild when a Projection store is broken?
3. Why should I index API-ready article?
4. Why did I not use the Elasticsearch bulk API in the initial implementation?
5. What order can I recover when Elasticsearch mapping changes?
6. How can I apply the same projection store principle to Qdrant and Neo4j?
7. How can I observe or relieve the trade-off that a Projection store can be stale?
