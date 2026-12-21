---
title: Why related-article explanations need their own evaluation
date: 2026-11-03
type: research
project: sigak
tags:
  - Evaluation
  - Search
  - Architecture
  - Testing
summary: We evaluated the graphic context attached to the detailed screen of the
  search results as a public API. Related text links, reason-existence, search
  faults are calculated, and the smoke of three questions and why stored the
  string is not proven.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-graph-detail-explainability-evaluation.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
translationLocale: en
translationSource: a5855d409f485287c27dfb5b44c14243bdab50462dfb0fbdba83ab7676b89d5a
translationAnchors:
  - 관련-기사-설명을-검색-순위와-따로-평가한-이유
  - 기능이-바꾼-부분부터-평가한다
  - 사용자에게-보이는-공개-api를-따라갔다
  - 분모를-따라가면-지표의-의미가-보인다
  - 검색-누락과-그래프-연결은-실제로-다르게-나타났다
  - 저장된-수치에서-읽을-수-있는-것
  - 공개-응답을-평가해서-생기는-사각지대
  - 검증
  - 다음-평가에서-답해야-할-질문
---

# Related Articles Description Search Rankings and Reasons to Evaluate Separately

> If the graph improves the detail screen, the evaluation should also start on that screen. search rankings, related text links, the existence of reason string recorded and left a range that each indicator does not guarantee.

## Assess the function from changing.

Sigak's search combines the keyword-vector candidate to return the article. `graph-context` This feature does not restore the search rankings. If you add the reason enhancement feature below the relevant article title and only re-measure the search recall, it’s hard to evaluate the part actually changed.

The assessment question is divided into two stages.

- Has the search brought the relevant article to the top results?
- Does the detailed screen of the results provide a reason to link with other relevant articles?

The first question is query-to-article search assessment. the second is the article-to-article link and description information assessment. the tool addressed in this article is the initial measurement for the second. the assessment to judge the reason is accurate and useful to the reader is not yet included. [graph-aware assessment design](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-03-graph-aware-evaluation-design.md) The starting point.

## Followed the public API visible to users.

If you create a new backend internal API for evaluation, you can collect the Neo4j viewing time or relationship type in detail, but you will collect a lot of information that is not displayed on the detail screen. On the contrary, if you only record manual API calls, implementation is simple, but it’s hard to compare repeatedly and save results.

The choice was to expand the existing Node search evaluation tool.

| Method | Benefits | to take. |
| --- | --- | --- |
| Internal graph evaluation API | Check and check the internal time. | We need to maintain more API. |
| Rules and logs. | A small check up quickly. | Difficulty comparing the same conditions. |
| Open API calls in the existing runner | Real screen response agreement and result file reuse | Net Neo4j is unaccessible to time and internal causes of failure |

Top of public search. `k` Call the existing detailed API and public graph-context API for each article, and reduce the original response to the required field. [graph-runner.mjs](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/scripts/retrieval-benchmark/graph-runner.mjs) The order is the following.

```txt
reviewed 질문과 관련도 라벨
  → 공개 검색의 상위 k개 기사
  → 각 기사 상세: 기존 relatedArticleIds
  → 각 기사 graph-context: 관련 이유·주제
  → 질문별 지표와 요약·원시 실행 기록·보고서
```

In the same start article set compares the existing related ID lists and graph contexts. The graph is attached and the search system does not create another one. `stored_projection_reason` This means that you have read the original reason in projection, and it does not mean that you have independently verified the content.

## Following the indicator, you see the meaning of the indicator.

One answer to one question. `P` The man. `strong` or `acceptable` It is the article identified as an aggregate of IDs. public search top `k` Dog ID. `S` The identity that is connected in this context. `G` Let’s say, the duplicate ID is only one time, except the ID that goes to yourself in one context.

| Indications | The Mole / Mole | Answering Questions |
| --- | --- | --- |
| Search Positive Coverage@K | `S` In Positive / Total `P` | How many related articles have the search received? |
| Related Baseline Coverage@K | The list of existing related IDs indicates positive/full `P` | Are you linked to the graph without a reason? |
| Graph Context Coverage@K | Graphic contexts indicate positive / whole `P` | Does the detailed graph link contain related articles? |
| Graph Reasoned Coverage@K | Not empty reasons with graph positive / full `P` | Is there any reason for this connection? |
| Reason Coverage | Graph Positive / Graph Positive | How much is the proportion of positive links found? |

from here `@K` Back to the list of related articles. `k` It doesn’t mean cutting with a dog. read the contents **The department.** Public search for top. `k` The condition is that you have chosen as a dog. the calculation is done together with the relevant IDs obtained from those contexts. [graph-metrics.mjs](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/scripts/retrieval-benchmark/graph-metrics.mjs) It is a point to verify the actual discharge and removal.

`Graph Context Coverage Among Search Hits` The graph is linked to the positive that has entered in the search. the graph is linked to the positive in the search's top results, so Graph Context Coverage and the values are not contradictory because some positive is missing in the search but can be linked to the relevant objects of other articles.

## Search failure and graph connection actually appeared differently.

[Question Results](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/graph/latest/graph-context.metrics.by-query.json) of `graph rag failure` When you see the difference.

