---
title: Why AI summaries wait for the first click and how I avoid duplicate costs
date: 2026-11-02
type: deep-dive
project: sigak
tags:
  - Backend
  - AI
  - PostgreSQL
  - Architecture
  - Testing
summary: Generate during the first detailed visit so that you don’t spend the
  summary costs on unreaded articles, and with PostgreSQL task-budget scrolls
  fix the process of dealing with the duplicate costs according to simultaneous
  requests and response losses.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-02-on-demand-ai-summary-budget.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-02-url-source-registry-and-archive-retention
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
translationLocale: en
translationSource: c3e8f91d168ce09174b79cae3ffdbac99732b7b1191269bd2d5bab97fe19200e
translationAnchors:
  - ai-요약을-첫-클릭까지-미룬-이유와-중복-비용을-다룬-방법
  - 출발점은-모델보다-호출-시점이었다
  - 어디까지-구현할지-먼저-정했다
  - 조회와-생성을-다른-요청으로-나눴다
  - 본문이-준비되는-것과-ai-요청은-다르다
  - 동시-요청은-하나의-영속-작업으로-합쳤다
  - 유료-호출-전에-원장과-작업-상태를-함께-바꾼다
  - 응답을-잃으면-실패와-비용을-확정하지-않는다
  - 5달러를-실제-청구액처럼-계산하지-않았다
  - 검증-동시-최초-요청과-완료-후-재요청을-구분했다
  - 남은-한계와-다음-판단
  - 코드에서-확인할-판단과-질문
  - 작성과-검토-범위
---

# How to deal with the reason and how to postpone the AI summary to the first click

> It separated the article collection and paid summary, and shared the summary requested from the first detail entrance to DB. Calls that did not confirm the response were left as a cost tracking object without repeating the attempt.

## The point of start was the point of call rather than the model.

Sigak is a service that collects technical texts and shows Korean summaries and related information. The budget you can write when connecting real AI was a total of $5. In the beginning I reviewed how to make summaries when collecting new articles. But it was hard to spend on unread articles too. So I chose the direction to summarize the detailed screen only the first year article and save the results.

The existing mock calls could not end only by replacing the paid API. At that time, the collection pipeline called enrichment and then checked the duplicate article in the storage phase. Keeping that order could send a paid request even to the text already collected.

Even after moving the call point, there was a problem with duplicate costs.Many visitors can open the same article at the same time, and AI may only lose responses after processing.The browser is gone and the task already started on the server does not disappear.

This article explains how you dealt with the duplication and failure of requests while operating a paid external API for a small budget. The same problem can be applied to the ability to share results with multiple users, such as document creation or translation.

## I first decided how far.

We compared three points on the call point.

| Method | The point | Point to take. |
| --- | --- | --- |
| Everything is collected. | Prepared for the first visit. | It can also cost unread articles and collections. |
| First entry to the creation. | Create from the text needed without additional buttons to the reading flow | The first visitors are waiting, and erroneously write requests. |
| When you press the button to generate. | Check the doctor more clearly. | You need to click once more for each article. |

The second was chosen. the express button is also possible to write less, but this time when you open the article, the summary has chosen the flow that is ready. instead, the waiting of the first visit appears on the screen, the original link and the article information first shows.

Spring Boot manages the public API and the work and cost status. FastAPI calls AI as input received from Spring. PostgreSQL has ⁇ ined the structure used as the original storage, and separate message brokers have not added. In the current scale, it has begun in the way that the worker leaves the task on DB and takes it.

## Divide and generate with other requests.

The collected articles were changed so that they could be published and searched without any summary, in order to ensure that the opening of lists and searches does not lead to AI calls.

```txt
수집 -> 기사·원문 저장 -> 공개·검색

상세 진입 -> 요약 POST
           -> 본문 준비
           -> 공유 작업 등록
           -> worker가 유료 호출
           -> 결과 저장

이후 방문 -> 저장된 결과 재사용
```

`GET /api/articles/{id}/summary` Reading the state, `POST /api/articles/{id}/summary` It requires a summary. in normal UI, it sends a POST when the detailed screen of an article without a summary is opened. after processing the state is verified by GET. List·Search·Related article search for pre-read data does not make a generating request.

