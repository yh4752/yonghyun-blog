---
title: Why a search catalog growing from 6 to 41 articles does not finish the
  evaluation
date: 2026-11-03
type: research
project: sigak
tags:
  - Evaluation
  - Search
  - Testing
  - Tooling
  - PostgreSQL
summary: With six articles stored the smoke catalog, we created 41 articles
  snapshot, distinguishing the number of articles and the number of questions
  reviewed, and clearing the reasons why the catalog·label·execution object
  should be right and the current automatic verification gap.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-search-catalog-expansion.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
translationLocale: en
translationSource: 9aaad3d65cf28fb16cc7d766f5f9be66ab0dfc862e27df205f670650c42d2823
translationAnchors:
  - 검색-대상이-6개에서-41개로-늘어도-평가가-끝나지-않는-이유
  - 기사-41개는-평가-질문-41개가-아니다
  - 기존-파일을-덮어쓰는-대신-새-snapshot을-만들었다
  - 공개-가능한-기사를-읽는-경계를-재사용했다
  - catalogid는-필요하지만-자동-일치-보증은-아니다
  - 검증
  - 다음-사람이-이어받으려면
---

# There are 6 to 41 search targets, but the ratings do not end.

> The list of articles to be searched and the set of questions that judged the correct answers should be increased separately. creating a new catalog will preserve the previous results, and we have not conducted an extended quality assessment before reviewing the new labels.

## 41 articles are not an assessment question.

Sigak's first search assessment included six frozen catalogues and three people reviewed questions, which could be used to read labels and run searches to verify the flow of indicators and reports.

In 2026-06-05 we exported publicly available articles in PostgreSQL and created 41 catalogues. **Search and labelling lists.** The existing label is still a separate file made up of three questions and twelve explicit article judgments; twelve judgments are the number of questions and articles, and do not mean twelve different articles or twelve questions.

To move a small result to a bigger assessment, you need to prepare two things: the other text of a similar topic to the candidate should be increased and the search can look at whether the difference is different; the question and the correct answer candidate can also judge what one person must review and what they have found well; the number of one side should be increased and the assessment cannot be completed.

## I created a new snapshot instead of covering the existing files.

At the time, there was already an API-ready article export command. [Expanded design](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-05-catalog-expansion-design.md) Instead of creating a new collection feature or a new model, this command has chosen the range to fix your current DB status.

| Choice | Comfortable point. | The remaining problem. |
| --- | --- | --- |
| Replace the existing catalogue with a new list | Keep only one file. | I'm not sure which label results are on the list. |
| Use the live API list every time you evaluate | Release the latest article immediately. | The group is busy between execution. |
| New catalogs with date and ID | Comparison of previous standards and extension criteria. | To manage the file-label response relationship. |

The third method was used. in the assessment, it added to differentiating the original DB and search copies **At some point of time.** The catalog is a fixed assessment material for the objects that are labeled and does not replace the operating DB.

| The point. | The smoke | Expanded ready. |
| --- | --- | --- |
| `catalogId` | `api-ready-2026-06-02` | `api-ready-2026-06-05` |
| The Artist. | 6 | 41 |
| Catalog file | `articles.catalog.json` | `articles.catalog.api-ready-2026-06-05.json` |
| Reviewed Questions | There are three labels. | The corresponding extension label is the subsequent work |
| The location. | by retrieval graph `latest/` | afterward `expanded/` Planning first. |

`expanded/` This does not mean that the extension results are already generated. existing before new labels and execution results are verified `latest/` Planning to not cover it.

## Recycled the boundaries to read public articles.

[SearchCatalogArticleReader](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/search/evaluation/catalog/SearchCatalogArticleReader.kt) and `ArticleService.getArticles(null)` It is that the catalog export has reused the boundaries of the article service without redefining the publicability conditions as its own SQL.

[SearchCatalogFactory](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/search/evaluation/catalog/SearchCatalogFactory.kt) Choose as much as the limits specified in the read list, and the empty lists are processed as failure. in the catalog you put version, identifier, generating view, source and article information. This flow means that even the same command can change content and number. That is why you need to keep the file and identifier together if the latest DB changes.

The execution command for 2026-06-05 was as follows: a command that created the past material, and if current is executed, it is not a command to restore the 41 of the time.

```bash
cd backend
./gradlew bootRun --args='search-catalog-export --output=../experiments/datasets/raw/articles.catalog.api-ready-2026-06-05.json --limit=50 --catalog-id=api-ready-2026-06-05'
```