```txt
라벨 positive:             4, 1
공개 검색 상위 5개:        4, 23, 2, 20, 19
검색에 들어온 positive:    4
검색에서 빠진 positive:    1
그래프 관련 positive 수:   1
그중 검색에도 있던 수:     0
```

Search coverage `1/2` Grafik connects a positive one. `1/2` But, the object is not overwhelmed with the positive in search. so among-search-hits coverage `0` The article 1 missed in search can be found as the relevant subject of other articles, even if it has not been a starting article to read the context directly.

`searchMissedPositiveIds` The reason to leave is here.To judge where to fix the search and graphs, you must first share whether the article was in the search results, or if it was linked in the context of other results. With one small example, you can’t conclude that the graphs solve the search failure generally.

## What can be read in the stored numbers.

Posted in 2026-06-04 [The file.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/graph/latest/graph-context.metrics.summary.json) Three questions, `k=5` The result.

| Indications | The price at the time. |
| --- | ---: |
| Search Positive Coverage@5 | of 0.6667 |
| Related Baseline Coverage@5 | of 0.3333 |
| Graph Context Coverage@5 | of 0.3333 |
| Graph Reasoned Coverage@5 | of 0.3333 |
| Reason Coverage | 1 |
| Public Context Collection Failure Rate / Empty Context Rate | 0 / 0 |
| Graph-context Open API Reverse Time | about 33,53ms |

Graph Context Coverage `0.5`, `0.5`, `0` The average value is the same as the coverage of the existing related ID list. This execution does not show that the graph has linked more relevant articles. It records separately that there was a reason string on some positive connected.

Reason Coverage `1` The third question is not graph positive, the scale is 0 and the value is 0. `null` This is the sum. `null` The price of two questions. `1`, `1` The average. therefore, it should not be read in the sense that you have an explanation of all articles or all relationships. the reason check confirms that the string is not empty but does not determine whether the phrase is faithful to the original.

Topic Context Coverage also sees if there is a topic or a shared topic. It is not included in the score whether the topic is accurate, whether the synonyms are well connected, or whether it has been helpful to the reader.

## Public response assessment.

Failure and empty contexts are recorded separately. network errors, HTTP failures, wrong answers `FAILED` HTTP response is valid, but if the reason and topic layout are both empty, it is empty context. [Open API Client](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/scripts/retrieval-benchmark/graph-client.mjs) There is this difference.

But the backend changes the Neo4j search error to an empty public context. The evaluation tool is not able to see if it is empty because of the disorder and does not relate to it. `0` This is why you should not use Neo4j as evidence that there was no disorder at all. To see the public response and storage status together, more internal diagnostic information is needed.

Time follows the same limit. `averageGraphLatencyMs` The graph-context requests are from the beginning to the time you read JSON. It includes network and Spring processing, etc., and it does not include the previous article detailed viewing time or the entire page rendering time. Net Neo4j query time or user page delays can not be changed to p95.

## Verification

In the 2026-11-03 settings, 81 Node fixture and 344 backend tests and checks of the search graph tools passed. indicators and response contracts were checked and no new assessments were carried out for real graphs and search engines.

The number of this article. [2026-06-04 Development logs](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-04-dev-log.md) In the process of writing, Codex supported basic contrast, draft writing and phrase review. The tables below are recorded at the time running and distinguishes from the re-evaluation of the current code.

| At that time executed. | recorded results. |
| --- | --- |
| `node --test experiments/scripts/retrieval-benchmark/*.test.mjs` | 81 passes, failure 0 |
| Elasticsearch·Qdrant projection | Each of them has 26 vectors. |
| Neo4j projection | Article 26, Subject 18, Subject Relationship 36, Article Relationship 10 |
| by runner `--systems=public --include-graph-context --k=5 --limit=20` and | Questions 3 Execution records·Question Indicator·Subscription·Rapport Generation |

This is also a key difference. the frozen catalog of the label file. **6 Articles** This is `catalogId=api-ready-2026-06-02` The real graph smoke project. **26 articles.** As in article 23 of the above example, the outcome from the label catalog also appeared on the top list. `catalogArticleCount=6` It is the value recorded by the standard information on the label, and it is not a guarantee that there were only six search objects at the time of running.

In this condition the link of the known positive can be counted, but it cannot be seen as a result of sufficiently judging the relevance of articles outside the catalog. The six separate articles strict retrieval comparison execution and the target scale and the embedding conditions do not directly link the score. [The recorded report](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/graph/latest/report.md) The smoke limits, label hashes, start articles choose the way and why leaves the source together.

Currently confirmed is that the evaluation tool is running according to the public API, and leaves the breakthrough and failure as a result. The greater reviewed set of questions, the judgment of reason for human relationships, user efficiency and controlled delay comparison are non-verified.

## Questions to be answered in the next assessment.

If the coverage is equal and there is a reason, it can be helpful to read.To verify that possibility, you must go further from the stages of the stored phrase.For the same relationship, you must consider separately whether the reason is accurate, or if it is more helpful to judge than when you show only the relevant title.

- What is the difference between the proportion of reason not empty and the proportion of reason in fact?
- What are the graphic contexts adding more information than existing related lists in the same search starting point?
- What is the difference between the search objects and the frozen catalog?
- What more operating information is needed to link the cause of empty public response to the evaluation file?
