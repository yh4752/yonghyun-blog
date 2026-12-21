---
title: Keeping original articles in PostgreSQL and making Neo4j rebuildable
date: 2026-11-03
type: architecture
project: sigak
tags:
  - Database
  - PostgreSQL
  - Architecture
  - Backend
  - Search
summary: Articles relationships are projected in Neo4j but kept PostgreSQL as an
  original. The limit of reading the relationship document, the cost of complete
  reconstruction, the graphic disorder does not prevent the detailed text from
  fixing the API design and verification limits.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-postgres-neo4j-projection.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
translationLocale: en
translationSource: 4de5855683e678e02223c4bd6ff51751999703583a3c709404d04999985909b0
translationAnchors:
  - neo4j를-다시-만들-수-있게-두고-기사-원본은-postgresql에-남긴-이유
  - 관련-기사-id만으로는-관계를-설명하기-어렵다
  - 그래프-기능을-한-번에-넓히지-않았다
  - 원본에서-그래프-문서로-바꾸는-경계를-만들었다
  - 전체-재구축은-복구를-단순하게-하고-비용을-남긴다
  - 상세-본문과-그래프-문맥의-실패-범위를-나눴다
  - 검증
  - 다시-설명해-볼-질문
---

# Re-create Neo4j and why the original article is left in PostgreSQL

> The source of the article and the relationship is in charge of PostgreSQL. Neo4j makes a copy for the relationship to be viewed, and the failure of the search is processed in the additional information on the detailed screen.

## It is hard to explain the relationship.

Sigak is a service that collects technical texts and provides search and summary. article details also contain a list of related texts. If you show the ID and title of the relevant texts, it is possible to move, but it is difficult to know which two texts share the topic and why they are connected.

PostgreSQL already had a structure that saved the relationships between articles, topics, articles and reasons. The first range of the introduction of Neo4j was to look at these data in graphic form to enhance the detailed screen. It didn't even include the ability to extract new relationships into LLM or generate answers according to graph. [Design documentation at the time.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-03-neo4j-graph-projection-design.md) This boundary is set.

The first thing to define here was the responsibility of the storage. If the title of the article changes or the reason for the relationship is changed, if it becomes unclean which side is original, the synchronization problem is greater than graph searches. Sigak also retained the principles applied to Elasticsearch and Qdrant in Neo4j. The original is one PostgreSQL, and the rest of the storage is a projection re-creating from the original.

## Not expanded the graph function at a time.

In the design compared the next approach.

| Accessed | What can be checked. | Increased burden together. |
| --- | --- | --- |
| Projects the stored relationship and look at the internal API | Graph Rescue, Relationship Reasons, Restoration Results | Copy of the update and search failure processing. |
| Projections and public details. | Check the relationship on the user screen. | Storage·search·public DTO·screen and disorder processing at once verified |
| Design from Graph Assessment | Direct connection with the research indicator. | No projection, difficulty separating the cause of entry and failure |

The first implementation chose the first approach. In the internal API, we checked the number of nodes and contextual searches and then connected to the public detail screen. Thus, the stored relationship is not viewed and the relationship itself can share the inaccurate problem. But Neo4j did not perform a comparative experiment that it was faster or more useful than PostgreSQL's relationship searches. First, it was the choice to check the storage and search flow and put the responsibility of the original in one place.

## We have created a boundary that changes from the original to graphic documents.

The flow is the following.

```txt
PostgreSQL: 기사 / 주제 / 관계와 이유
  → ArticleGraphProjectionReader
  → 그래프 전용 문서
  → Neo4j: Article / Topic / HAS_TOPIC / RELATED_TO
  → 내부 문맥 조회 → 공개 graph-context 응답
```

General article Reply DTO has not been reused. screen `ArticleResponse` The relevant article ID has no reason for the relationship and no type of relationship. Graph rebuilding requires that information, so a dedicated reader read the entity's related data and turns it into a small document.

[ArticleGraphProjectionReader](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/search/graph/ArticleGraphProjectionReader.kt) After reading the publicable article, it creates that ID set. The point of arrival of the relationship is also placed in the document only when it belongs to this set.

```kotlin
if (targetArticleId !in apiReadyArticleIds) {
    null
} else {
    ArticleGraphRelationDocument(
        sourceArticleId = articleId,
        targetArticleId = targetArticleId,
        relationType = relation.relationType.name,
        reason = relation.reason
    )
}
```

It is a condition that the relationship exists in the original only because it does not allow private objects to be drawn into the graph. The subject removes the front-back emptiness and uses the name changed to a rumor as an identifier. `Graph RAG` Come `graph rag` Together but `Graph RAG` Come `knowledge graph` It is not combined with the same topic. the work linking synonyms and Hanoi expressions does not guarantee this normalization.

Neo4j saves article metadata like title·source and topic·relation reasons. original text, summary specialization, embedding vectors are not placed in the graph document. the data showing the article itself is read from PostgreSQL boundaries, and the graph improves the connection context.

## The entire reconstruction simplifies the recovery and leaves costs.