The real output. `articleCount` It was 41, even if I saw 26 articles in the previous projection smoke, I did not assume that the export results were the same. [Extended catalog file](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/datasets/raw/articles.catalog.api-ready-2026-06-05.json) can be checked.

This snapshot contains the seed examples and data collected together. `summaryKo` The name of the field does not guarantee that all values are Korean or a certified summary created by the actual model. The first article of the file has an English summary stored. The current factory is different to use the original explanation when there is no summary, so you should not assume that the text conditions of the previous catalogs are the same as the current export conditions.

## CatalogId is required but not an automatic matching guarantee.

If you use the same article ID, but the title, text, subtitles and topics change, the search results may be different. `catalogId` The number of articles and ID sets must be verified that they match the new catalog.The search projection to run should also be adjusted to the target.

But it is not the case that all of these conditions can be stopped by itself. [labels.mjs](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/scripts/retrieval-benchmark/labels.mjs) Check the basic form and status of the label JSON. `reviewed` Questions to evaluate each question. `strong` or `acceptable` The article must have at least one. but it does not contradict the existence of all label IDs by reading the actual catalog file. As a minimum reviewed question may be one, it is different from at least 10 required in the extension design.

The label screen should not be described as a complete blocking device. [labeling.html](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/search-evaluation/labeling.html) The other. `catalogId` If you import the label, it has a stream of notifications and search words that imports. it warns the label ID outside the catalog before export, but you can’t judge that only the file name and match it.

The next condition. **Expanse assessment procedure.** The remains.

1. Check the identifier, number, duplicate ID and required fields in the new catalog.
2. Based on the new catalogue, we create 10-15 questions and review the relevance.
3. The real status of JSON. `reviewed` Confirm that the Korean screen sign ‘Review Completed’ does not confuse the storage value.
4. Controversy the catalog ID, number and article ID of the label, and verify the objects and text conditions of the search projection.
5. At least 10 reviewed questions, such as meeting the design conditions and then run on a new result route.

More than 20 articles or 10 questions are the criteria for determining the next stage of this project. This number is not statistically sufficient assessment. The type of question and the consistency of the judgment of correct answers, as well as the candidate that has not yet been judged and the failure rate should be seen together.

## Verification

In the 2026-11-03 placement backend 344 tests·check and Node assessment tools fixture 81 passed.

Results below. [2026-06-05 Development logs](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-05-dev-log.md) In this article, Codex countered the code, file and logs, reviewed the designs and phrases, and did not run DB export or benchmark again.

| then checked. | recorded results. |
| --- | --- |
| `./gradlew test --tests 'com.sigak.search.evaluation.catalog.*'` | `BUILD SUCCESSFUL` |
| PostgreSQL readiness | `accepting connections` |
| The name is catalog export. | `catalogId=api-ready-2026-06-05` 41 articles. |
| JSON Required Field and Duplicate ID Verification | Article 41, First ID 3·First ID 16 |
| Confirm the catalogue. | 6 articles, reviewed 3 questions, express judgments 12 keep |
| The Retrieval Graph `latest/` Change confirmation. | No change of route. |
| Check the extended label file. | No files at that time. |

The first ID 3 and the last ID 16 are observations of the export order, but not the highest value of the ID. [The Label File.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/datasets/labels/search-labels.api-ready-2026-06-02.2026-06-02.json) You can see the number of articles, reviewed questions and check that each judgment is stored separately.

The completed range is to create a new evaluation target list and retain the existing material. extension catalog’s browser import confirmation, new reviewed labels and extension retrieval·graph evaluation, search objects and snapshot automatically matching checks have no verified results in this article. current status document also leaves a larger set of labels as a follow-up task.

Moreover, the six and 41 mentioned here are the article of a fixed assessment file in June. It does not mean the number of real-time lists applied the current home’s active source filter and demo exclusion policy. Even if operating data increases or exposure policies change, the past assessment file will not be upgraded.

## The next person to get

The reproduction does not end with leaving a new catalogue. the label files, the snapshot of the search objects, the text configuration and model conditions, the result files must be connected together. The biggest thing remaining now is to review the new questions and correct answers candidates and fix their execution conditions rather than to increase the number of articles.

- If the number of articles is increased and the existing question score is lower, how will we differentiate the model low and the more difficult group of candidates?
- `reviewed` How do you verify that the judgment and judgment are consistent?
- What hash or snapshot information is needed to prevent the problem of changing content even with the catalog ID?
- What files do you need to keep comparable without covering the existing results?
