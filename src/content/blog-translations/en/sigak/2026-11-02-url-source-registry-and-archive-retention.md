---
title: Why sources are registered by URL and existing articles are retained
date: 2026-11-02
updated: 2026-12-19
type: deep-dive
project: sigak
tags:
  - Backend
  - Collection
  - PostgreSQL
  - Architecture
  - Testing
summary: "I moved source registration into the database. Pausing collection or changing homepage visibility now preserves articles, summaries and cost history."
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-02-url-source-registry-and-archive-retention.md
relatedPosts:
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
  - sigak/2026-05-31-collection-failure-evidence
sourceRepository: https://github.com/yh4752/sigak
translationLocale: en
translationSource: 1dbe191bd8aed043801c4f7b074ae0f19d88f8a162fda63fa225f646caf98c62
translationAnchors:
  - 출처를-url로-등록하고-기존-기사는-보관하도록-바꾼-이유
  - 배경과-문제
  - 제약과-선택지
  - 구현-url을-등록한-뒤-검토하고-활성화한다
  - 코드에는-수집-방식-db에는-출처별-설정
  - 등록과-활성화를-나눈-이유
  - 검증한-설정이-바뀌면-이전-결과를-그대로-쓰지-않는다
  - 기존-기사는-삭제하지-않고-수집과-노출을-중지한다
  - 홈-정리와-원본-삭제는-영향-범위가-다르다
  - 홈은-출처-이름-대신-db-상태를-따른다
  - 검색-저장소도-기존-기사를-유지한다
  - 수집-설정을-바꿔도-유료-요약-이력은-그대로-둔다
  - 검증
  - 이번-설계에서-배운-점과-남은-일
  - 수집을-멈추면-기존-글도-숨겨야-할까
  - 코드에서-판단-근거-확인하기
  - 작성과-검토-범위
---

# Why registered the source to the URL and changed the existing articles to be stored

> Source settings live in PostgreSQL so I can change them without redeploying. Articles removed from the homepage retain their text, summaries and job history.

## Background and problem

Sigak is a service that collects technical texts, and the reader creates AI summaries when he first opens the detailed screen and then saves and uses them again. Two problems have been revealed in the process of shrinking the source to Toss·Uahhan Brothers·NAVER D2 to help you read development trends and practical experiences.

To change one source, I had to modify Kotlin's collection list. `news_sources` Every time I added a new blog, I had to fix and distribute the feed address and permissible hosts, the text extract rules together.

Though the collection object was changed, the home had a previous article and a demo. I had to determine how to deal with 238 real articles and 5 demo from the existing sources. The existing real articles were also linked to six summary tasks. Now it was necessary to distinguish from whether the requirement to fix the text can lead to the deletion of the stored article and the paid call history.

The goal was to make it easy to change the source and to keep the data already accumulated. If you are thinking about setting changes and data storage while operating RSS collectors or external collaboration services, you can refer to this time shared registration, verification and storage boundaries.

## Constraints and options

Spring Boot is responsible for the collection, storage and public API, and the structure that uses PostgreSQL as the original storage has been maintained. FastAPI is responsible for AI/RAG calls. In the process of registering the source or verifying the text, it does not call the paid AI. The real summary was required to enter in detail and share the storage results, and the app accumulated $4 stop policy had to be maintained within the approved total of $5.

The source management methods compared three things.

| Method | to obtain | The remaining burden. |
| --- | --- | --- |
| Code list or administered by YAML | Rescue is simple and change to Git tracking possible | The code list requires distribution, and YAML also needs to apply, restart and manage DB synchronization. |
| DB Registration and Operating Command | The possibility of re-distribution of the service without continuing operation. | Required existing data transfer, verification status, setup version management |
| The web manager. | Managed on the screen. | In addition to the logic of registration, it must be implemented to the certification, authority, screen and public writing limits. |

I chose the second. If you set up to the existing PostgreSQL and manipulate it with operating command, you didn’t have to redistribute the service that is running. Administrator screen was delayed back. In the current scale, it was better to connect registration, verification and interruption first than creating screen and authentication.

It was not enough to only transfer the URLs to DB. I had to define with which settings it was verified, whether it can be collected now, and how the work that was ongoing while stopping the source was to be processed.

## Registering, reviewing and activating a URL

### Collection logic in code, source settings in the database

The code contains a collector that reads the formats like RSS/Atom and a common text extract algorithm. the URL of the individual site; the permissible host; the location of the text `news_sources` to manage.

The source set up according to the role.

| Role | The main field. |
| --- | --- |
| Identification | DB ID, fixed `source_key` Sign Name |
| Accessed | `site_url`, `feed_url`, `allowed_hosts` |
| Extraction of | `body_mode`, `body_selector`, `exclude_selectors` |
| The collection state. | `collection_enabled`, `validation_status` |
| Verified tracking. | `config_version`, `validated_config_version`, `validated_at` |