Here ‘First Click’ is the criterion of screen behavior. The server does not prove even the interest of a real person. An automated browser may open details or someone calls the POST directly, requests can occur. Origin check and request restrictions but no authentication or user-specific overpayment system, and cumulative budget restrictions were required separately.

When you leave the page, the status verification of the screen will be stopped. It is not a structure that cancells AI requests already sent from the server. Save the finished results and use it in the next visit.

## It is different from the request and preparation.

It is difficult to see that you have summarized the entire article if you send only an introductory post. Current implementation first ensures the text of the supported article, and will be transferred to a paid task if there is a summary request.

Save the reviewed feed specialties when automatic collection or pre-import the text. `requested_summary=false` It does not create AI tasks. This text security requires servers and network resources, but the paid generating API doesn’t call.

If you first requested in the details but don’t have this text, then first return the preparation state. After the text is stored, check if there was a request to connect the summary work. Even if the process is closed immediately after the text is stored, if the requested READY text does not work, the worker will re-connect.

Articles that have not received the text or have exceeded the input size will be stopped before a paid call. The long specialty will not be cut to the front or replaced by an introduction letter and summarized. In Spring, 56KiB is placed on the JSON entries, and 64KiB is placed on the entire requests, including the instructions and output scheme. The two values do not play the same objects.

## At the same time, the request was combined with one permanent work.

Simply blocking the duplicate clicks in the browser cannot combine other tabs and visitors' requests. Only using the memory of the server process will lose the work status after restarting.

`SummaryJobStore.request()` It locks the article line within a short DB transaction. it returns as if there is an already saved valid summary or task to be shared. it only saves the input when new task is needed. `PENDING` to make it.

The DB also puts the unique limit of the next combination.

```sql
unique(article_id, input_hash, prompt_version, model_name)
```

`input_hash` It is not only the original text but also the title, source, URL, date of publication, topics and input range of actual input SHA-256 of JSON. The work derived from the same article leaves what input has been used and prevents the repeated line of the same combination.

Repeated request identification and the reproductive policy of the existing results are set separately. if the model or instructions change, they do not automatically reproduce the valid professional summary stored. current implementation also reuse the READY results of the previous professional summary instructions. the new version is left as a separate operating judgment, and if it is made, the existing budget must be used together.

## Change the headline and work status before paid calls.

It does not call the AI right that you’ve registered a job. The worker first records costs when he seeks a job in DB.

```txt
짧은 DB 트랜잭션
  1. 예산 행 잠금
  2. PENDING 작업 확보
  3. 누적·일별·횟수 한도 검사
  4. 보수 차감과 DISPATCHED 기록
  5. 커밋

DB 트랜잭션 밖
  6. private FastAPI -> 외부 AI 호출

다시 짧은 DB 트랜잭션
  7. 입력 일치·결과 확인 후 저장
```

If you go out of the paid request before recording your budget, it’s hard to control the costs with the headline. link the differences and changes in the work status to the same transaction, allowing the commitment to pass to external calls when it ends. On the contrary, you don’t keep the DB lock while waiting for the response of external AI.

`ArticleSummaryService.runOne()` Reduce the core flow as follows. `claim()` and `complete()` In the DB work, you can share the network calls between them.

```kotlin
val job = store.claim() ?: return false
try {
    val output = provider.enrich(job.input)
    validate(output, job.input)
    store.complete(job, output)
} catch (exception: Exception) {
    // 실제 코드는 오류 종류에 따라 전체 호출 중단 여부도 결정한다.
    store.fail(job)
}
```

When storing the results, the input hash created with the current text is also verified as the input hash of the task. If the input has changed during processing, the results of the previous input are not applied as current summary. Only when the normal result is, the existing enrichment is left in history and converted to a new result.

## If you lose the answer, you do not determine failure and cost.

The most cautious case was the next order.

```txt
서버가 요청 전송
  -> AI가 처리했을 수 있음
  -> 응답 연결이 끊김
  -> 우리 서버에는 성공 결과가 없음
```

