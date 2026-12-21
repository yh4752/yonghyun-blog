---
title: Why collection failures are recorded as events instead of run history
date: 2026-05-31
type: deep-dive
project: sigak
tags:
  - Backend
  - Collection
  - Observability
  - Spring Boot
summary: Collective failures are not grown into a full run history or automatic
  retry queue, but only the failure event needed for debounding is left in
  PostgreSQL.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-31-collection-failure-evidence.md
relatedPosts:
  - sigak/2026-05-31-dev-log
  - sigak/2026-05-31-collection-to-projection-demo-flow
translationLocale: en
translationSource: 1ac329441a36c840ff23aea3bccde78ee7f5ecf9e672395725f84aba0c58be5f
translationAnchors:
  - collection-실패를-run-history가-아니라-event로-남긴-이유
  - 배경과-문제
  - 선택지와-결정
  - 구현
  - 1-failure-event-table
  - 2-failure-kind와-retryable-hint
  - 3-read-only-diagnostics-endpoint
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - ai와-검토-경계
  - 다시-볼-코드
  - 면접-질문
---

# Why Collection Failure Leaves Not Run History, But Event

> A line summary: Sigak didn't save the entire history of the collection run and left only failure event in PostgreSQL. It was the choice of the MVP range to not get traced to scheduler, retry queue, run lifecycle even after the request ended.

## background and problem.

Selected-source collection has more failure points than simple API searches.

```txt
source fetch
-> parse
-> normalize
-> enrich
-> publish
```

The first collection run. `published`, `skipped`, `failed` It seemed enough to contain count and failure summary. but if only the answer has a failure basis, there will be a problem after the request is finished. later, to check "Why this source failed?" you need to track the log or re-create the same failure.

That is right. `collection_runs` If you create a table, a state-of-the-art, a retry queue, a scheduler, you will go beyond the MVP range. What Sigak now needs is not a complete collection operation platform, but the minimum evidence that can investigate failure.

## Choice and Decision

| Choice | Benefits | The limits |
| --- | --- | --- |
| Response to Summary | The smallest. | After the request is terminated, the failure base disappears. |
| Full run history. | Run lifecycle analysis. | You need to design the state pre, retention, retry policy. |
| failure event. | Keep the depth small and keep the depth small. | The full history of successful run analysis is impossible. |

Sigak chose the third.

```txt
Collection run
-> runId 생성
-> source/article failure classification
-> collection_failure_events 저장
-> read-only internal diagnostics 조회
```

## and the

### 1. Failure event table

`V3__collection_failure_events.sql` It adds a table that only saves the failure event.

The core column is the following.

- `run_id` Connect the same HTTP/CLI collection run.
- `source_key` It shows what source has failed.
- `stage`: `FETCH_SOURCE`, `PARSE_SOURCE`, `PUBLISH_ARTICLE`
- `failure_kind` Stability of failure.
- `retryable` The possibility of reactivation is meaningful.
- `fingerprint` The key to repeat failure.
- article hint: article-level publish failure investigation

The index is set for the purpose.

```txt
(source_key, occurred_at desc)
(run_id)
(fingerprint, occurred_at desc)
(retryable, occurred_at desc)
```

### Failure kind and retryable hint

`CollectionFailureClassifier` Stage and exception are classified as small failure kind.

```txt
TRANSIENT_FETCH
SOURCE_FORMAT
INVALID_ARTICLE
PERSISTENCE
UNKNOWN
```

This one. `TRANSIENT_FETCH` Fundamentally. `retryable=true` Timeout, connection failure, 5xx, 429 is a failure that can be improved.

the opposite. `SOURCE_FORMAT`, `INVALID_ARTICLE`, `PERSISTENCE`, `UNKNOWN` Repeat the same input can hide the same failure, so you must first look at source format, article data, and persistence mapping.

### 3. Read-only diagnostics endpoint

If you save a failure event and you need to direct SQL every time, local MVP operating experience will be broken, so we added the next internal endpoint.

```http
GET /api/internal/collections/failure-events
```

