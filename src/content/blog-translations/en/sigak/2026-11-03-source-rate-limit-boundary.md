---
title: Why retries for HTTP 429 belong at the source-fetch boundary
date: 2026-11-03
type: debugging
project: sigak
tags:
  - Backend
  - Collection
  - Debugging
  - Spring Boot
  - Testing
summary: Starting with the 429·timeout record of the arXiv collection, look at
  the design that has split between host-specific requests intervals, limited
  rebounds, new JVMs. It also distinguishes past recovery confirmation and
  current recovery stop policy.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-source-rate-limit-boundary.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-02-url-source-registry-and-archive-retention
translationLocale: en
translationSource: 1b43114cae76d0f088ce62edeb5943641a64a612f24d00c1c8377ff6022a99dd
translationAnchors:
  - 429-재시도를-source-fetch-경계에-둔-이유
  - 재실행할-수-있다는-진단만으로는-복구되지-않는다
  - 문제의-책임이-있는-http-경계에-정책을-둔다
  - 요청-간격과-재시도는-서로-다른-두-대기다
  - 새-jvm은-이전-요청-시각을-기억하지-못한다
  - 실제로-기다리지-않고-대기-정책을-확인한다
  - 검증
  - 선택의-비용과-코드에서-다시-볼-지점
  - 다시-설명할-질문
---

# 429 Reasons to put the reboot on the source fetch boundary

> It is separated from recording that failure is possible and controlling when the next request will be sent. the HTTP fetch boundary of arXiv takes on the request interval and limited re-setting.

## The diagnosis that can be recovered is not recovered.

Sigak is a service that imports several technical text sources and saves in PostgreSQL. 2026-06-03 collection extension from arXiv source `429 Too Many Requests` Other arXiv sources in the same run succeeded. `FETCH_SOURCE` The stage `TRANSIENT_FETCH`, `retryable=true` It was recorded, but there was no real reader. [At that time, the record.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-03-arxiv-rate-limit-dev-log.md)

`retryable=true` It is a sign that the operator will interpret failure; it is not a warranty that it will succeed if it is executed again, it is not a sign that it is already attempting again; if the request method is the same, the person can repeat the same cause even if it is executed again.

This article explains how this issue was addressed in June 2026. **Now Sigak has stopped the collection of arXiv.** D. 2026-11-02 disabled the existing six sources and activated Toss·Woowahan·NAVER D2 million. the existing articles and summary history were preserved. what implementation remains and now it is separate to collect its sources. [Current policy records.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/STATUS.md)

## The HTTP policy is responsible for the problem.

Selecting the source and calculating the results. `CollectionRunService` FETCH and PARSE flow. `SourceCollectionService` The HTTP request. `SourceContentFetcher` to divide.

| Choice | good point. | to take. |
| --- | --- | --- |
| failure record after re-execution. | Changes are small. | Not controlling the next request. |
| Run all-in common retry | Repair in one place. | Treat again to a successful source or mix the remote host policy |
| The same retry on all HTTP fetch | Recycling of common logic. | The source failure meaning and the permissible demand speed differ. |
| Apply the policy to a specific host’s fetch | Causes of failure nearby. | There is an outcome in Fetcher. |

Before passing the exception with Parser or persistence, HTTP call failure was handled, controller and command runner had no need to repeat the same waiting rules. [Scope and design.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-03-arxiv-rate-limit-design.md)

## Request intervals and resignation are two different expectations.

At present, the fetcher is the URL’s host. `export.arxiv.org` The other source does not apply the arXiv policy. the arXiv path has two types of atmospheres.

```txt
fetchArxiv
  -> gate: 마지막 요청 시작 시각을 읽고 최소 간격 대기
  -> fetchOnce: 실제 HTTP 요청
  -> 429 / 전송 오류라면 남은 retry 횟수 확인
  -> retry delay 대기
  -> 다시 gate를 거쳐 요청
```

Retry delay determines the waiting time after a failure response.Retry delay also passes through the gate to re-confirm the start view and interval of the last request. [FETCHER GATE](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/SourceCollectionService.kt)

| set up | Basic value. | Applications |
| --- | --- | --- |
| `minRequestInterval` | 3 seconds | ArXiv request start interval |
| `maxRateLimitRetries` | 2nd | Add to HTTP 429 |
| `rateLimitRetryDelay` | 30 seconds | valid `Retry-After` When there is no |
| `maxTransientFetchRetries` | The 1st | `ResourceAccessException` Additionally afterwards. |
| `transientFetchRetryDelay` | 5 seconds | Transmission error is waiting. |

This value is the Sigak’s setup default. The design was created on the basis of arXiv’s limitations of use, but this article does not reaffirm the latest content of the external policy. [set code.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/config/CollectionHttpConfig.kt)

429 Reply `Retry-After` Interpret the second unit value or HTTP date. If you don’t get the waiting time of the quantity, use the default 30 seconds. 429 and the number of retry errors are reduced each, and if there is no remaining number, the exception is transmitted above. Here the number limit is different from the total time limit. `Retry-After` If you send it, it may also be long and the current implementation has not put a separate limit on that value. [Heather header processing.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/SourceCollectionService.kt)