If you start this again, you can spend the cost once more on the work already processed, so the work that has not been confirmed after the transfer is `UNKNOWN` Leave it and keep the retention gap. not automatically re-transmitted even if you open the details again. the transmission layer is also automatic retry.

The main state is used as follows.DB `DISPATCHED` in public response. `PENDING` to indicate.

| The internal state. | Meaning | Processing after. |
| --- | --- | --- |
| PENDING | Pre-payment transfer work. | If the worker is allowed. |
| DISPATCHED | Registration and entry into the transmission stage. | Waiting for results. |
| READY | The test is completed. | Share to Visitors |
| UNKNOWN | Not confirmed after transmission or use. | Remote, no automatic removal. |
| FAILED | For instance, the input is different when not applied the result. | Reasons for failure. |
| BUDGET_EXHAUSTED | The amount of money is transferred to fire. | No additional calls. |

The restart does not eliminate this uncertainty. worker remains for more than 5 minutes `DISPATCHED` The `UNKNOWN` Isolate to. If the process stopped right before real transmission, you could not spend the money but only remain the maintenance gap of the app. In the first implementation, you took that loss and avoided automatic recharge.

DB and external AI calls do not make the whole into one nuclear transaction. Instead of guaranteeing that ‘external processing is exactly once’, we chose the side not to repeat unconfirmed calls as a new task. Automatic recovery rate is a low choice, so if there is more UNKNOWN, the operator must verify the cause.

## I did not count $5 as a real invoice.

The app leaves off the total $5 budget and uses the accumulated $4 to a limit. it does not return the variable token estimates directly to the available budget, and conservately decreases $0.02 per transfer reservation.

| The item. | Current policy |
| --- | --- |
| Applications are too. | 4 Dollars |
| Transmission reservation 1 time. | by 0.02 USD |
| and hurtful. | 200 times. |
| and injured. | The 20th |
| Success Unknown | Not to do |
| Receiving after the deployment. | Keeping |

$0.02 is not the actual unit of the model, but a conservative value set in the app. The estimated cost of the verified token use is recorded in separate fields. The actual cost of UNKNOWN is left unknown. This director does not manage the other API use of the account or the internal charge.

The initial pilot mode is limited to up to 10 times and the cumulative limit has been ⁇ ined even after switching to the operating mode. PENDING that reaches the daily limit can be reworked at the next cumulative date but the cumulative limit is not initialized even if the date changes. The current code's daily cumulative is UTC date standard. The original is placed in PostgreSQL so that no limit is used as a re-start.

If the estimated amount of real use is small, it stops when the app’s attempt reaches the limit. The actual cost is smaller than the difference, because it does not return the number of attempts. But in the first phase operating with a small budget, the priority was to reduce the uncertainty of the use. if the model, fee, input limit changes, the difference hypothesis should be reviewed again.

## Verification: The first request and the completion of the re-request were separated simultaneously.

In writing 2026-11-02 we re-executed 24 backend tests related to summary and 62 AI fixture tests to confirm the passing. Backend uses operating DB and separate Testcontainers PostgreSQL and replaces AI provider with mock. AI test also uses false answers. Real paid summary has not been created new.

```bash
# 저장소 루트: 요약 기능의 DB·HTTP·worker 테스트
./backend/gradlew -p backend test --tests 'com.sigak.article.summary.*'

# ai/ 디렉터리: 가짜 응답과 로컬 서버를 사용하는 테스트
.venv/bin/python -m pytest tests/test_openai_enrichment.py tests/test_fulltext_enrichment.py
```

This verification is a focused review of the respective features. The app has not been interpreted as the full test and operating summary quality re-verified results.

The contract verified in the test is as below.

| The situation | The Expected Movement |
| --- | --- |
| The first 12 requests entered at the same time. | PENDING 1 work, transmission prior gap 0 |
| Request the successful work. | The same summary returns, no additional provider calls |
| The next step is overwhelming. | Refusal before transmission. |
| Reply after transmission | Unknown and discharge, no additional transmission. |
| The work that the worker has done is long. | Unknown, unknown, unknown, unknown |
| Not too much or too much. | Prepared or rejected, no paid calls yet |
| Changes in professional instructions. | Reuse the existing READY, previous UNKNOWN no automatic reuse |