[The Neo4j Index.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/search/graph/Neo4jArticleGraphProjectionIndexer.kt) It creates a unique limit on the article ID and regulated subject name. after one Neo4j writing transaction exists `Article`·`Topic` Delete the nodes and re-writ article, topic, relationship.

It is a way to restore the entire copy with the current original without having to play the individual change event. Relationship scheme or subject regulation has changed, it uses the same path. If the number of articles increases, the total rebuilding costs will also increase. Current implementation turns the relationship with the document and sends the query so it should not be interpreted as a structure that has proven large-scale performance.

There is also a prediction for the extinction range.Cypher `Article` or `Topic` Remove the nodes with labels. As now, it is simple to use the data base for Sigak projection, but to put graphs of other services together requires a separate namespace or deletion range.

Moreover, this transaction corresponds to the rebuilding range within Neo4j. PostgreSQL writing and Neo4j update do not link into one distributed transaction. While storing the original and then renewing the copy, it remains possible to see data from different times. `rebuiltAt` Status, numbers are information that verifies the process, not a device that guarantees real-time matching. [Restoration Service](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/search/graph/ArticleGraphProjectionRebuildService.kt) It records failure in the response and does not modify PostgreSQL original.

## The scope of failure and graphic scope.

When attached to the public screen, there was also a way to add graph fields to the existing article response. `ArticleResponse` The list, search, details and related articles are shared by a series of reviews. Due to the detailed screen’s additional information, instead of increasing the contracts and search costs of all uses, we created a separate API.

```http
GET /api/articles/{id}
GET /api/articles/{id}/graph-context
```

Separate requests leave the task of combining the relevant article and reason for the relationship on the screen with ID. Instead, graphic response shows the text independently even if it is late or empty. Frontend does not call the internal diagnosis API directly. Public response contains the reason for the relationship and the shared topic and the internal viewing time and the type of relationship is missing. [Comparison of public design.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-03-public-graph-aware-article-detail-design.md) If you see, you can check the number of requests increased and the exchange of response contracts preserved.

[ArticlePublicGraphContextService](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/article/service/ArticlePublicGraphContextService.kt) First check if the article is available in PostgreSQL. if there is no article `404` If there is an article that has no graph nodes or if a runtime error occurs in the graph search, the empty context will be returned.

```json
{"articleId":4,"relatedArticleReasons":[],"topics":[]}
```

You can continue to show the text, but it is difficult to distinguish whether the search has failed or not when you only see public responses. Operating diagnosis and description Quality assessment requires a separate basis. `reason` The fact that it came out on this screen does not guarantee that the phrase is true.

## Verification

In 2026-11-03 placement, 344 backend tests and check, search and graph tools have passed 81 Node fixture. false dependency and test DB's contract inspection, operating Neo4j reconstruction or disorder/rehabilitation is not the result of a new run.

below [2026-06-03 Development logs](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-03-dev-log.md) The numbers of this table are derived from past records and differ from the re-evaluation of current code.

| then checked. | Recorded results and interpretations. |
| --- | --- |
| Backend Testing | Graph focused and complete test/check success, boundaries and return verification |
| Reconstruction and counterfeit. | Article 26·Theme 18·HAS\_TOPIC 36·RELATED\_TO 10, Compatibility of Answers and Storage Numbers |
| The Internal Section 4. | Related Articles 1·5 and reasons for saved, check the context |
| Open tournament | Relationship Reasons Return, Except for Internal Timings, Public Response Range Check |
| Article 999·0 | 404·400 each, whether there is and ID verification |
| Neo4j is over. | Revenue of empty arteries, reduced assistance information in disorders |
| The frontend test | 6 files, 33 tests and lint/build passes, then screen return check |

The command executed at that time in the backend is as follows: This setup distinguishes the full check and time.

```bash
./gradlew test --tests 'com.sigak.search.graph.*'
./gradlew test
./gradlew check
```

The renewal. **2026-06-03 First implementation policy** After that, the collection automation has been extended to renew Elasticsearch·Qdrant·Neo4j when there is a new storage or projection recovery needed. [CollectionAutomationService](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/CollectionAutomationService.kt) You can see that the initial manual policy is not described as the current operating policy.

In the creation process, the document designed with Codex, countered the current code and past verification records and reviewed the designs and phrases. In this creation, the actual Neo4j disorder, recovery, simultaneous renewal, large-scale reconstruction is non-verified. The person review of the reason of the relationship or the effect given to the user was also not proven as the above smoke.

## Question to explain again.

The word that the original and copies are shared is clear to describe as a recovery path rather than the storage name. even leaving Neo4j should be able to reconstruct it in relation to PostgreSQL's articles, and the copy errors should not be broken into the loss of the original.

- If the point of arrival of the relationship is not confirmed, what information can we get out?
- What are the criteria to move to the refinery when the total restructuring cost increases?
- Where will you distinguish between the absence and disorder of normal relationships when an open API returns an empty context?
- How will we verify the accuracy of the existence and reason of each string?