Conditions of search were small.

- `sourceId`
- `runId`
- `retryable`
- `limit`

This endpoint is read-only. retry does not run, delete, acknowledge, projection rebuild. to avoid mixing failure API and failure handling actions.

## The Trade.

Failure event can only be saved to investigate failures. `runId`, `failureKind`, `retryable`, `fingerprint` If the article hint remains, you can divide "Is it a problem to run again or is it a problem to fix data?"

But there’s no full run history. Success run’s duration distribution, source-by-long success rate, retry lifecycle are not yet seen. This limit is intentional. v0.1 before the collection operation platform is more important than search/RAG vertical slice.

The manual retry decision table is documented. `TRANSIENT_FETCH` It is a re-execution candidate, but the rest must be investigated first. this degree has been in line with the current MVP operational scope.

## Verification

In this writing session, backend test or runtime smoke were not performed again. `topic-queue.md` Dev-log is a demo flow.

| Verification | The recorded result. |
| --- | --- |
| `./gradlew test --tests com.sigak.collection.service.CollectionFailureEventRecorderTest` | `BUILD SUCCESSFUL` |
| `./gradlew test --tests com.sigak.collection.service.CollectionFailureClassifierTest` | `BUILD SUCCESSFUL` |
| failure evidence focused group | `BUILD SUCCESSFUL` |
| diagnostics controller/query service tests | `BUILD SUCCESSFUL` |
| `./gradlew test --rerun-tasks` | `BUILD SUCCESSFUL` |
| `./gradlew check` | `BUILD SUCCESSFUL` |
| forced failure smoke | The Bad Local Proxy `github-blog` After the collection. `failureKind=TRANSIENT_FETCH`, `retryable=true`, `failureEventId=1` Checked |
| diagnostics lookup | `returnedCount=1`, event `id=1`, `sourceId=github-blog`, `stage=FETCH_SOURCE`, `failureKind=TRANSIENT_FETCH`, `retryable=true` |

I left the documentation with me. `docs/API_SPEC.md`, `docs/API_SPEC.ko.md`, `docs/DEMO_FLOW.md`, `docs/DEMO_FLOW.ko.md` In failure kind, a manual retry decision table is added.

## What I Understood

Operational improvement does not always mean a lot of tables and automation; the important thing is to leave the right evidence for the problem now.

Sigak's current problem was not "analyzing all collection run and automatically re-starting."It was "the failure disappears after the request ended" so it was not run history, but failure event.

## AI and review boundaries

This article was written on the basis of verification bases recorded in implementation files, design documents, API spec, and dev-log. In this post writing session no new backend test or forced failure smoke was run.

## See the code again.

- `backend/src/main/resources/db/migration/V3__collection_failure_events.sql`
  - Show failure event storage range and index design.
- `backend/src/main/kotlin/com/sigak/collection/service/CollectionFailureClassifier.kt`
  - Stage/exception to failure kind and retryable hint.
- `backend/src/main/kotlin/com/sigak/collection/service/CollectionFailureEventRecorder.kt`
  - Create persisted failure evidence and fingerprint.
- `backend/src/main/kotlin/com/sigak/collection/service/CollectionFailureEventQueryService.kt`
  - Internal Diagnostics Query is the internal diagnostics query.
- `backend/src/main/kotlin/com/sigak/collection/controller/CollectionFailureEventController.kt`
  - Public API is a read-only diagnostics endpoint.
- `docs/API_SPEC.md`
  - Manual Retry Decision Table and Diagnostic Contract.

## Interview Questions

1. Why `collection_runs` Not the table. `collection_failure_events` You made a million?
2. What is the value of debugging than if Failure event has only a response summary?
3. `retryable=true` Why not connect to the automatic retry?
4. `TRANSIENT_FETCH` Come to `SOURCE_FORMAT` How is it different from the judgment?
5. Why do you use the Diagnostics Endpoint to read-only?
6. `fingerprint` Which situation is useful, and why not take unique constraint now?
7. Where can this design be later expanded to full run history or retry queue?