It was read timeout at that time, but the current catch target is read timeout. `ResourceAccessException` Therefore, the timeout case and the entire classification of transmission errors that the test dealt with were not used as the same range of server verification.

## The new JVM does not remember the previous request view.

Remembering timestamp in one process is difficult to prevent short repetitive command execution. `bootRun` When it is collected and finished and started again, the new JVM has no previous timestamp.

The subsequent design has been saved in the local file the last request start view. `${java.io.tmpdir}/sigak/arxiv-export-fetch.cooldown` You can change the setting. `FileChannel` Lect with lock, lighting, visual writing, protects the fetch range, and the number of repetitions and delay judgments are left on the fetcher. [Cross-run design](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-05-arxiv-cross-run-cooldown-design.md)

This gate only coordinates the local running that shares the same state file. if the file disappears or uses a different path, it cannot share the previous request view. it is not a distributed limitation that coordinates to another machine or random external client. it is processed as no wrong timestamp. it is not possible to claim that it blocks the damaged file with fail-closed. [Viewing and Locking.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/SourceCollectionService.kt)

## Really not waiting to check the expectation policy.

If you check the atmospheric policy with a real sleep every time, the test will slow down and tremble in the environment. `Clock` and `SourceFetchDelay` The test delay records the waiting time and advances the fake clock as much.

`HttpSourceContentFetcherTest` The interval of 3 seconds of consecutive requests, the reversal of other hosts, `Retry-After: 7` The seventh-second waiting, the number of disappearances, the five-second waiting after timeout, the same file is used to check the cooldown of two fetcher. HTTP response is also provided as a mock. The two fetcher tests verify the shared state but are not a test to verify the real separate JVM’s simultaneous lock competition. [Test Code](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/test/kotlin/com/sigak/collection/service/HttpSourceContentFetcherTest.kt)

## Verification

In 2026-11-03 placement, a total of 344 tests and checks were passed in the backend. Local fixture's request and time policy was checked and the actual arXiv API was re-called or the current external policy was not confirmed.

This section is the result of contrast with the above code and past records. The registered representative did not run test or real arXiv calls, service reboot separately. **The date of the development of the log.** The .

| Date to date | recorded results. | The interpretation |
| --- | --- | --- |
| 2026-06-03 focused·collection regression·backend `test`/`check` | `BUILD SUCCESSFUL` | Mock Based Policy and Return Inspection Passing Records |
| Runtime Smoke 1 2 | each `PARTIAL` 4 out of 5 successes, 1 failure. | Read timeout |
| Runtime Smoke 3 | `PARTIAL` The remaining failure is 429 | With the extra Retry, the external failure does not disappear. |
| 2026-06-05 cooldown back single runtime smoke | `COMPLETED`, source 5/5/0, article 25/15/10/0, 8,125ms | Check a recovery. |
| 2026-06-05 cross-run focused·backend `test`/`check` | `BUILD SUCCESSFUL` | Shared file cooldown and settings return verification records |

The number of articles in Runtime is the discovery/publish/double skip/ failure order. 8,125ms is the one-time collection time and is not a performance improvement figure in the retry policy. [Recorded on June 3.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-03-arxiv-rate-limit-dev-log.md), [Recorded on June 5.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-05-dev-log.md), [Share file verification records](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/STATUS.md)

Non-verification is the current policy and availability of external APIs, real multiple JVM simultaneously running, multi-machine coordination, long-term continuous operations. The reactivation of the current inactive source is also not the scope of verification in this article.

## The cost of the choice and points to see in the code.

The restricted policy on the host reduced the scope of touching the behavior of other sources. Instead, if the source increases, you must continue to hold the host quarter, and decide again whether to move it to a common policy model. Local files leave inter-execution status without separate storage but depend on the file location and conservation life. During the atmosphere they occupy the call thread so there is a burden to extend it as well as the execution model of large-scale parallel collections.

| file | Questions to check. |
| --- | --- |
| [SourceCollectionService.kt](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/SourceCollectionService.kt) | Where is the minimum gap of Gate and the retry of fetcher? |
| [CollectionHttpConfig.kt](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/config/CollectionHttpConfig.kt) | What value is set to operate and what clock-delay is injected? |
| [HttpSourceContentFetcherTest.kt](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/test/kotlin/com/sigak/collection/service/HttpSourceContentFetcherTest.kt) | What do you verify and miss without a real sleep-external API? |

## Question to explain again.

1. `retryable=true` What are the responsibilities of automatic retry running?
2. Request intervals, retry delay, timeout, full deadline each what limit?
3. Why applied the policy based on a remote host rather than source ID?
4. Why does in-memory timestamp not guarantee cooldown between the new JVMs?
5. What is the difference between the two objects testing with the same file and the real multiple process testing?
6. Mock test pass and runtime `PARTIAL` Why should you write it at the same time?

This article re-configured the June disability record and current code in contrast to Codex. It did not estimate whether the user's personal judgment process or independent implementation. The description was based on public design, code, execution records, and operating policies should be read on the basis of the current deactivity status.