The name and identifier were also separated. previously, the name was changed to the English identification string slug and found the storage source. the name could be overlaped with the same default value and if the name was changed it could be another source. the fixed key created when registering was collected from the collection to the storage, and the DB ID (FK) of the source referred to by the existing article was left as well.

Real `SourceRegistry` Now returns the collected items from the sources read in DB.

```kotlin
fun sources(): List<NewsSource> =
    store.all().filter { it.collectable() }.map { it.asNewsSource() }
```

`collectable()` The validated setup version must match the current version and also have a feed URL.

### Why registration and activation are separate

The operating flow of the new source is the following.

```txt
블로그 또는 피드 URL 입력
  -> 비활성 출처 등록
  -> 피드 탐색·최근 글 최대 3건 검사
  -> 본문 처음·중간·끝을 원문과 대조
  -> 필요하면 피드·호스트·본문 위치 설정 후 재검증
  -> 운영자 활성화
  -> 다음 자동 수집 회차에 반영
```

Operating Command. `register/check/configure/enable/disable/list` The new URL. `register` The sampling continues to check but does not activate the automatic collection. Activation requires the verification success of the current settings and the original sample verification. If the verification results are old or the settings have changed, the activation is refused.

The HTTP response has not been correctly brought to the text that it has succeeded. RSS’s long text can be an introduction. HTML’s chosen area may also mix a list of relevant articles or authors’ introductions.

The real three sources did not deal in the same way.

| Source | The chosen route. | Confirmed and fixed. |
| --- | --- | --- |
| Toss Tech | Specialized Feed Used in Auto Review | The original sample and counterfeit feeds. |
| the brethren. | PAGE | `.post-content-body` Except for the widget. |
| NAVER D2 | FEED_FULL | Rendering originals and feed samples counter after using feed specialists |

The D2 original was verified as a browser when registration review. Automatic collection read the feed and does not run the browser.

Comparing the original TOS. `aside` I found that the content inside the emphasis box was missing. it was seen as an unnecessary area and because of the rules that tagged removed, the processing conditions and assessment criteria were missed. `aside` Remove the row removal rule and fix the widget to set out.

The feature “Register to the URL” does not guarantee the accurate collection of all sites. Standard feed and supported text are processed in common pathway. Unsuitable site shows the operators the necessary settings and reasons for failure. `BODY_LINK_LIST` The sample passing is not a guarantee of completeness for all the future articles.

### Revalidating after a configuration change

If you change the location or permissible host, you cannot continue to trust the previous verification results, so add the version to the settings and save the verified version separately.

The version is also used when the collection stops and article storage is overwhelmed.Only checking whether it is active when you start the collection, the work that you have stopped the source afterwards can save the article late.To prevent this, also lock the source line in the article storage transaction and check the current version and whether it is collected.

```txt
수집 시작: 출처 A, 설정 버전 5
운영 중지: 출처 A, 설정 버전 6, enabled=false
이전 작업의 기사 저장: 버전·활성 상태 불일치로 거부
```

Even if the external requests you have already started may end, it will not allow you to save the new article as a suspended setting. The structure that keeps the DB line locked while waiting for an external HTTP response is avoided and checked again at the time of storage.

The operator also applied access restrictions to the URLs entered. Feed navigation, feed reading, text reading use a common path to verify approved HTTPS hosts and public IPs. It was necessary to limit where the server can request as easy to make the URL registration. No feature to avoid login or bot blocking was added.

## Pausing collection and display while retaining existing articles

### How hiding articles differs from deleting source data

There was also a choice for data processing.

| Method | Home Cleaning | Link to search. | The work-to-going work. |
| --- | --- | --- | --- |
| Remove the article. | Possible | Disappeared | Connected data can be deleted. |
| Except at home. | Possible | Keeping | Continued, but the previous collection continues. |
| Resource collection stop + home except + data storage | Possible | Preserve the real text. | Keeping |

The goal was to shrink the source to read in the future, and there was no reason to delete the existing records.

Currently, the scheme defines that if you delete the article, the linked summary work will also be deleted together.

```sql
article_id bigint not null references articles(id) on delete cascade
```

If you delete an article from this scheme, the linked work history will also disappear. You lose the basis to explain what work you have called, what results you have received, and what work you have not confirmed the cost.

The budget. `summary_budget` It is a separate table, so it is not that the accumulated differentiation is initialized only by article deletion. the problem is that individual calls to explain differentiation will lose input, state and outcome. to reuse the summary and track differentiation intake, we had to leave individual work records.

### Using database state to decide what appears on the homepage