The results are observed in the actual service at the time of implementation. **Minority observation of 2026-10-30** This is not a re-assessment of this article.

| Real observation. | Results | The scope. |
| --- | --- | --- |
| Google article 2,293 pages first summary | READY/FULL\_TEXT, first results checked 11.423 seconds | The first visit is prepared and waiting for creation. |
| Recommended Google Request. | 0.059 seconds | One observation that returns the storage results. |
| 6 completed at the same time. | Total 0.288 seconds, additional calls 0 times | After completion re-use check and the first generation competition test or |
| GitHub article summary of private AI response 502 | The Unknown | I am not sure if the real application is processed. |
| OpenAI original access 403 | Cancellation, Additional Calling. | Failure and failure. |
| At that time, the head. | $0.12 Unknown 1 is ⁇ ined | Check the work status. |

The speed guarantee or summary quality score applied to the entire article is not. the input length and measurement conditions are different, the speed improvement rate with the previous introduction text summary has not been calculated. the current use volume does not mean the table, so it must be distinguished from the later call accumulation.

## The rest and the next judgment.

Not eliminated the first visit waiting. If you resume all the articles in advance to make them look faster, the first cost issue you were trying to avoid returns. The choice to collect interest signals and selectly make it in advance or change it to a summary button is to see and decide the actual reading pattern.

Currently, the recorded results are shared with all visitors. a summary of individual perspectives, task cancellations, UNKNOWN operator verification screens and automatic reworking have not been implemented. separate brokers and multiple instances operations are also not the scope verified in this article.

It is not always accurate to the context and measurement conditions that the basic quotation is in this text. This article deals with the request, state, cost, and the meaning quality of the summary requires a separate assessment.

## Questions and judgments in the code.

The link below is fixed on the commit verified when writing this article.

| Based | Questions to check. |
| --- | --- |
| [SummaryJobStore](https://github.com/yh4752/sigak/blob/a43262f944b74d81041ebfbe9746234266cf4430/backend/src/main/kotlin/com/sigak/article/summary/SummaryJobStore.kt) | If there are multiple requests in the same article, where do you get one? |
| [Work and budget schema](https://github.com/yh4752/sigak/blob/a43262f944b74d81041ebfbe9746234266cf4430/backend/src/main/resources/db/migration/V4__on_demand_summaries.sql) | In what units do you save the work status and cumulative budget each? |
| [ArticleSummaryService](https://github.com/yh4752/sigak/blob/a43262f944b74d81041ebfbe9746234266cf4430/backend/src/main/kotlin/com/sigak/article/summary/ArticleSummaryService.kt) | What is the border between external calls and DB transactions? |
| [Simultaneously requested test.](https://github.com/yh4752/sigak/blob/a43262f944b74d81041ebfbe9746234266cf4430/backend/src/test/kotlin/com/sigak/article/summary/ArticleSummaryServiceTest.kt) | Do you check the number of provider calls even over timeout or limit? |
| [Transmission fixture](https://github.com/yh4752/sigak/blob/a43262f944b74d81041ebfbe9746234266cf4430/ai/tests/test_fulltext_enrichment.py) | Does the client not re-send the request when the real HTTP connection is broken? |
| [Request for detailed screens.](https://github.com/yh4752/sigak/blob/a43262f944b74d81041ebfbe9746234266cf4430/frontend/src/components/ArticleSummary.tsx) | How do you work to stop moving on the screen and continue working on the server? |
| [At the time of development.](https://github.com/yh4752/sigak/blob/a43262f944b74d81041ebfbe9746234266cf4430/docs/blog/2026-10-30-dev-log.md) | Have you distinguished Silver Observatory and Fixture Verification, Confirmed Results and Uncertainty? |

## Screening and review.

Requirements for not to read the first summary costs, the flow generated from the first detail entries, the total $5 budget and storage results sharing I chose. implementation and test execution, writing used Codex. In this article the choice countered the code and recording how it was reflected in DB work·budget originals and failure processing.
