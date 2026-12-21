---
title: When a small experiment belongs in an engineering portfolio
date: 2026-11-03
type: architecture
project: sigak
tags:
  - Documentation
  - Evaluation
  - Architecture
  - Testing
summary: 6 Articles·3 Question smoke results search with quality claims and look
  at the publication of how it connects Catalog and label's relationship, the
  difference between unknown and 0, the public reproduction pathway and the rest
  of the limits to the basis of implementation.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-honest-portfolio-evidence.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
  - sigak/2026-11-02-url-source-registry-and-archive-retention
translationLocale: en
translationSource: 4eeb122d51cbd643939078f0c91d0e4311bf405a9c09bff07bcb6a670b5be13d
translationAnchors:
  - 작은-실험-결과를-포트폴리오-근거로-공개하는-기준
  - 동작하는-기능을-보여줄-때-생기는-설명의-빈틈
  - 공개를-미루는-것과-주장을-제한하는-것은-다르다
  - 데이터-수가-늘었다고-평가-근거도-커지지는-않는다
  - 숫자-0을-적기-전에-무엇이-없었는가를-구분한다
  - 재현-경로와-현재-운영-보장은-나눠서-적는다
  - 검증
  - 공개-자료를-유지하는-비용
  - 코드에서-다시-볼-지점
  - 다시-설명할-질문
---

# Criteria to publish small experimental results on the basis of portfolio

> Based on the fact that the implementation has been linked and the search quality is good, each public material has left the data range, time and non-verification items together.

## Explain when showing the function.

Sigak is a service that connects technical text collection, PostgreSQL storage, keyword-vector search, and related topic signs. To show this flow in the portfolio you need to communicate not only how to run but what you have verified.

If you don’t know how many questions are in which catalogue, whether the label has been reviewed or whether the failure is an average, the reader can read a stronger conclusion than the implementation.

The direction chosen in June 2026 documentation was to clarify the publicable foundations even before creating a new label. retaining existing smoke and linking the README and demo flow, but extension benchmark claims left after reviewed label. **Contracted when removing the phrase.** dealing with it. [Documentation Planning](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/plans/2026-06-08-portfolio-demo-docs-refresh.md), [The work record.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-08-dev-log.md)

## It is different to delay and limit claims.

| Choice | Obtained | The remaining problem. |
| --- | --- | --- |
| Open up until the big evaluation ends. | Reduce misunderstanding of the results. | The route to check the already connected implementation is also delayed. |
| Set up the highest portfolio. | You can read the results quickly. | Small samples and model data conditions. |
| Discover a small artifact and cover the claim range together. | Revise the path of failure. | The limits and Myan items must continue to be managed. |

The reader followed the source and linked the material to make sure the description was right. README describes the service boundaries, the demo document guides the execution and expectation signals, and the artifact retains the input, results and warnings at the time. [The Readme Assessment](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/README.md), [Local demo flow.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/DEMO_FLOW.md)

## The number of data is not increased.

The two catalogs are different.

| Entrance | The scope | in public data. |
| --- | --- | --- |
| `api-ready-2026-06-02` | 6 articles, reviewed 3 questions | Retrieval Graph Smoke |
| `api-ready-2026-06-05` | 41 articles. | Catalog for greater assessment; separate reviewed label required |

There are 41 catalogues that can not describe the existing 3-query score as 41 article evaluation results. The article ID and catalog identifier referred to by the Label must be correct, and search in a larger group of candidates must be run again. The size of the Catalog and the size of the correct answer judgment are different information. [Do not test the data.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/README.md)

The Retrieval Artifact. `catalogArticleCount=6`, `evaluatedQueryCount=3` And there is a phrase that warns a small label/catalog. `bestObservedSystemsByMetric` It is also an item observed in that execution. If you change it to ‘generally the best search method’, the conclusion will be greater than the basis. [The real JSON](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/retrieval/latest/metrics.comparison.json)

For the same reason the number of articles on the current service increases, but the number of samples of the old artifact does not change. the current catalog and the previous review snapshot must be read separately. `2b80dd2` Fixed on commit, and the time of creation of each result can be verified within the artifact.

## Specificate the number 0 before “What’s Nothing”

The Graph Artifact `postgres vector search` The difference is specific to the question. `graphContextCoverageAtK` It is 0 `reasonCoverage` and `null` The coverage of the related items linked by the graph was observed at 0 but not changed to 0% until the proportion of situations that had no object to evaluate the reason. [Questions of origin.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/graph/latest/graph-context.metrics.by-query.json)

This difference also affects the phrase.

| state of data. | Explanations that can be used | Explanations to avoid |
| --- | --- | --- |
| Coverage `0` | The coverage of the question is 0 | The entire graph function is useless. |
| `reasonCoverage=null` | The proportion of fire. | Description of quality 0% |
| No Artifact file, failure | I can't read the basics. | Run failure rate 100% or performance 0 |
| No evaluation. | Reply Precision Testing | No mistakes. |