If you have changed the collection to the DB registration method and then fixed the name of Toss, Brothers and Sisters, D2 again on the screen, you will need to repair the screen code when adding the next source.

Spring is now. `collection_enabled` The `ArticleResponse.sourceEnabled` Home shows this value as true only real text post view down line. If the same view, it uses article ID down line.

Below is the part that traces the rules of display in the real home code.

```ts
const realArticles = articles.filter(
  (article) => article.summaryProvider !== 'curated-seed',
)

const latestArticles = realArticles
  .filter((article) => article.sourceEnabled === true)
  .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || b.id - a.id)
```

`curated-seed` The demo is the value that indicates the source of the demo summary. the demo is excluded from home and home search. the real storage articles are left in search, the search results are rearranged to the latest line of the home, without keeping the server-related order.

```txt
수집 중지된 실제 기사
  ├─ 새 자동 수집: 제외
  ├─ 홈 최신 글: 제외
  ├─ 검색·직접 링크: 유지
  └─ 본문·요약·작업·예산 기록: 유지
```

Unknown `ARCHIVED` The state or article-specific storage table has not been created. If you change the source to inactive, the stored data except in the home will be kept in the same way. If you reactivate the source, the existing text will be the subject of the home display. The collection continues and only in the home is hidden if there is a requirement, etc., the collection state and exposure state must be separated.

### Retaining existing articles in search stores

Elasticsearch·Qdrant·Neo4j is a search and relationship storage that can be re-created in PostgreSQL. the home has been reduced to 50 to three storages, not reduced to 50. it has maintained a total of 293 to search for real posts stored and read existing relationships.

This change is home display policy and has not been solved to page differentiation or transfer volume optimization of the list API. The existing tab cache can even show the previous active status until the next list renewal. The current list freshness standard is 60 seconds.

## Preserving paid summary history across collection changes

Source registration, sample checking, text assurance do not use paid AI. The reviewed feed specialists can be saved with the article and used later, but the fact that the text is ready does not mean a summary generating request.

```txt
자동 수집 -> 기사·본문 저장 -> 검색 반영
독자의 첫 상세 진입 -> 비동기 요약 요청 -> 결과 저장·공유
```

For the reason that you have changed the source or selector, you do not cover the previous text and summary, or re-create the paid summary. You use the same cumulative budget even if you read the existing article and request the first summary.

No confirmation of the results. `UNKNOWN` The work also leaves the same. it is not possible to establish that there was no surplus that did not get the result, so it has kept the existing policy that does not automatically re-price or refund the retention rate.

The boundary to be kept in this structure change was between “Change the operating settings” and “Execute a new paid task.”The command to manage the source was also configured to turn off and run the automatic collection, original worker, paid summary in separate processes.

## Verification