Here unknown is not one domain status name. if it has not yet been measured, if the current ratio is not applied, the material has not been read is to differentiate by context. `null` It is also necessary not to interpret the whole as one failure.

Backend response also retains this difference. keeps the Nullable value and also allows the Zod schema in frontend. `null` The `n/a` If you do not read the necessary artifact of the area `available=false` Graph keeps the summary and adds warning. in the API that reads existing research material, it does not change ‘no material’ to a number 0. [Backend maps](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/research/service/ResearchOverviewService.kt), [Artifact reader](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/research/service/ResearchArtifactReader.kt), [The Frontend Agreement](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/api/research.ts)

## Recovery route and current operating guarantee.

The public reproduction path allows the reader to follow the code, input, how to run, and the result connection. The range is different from the guarantee that the remote server continues to be enabled.

Sigak’s demo document is composed to first see the collection’s discovery, release, duplicate skip, failure number, rebuild each projection in PostgreSQL and then verify the search mode and graph context. in ‘results are seen’ it stops not and shows which path has been operating. the document’s observation value explains that the run date, and count can vary depending on the local DB state. [Demo Documents](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/DEMO_FLOW.md)

You should also share the original data time. the top of the research overview `generatedAt` This is the current view of the API response.Retrieval·graph section `generatedAt` It is read in the stored artifact that it has received a new response that the June experiment will not be executed again. [Visual maping code.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/research/service/ResearchOverviewService.kt)

Also, the fact that the document exists only does not verify all operating commands of the current checkout. `github-blog` The collection examples must be read along with the current source disability policy. Reproductivity must be checked again whenever the code, settings and documents change. [Current active source policy.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/README.md)

## Verification

In the 2026-11-03 placement, 344 backend·check, 70 frontend·lint/build, 81 Node assessment tools and 70 RAG fixture passed. The maping, screen, collection contracts of raw materials were reviewed and new quality experiments, operating distribution, external reader evaluations were not carried out.

README·demo·artifact JSON·mapping code also read and contradicted the description. operating service smoke was not executed again. **The present record and the current data provided.** Sharing the signs.

| Based | Check as possible. | Not claimed here. |
| --- | --- | --- |
| Retrieval comparison with JSON | Catalog 6 · Questions 3 entries range and warnings | Advantages of search in wide question distribution |
| The existing graph question JSON | Coverage 0 `reasonCoverage=null` The real case. | Precision of Graph Reasons |
| 2026-06-08 Document Work Logs | An existing artifact connection;Ancient phrase verification record | The same day service full smoke·test re-execute |
| Research Map·frontend schema | Nullable unavailable status. | Currently browsing. |

At that time graph summary also warns you not to read the public API reversal time as pure Neo4j query time, not to read the stored relation reason as independently verified fact description. [The Graph Artifact](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/graph/latest/graph-context.metrics.summary.json)

Non-testing is reviewed label extended search quality, long-term uninterrupted operation, clean running in other environments, the current distribution status. The record that there were tests carried out in the past is preserved but not changed to the results of this review.

## The cost of keeping public data.

Limiting claims makes it difficult to describe the project with a high score one; instead, the reader can see which part has been implemented and which conclusion requires more data.

README describes the current product and artifact preserves the past experiments, so you should not renew both as at the same time. If the Dataset Model and Document Contract changes, you must share the previous records that require a new basis and which can be left as well. In small MVP, this management range is accepted and does not create an open experiment platform or an automatic base audit.

## Viewing the code again.

| file | to review. |
| --- | --- |
| [README.md](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/README.md) | Location to describe the functionalities implemented and smoke-only assessment together |
| [metrics.comparison.json](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/retrieval/latest/metrics.comparison.json) | Catalog·Question Number·Viewed Maximum Price·Warning Connection |
| [graph-context.metrics.by-query.json](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/graph/latest/graph-context.metrics.by-query.json) | Why 0 and null are different in the same question |
| [ResearchOverviewServiceTest.kt](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/test/kotlin/com/sigak/research/service/ResearchOverviewServiceTest.kt) | Receiving Nullable Bases |
| [ResearchPage.tsx](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/pages/ResearchPage.tsx) | Applied fire ratio. `n/a` Conditions to indicate. |

## Question to explain again.

1. Why does the number of articles increase from 6 to 41 but the sample of existing points does not increase?
2. What is the difference between verifying functional connection with Smoke and verifying quality?
3. Coverage 0, unapplicable null, artifact unavailable in what phrase should we describe each?
4. Why should we distinguish API response generating vision from experimental artifact generating vision?
5. What do you need to verify again when the past demo commands and current source policies have changed?
6. What limits should one who is reviewing the project first know and does not misunderstand the results?

This article has written the public code and records in contrast to Codex. it has not created a user's personal understanding or direct review scope. what the employee readers can verify is the link of public design, implementation, verification, and whether independent implementation or descriptive ability does not prove instead of this material.