The below. **2026-11-02 Results recorded in the implementation·distribution session** This article is not the result of collecting or paying summary. [The same date of development.](https://github.com/yh4752/sigak/blob/38537b113c102d85a0fcca532e161c1366b91656/docs/blog/2026-11-02-dev-log.md) In and, in the writing process countered the implementation code and stored verification material.

| Verified items. | The observation result. | Confirmed scope |
| --- | --- | --- |
| Active source and home. | 20 Toss, 10 Brothers and Sisters, 20 D2 | Home Except for Demo. |
| The data. | Real articles 238·Demo 5 stored, 6 resumed work of existing sources maintained | Remove instead of collecting. |
| 6 Official Resources Requested | Choose 0·fetch 0·except 6 | Request does not restore disability. |
| A real automatic collection. | Source 3 · Discovered 50 · Double 50 · New 0 · Failure 0 | Three Sources Choice and Repeat Processing |
| Search Relationship | ES·Qdrant·Neo4j 293 each | retain data. |
| Searching for archive. | The Legora article on OpenAI is displayed as the first search results | Find the real text. |
| Conservation comparison. | 7 tables compared with existing column-way hash match. | Intended register settings change and differentiate existing data storage |
| Budget before and after | Unchanged at 11 calls, $0.22 reserved and 1 UNKNOWN | 0 new paid calls while pausing collection and updating the homepage |

The $0.22 is a conservative estimate based on a fixed deduction per call. Actual billing may differ. I left the existing limits unchanged, including the $4 cumulative cutoff, 200 calls in total and 20 per day.

When changing to the DB registration structure, we applied the V6 migration that preserves the existing source ID and article FK. After six sources stopped, we changed the active state and setup version to the operating command. Therefore, it is not a claim that “the entire source table is the same after” but that it is confirmed that the target data was retained in addition to the intended setting changes.

The implementation session's final inspection command and results were also left in the development log.

```bash
# 저장소 루트에서 실행한 백엔드 검사
./backend/gradlew -p backend test check bootJar

# frontend/에서 실행한 검사
npm test
npm run lint
npm run build
```

There were no failures, errors and skips in the 344 backend tests, 70 frontend tests and lint-builds passed. The local and public site HTTP smoke also passed seven each. This number is the total number of service checks and not the number of newly completed tests in this change.

The behavior observed in this change is smaller. [Source management test.](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/backend/src/test/kotlin/com/sigak/source/service/SourceManagementServiceTest.kt#L77) I checked if you refused the request to activate the previous version after setting changes. [Articles Testing.](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/backend/src/test/kotlin/com/sigak/collection/service/CollectedArticlePersistenceServiceTest.kt#L163) Save the reviewed feed text and check if the summary work is not new. [Home Testing](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/frontend/src/pages/HomePage.test.tsx#L59) It ensures that the order of the real search results stored, with the exception of inactive sources and demos, is maintained. The new metadata and display policy checking tests first saw failure and implementation was modified.

These results do not prove the integrity of all sites or the long-term operational stability. These three sources and observed collection cycles are the result of verifying the behavior of the storage policy.

## Lessons from this design and remaining work

In order to make it easy to change the source, in addition to moving the URL list outside, it was necessary to manage the identifier, verification status, setup version and activation point. In order to reduce the entries that the operator would enter, it was necessary to judge more clearly under what conditions it could be collected within the system.

The decision to keep the article was also not a simple storage space problem. Even if you change the text to show it at home now, the basis of the previously created summary continued to be necessary. stop collection and home exposure and allow reading to keep existing links and history.

Instead, the current collection active state is also used as a home display standard. in the home hidden but the collection must continue, the two states should be separated if there is a source. the entire list API page distinction and transmission volume improvement, long-term collection observation remained. administrator screen·common crawler·arXiv paper professional processing was not included in this range.

DB registration is not always a better choice. If the source change can be adjusted to the distribution cycle and the operating state is simple, only the code or YAML list is enough. This time we had to manipulate verification, add-on and stop from the running service, and there is already PostgreSQL connected with the article, where we gathered the status.

## Should stopping collection hide existing articles?

Added on December 19, 2026. on November 3, we met the opposite situation of the above design in the inspection. when three sources were unable to send new requests, up to 50 things that could be read at home disappeared at one time. [Distribution inspection records.](/blog/sigak/2026-11-03-deployable-service-boundaries#기사-293건이-있는데-홈은-왜-비었을까) In the API response and the real screen counter.

At first the operator wanted to remove the former sources from the list, the collection was also turned off together, but if the collector blocked external requests for safety, the operator never decided to remove the existing text. `collection_enabled=false` The remains.

In the following design, it is intended to manage whether new requests are permitted and whether the exposure of already approved articles is separately. the source converted by the operator to the storage continues to be excluded from home. the automatically blocked source is the way to stop the request until re-evaluation, the already approved text is the way to leave until there is a separate hiding decision. in this case only the old text remains and the home can look normal. so the final collection must look together with the success perspective and the source actually searched. This policy has not yet been applied.

## Tracing decisions back to the code

| Code of Documentation. | Questions to check again. |
| --- | --- |
| [ADR 0006](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/docs/decisions/0006-database-source-registry.md) | Why did you choose the DB and Operating Command first than the YAML or Manager screen? |
| [SourceDefinition](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/backend/src/main/kotlin/com/sigak/source/service/SourceDefinition.kt) | What are the conditions other than active flag to be suitable for real collection? |
| [SourceManagementService](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/backend/src/main/kotlin/com/sigak/source/service/SourceManagementService.kt) | What is the problem if you continue to use the previous verification after setting changes? |
| [CollectedArticlePersistenceService](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/backend/src/main/kotlin/com/sigak/collection/service/CollectedArticlePersistenceService.kt) | Why do we check the source right before storage in addition to the collection start point? |
| [V4 summary schema](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/backend/src/main/resources/db/migration/V4__on_demand_summaries.sql) | How does article deletion affect the individual work history and the accumulated budget? |
| [HomePage](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/frontend/src/pages/HomePage.tsx) | Where do I need to apply the filter and ordering to leave for searching for articles except at home? |
| [Do not operate.](https://github.com/yh4752/sigak/blob/3730583357984258e24089c46542200cc6ae05ef/docs/SOURCE_OPERATIONS.ko.md) | What sites are not supported by URL registration and what settings and reviews are required? |

## Writing and review responsibilities

Implementation and test execution, writing the draft used Codex. Requirements for managing the source as URLs, policies for keeping existing articles and contracts and AI budget maintenance conditions I set. In the design I reviewed how this condition was reflected and chosen the direction of progress. The code and verification records left in the link above to check the basis of judgment.
