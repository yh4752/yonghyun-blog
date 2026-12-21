---
title: Fixing an AI summary that got the numbers right but dropped their context
date: 2026-11-03
type: deep-dive
project: sigak
tags:
  - AI
  - Evaluation
  - Testing
  - Backend
summary: If you read that the 37% figure is in the original, but everyone has
  had the same improvement, the summary makes a misunderstanding, changing the
  guidelines to preserve the measurement conditions and describing the process
  of keeping the existing summary and cost history.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-metric-context-summary.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-02-on-demand-ai-summary-budget
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
translationLocale: en
translationSource: 6e94d72971c89db9096a1972c99d3d94d8951b6883c0e658a59196565123d140
translationAnchors:
  - 숫자는-맞았지만-조건이-빠진-ai-요약을-고친-과정
  - 37가-무엇을-측정한-결과인가
  - 지침-구조화된-수치-두-번째-검토-모델을-비교했다
  - 숫자보다-조건을-남길-수-있게-했다
  - 지침-변경과-기존-결과의-재생성은-별개다
  - 실제-비교는-문제를-발견한-한-건으로-제한했다
  - 검증-계약-검사와-의미-평가는-나눴다
  - 다시-확인할-코드와-질문
---

# The number was right, but the deadly AI summary corrected.

> It was different to verify that the numbers were quoted in the original and to preserve the scope that the numbers meant. I changed the summary guidelines but made it possible not to exaggerate the results already saved and unconfirmed calls again.

## 37% of the results are measured.

Sigak gathers the text of the technology blog and makes a Korean summary during his first detailed visit.Tos-Uahhan Brothers D2 found a condition missing in the elegant brothers article while verifying the real summary one by one.

The 37% improvement in the LCP summary was the number in the original; the problem was that the measurement conditions called the Galaxy S22+ and Wi-Fi were missing; the original also had 25–35% improvements observed separately in implementation; if you do not distinguish the two results, the value obtained from a particular device can be read as the result of the entire actual user.

This case was confirmed in the 2026-11-02 implementation record. The tables below are the conditions that were read and contrasted at the time and are not a new experimental result.

| Results | Conditions to read together. |
| --- | --- |
| LCP 37%, 1340→847ms | Galaxy S22+ and Wi-Fi |
| LCP 25–35% | The main device is one-to-one before application every 1 week·p50/p75/p90 |

If the quotation phrase is in the original, the condition is missing; if the quotation phrase is correct, the meaning will be different if the quotation phrase is missed in the summary or if the condition of another experiment is attached.

## Guidelines, structured figures, compared the second review model

Users have improved the figures and measurement conditions together, but asked to keep the existing $5 limit.

| Method | The expected effect. | Costs to take. |
| --- | --- | --- |
| Strengthening instructions. | Requests to preserve conditions in the current response format | The model cannot guarantee that the instructions are always followed. |
| Starring the stars into the field. | Relationship in screen and verification. | We need to increase the agreement. |
| 2nd model review. | Read and check out the results. | Additional calls and expectations, the possibility of errors in the review model |

First we strengthened the existing guidelines. it was a choice not to expand the API and screen in response to one verified problem. Later, when a systematic figure comparison becomes a product function, you can review the structured fields, but now the goal was to keep the scope within the summary phrase.

## You can leave conditions more than numbers.

The new guidelines have made it possible to select the measurement conditions necessary for interpretation: equipment, network, workload, data set, time and percentage are in the original and the conditions necessary to understand the results are included in the same phrase as numbers.

The results of the laboratory and the observations for implementation, the estimated values and the conditions of other experiments were not matched. except the less important facts when the phrase was longer, the context was not enough, the figures themselves were avoided. it was also prohibited to create no conditions or statistical significance in the original.

This rule is `summary` Come `whyItMatters` Applicable to all. The boundaries that send the whole text and the existing output length, input size, budget limits have been retained. Models are changed or external materials are searched and the function of filling empty conditions has not been added.

```txt
원문에 수치가 있음
  -> 결과의 종류와 필요한 측정 조건을 확인
  -> 같은 문장에 수치·조건·비교 기준을 보존
  -> 충분히 정확하게 설명하기 어려우면 수치를 생략
```

## Changes in instructions and the reproductivity of existing results are different.

New instructions. `article-summary-v3-metric-context` It’s not a change, it’s not a change, it’s not a change, it’s not a change.

The v2 specialized summary already stored `READY` Recycling of the past. `UNKNOWN` It is not a new request because the instructions have changed. If you send back an outer call that has lost your response, you can spend the same article again. The professional preparation worker also finds the existing professional work and chooses the restore objects.

| The state. | Change instructions after handling. |
| --- | --- |
| Available V2 Full\_Text Ready | Return of Results. |
| Unknown of previous instructions | Receiving, no automatic removal. |
| Requires a new product. | Ask for v3, use the existing budget |

The public response is both versions. `FULL_TEXT` Not exposed to the API and version selection function on the screen. The instructions are to distinguish between the version management and the text range that the user sees.

## The real comparison was limited to one thing that found the problem.

In 2026-11-02 only one of the articles 221 was booked separately for the v3 work. This work also did not create a direct route calling AI and passed through the existing Spring's work assurance, maintenance differences, output and storage.

Before reservation, we locked the article line and checked the previous READY and input hash, text match, new v3 task and the absence of UNKNOWN, budget. The new result continued to show the existing summary until it succeeded, and only after it succeeded, the current result was converted.

At the time, the new results read and confirmed that the experimental and implementation conditions in the above table were distinct. the stored specialization and AI entries were the same, the previous nine work lines and the previous summary texts were preserved.

| 2026-11-02 observation | Price and scope. |
| --- | --- |
| new creation. | Article 221 One thing, READY/FULL\_TEXT/v3 |
| Verified input and output. | 8668 / 524 token |
| Calculation of estimates. | $0.002363 |
| The app. | $0.02 added, then accumulated $0.18→$0.20 |
| Request Results | Additional calls 0 |

The estimated amount is not the payment receipt and the actual cost of the previous UNKNOWN cannot be confirmed by this calculation. In this article, we did not generate a new paid summary. The app according to the total $5 requests had 4 dollars stops; 20 times a day; 200 times a day rules.

## Verification: Contract check and meaning assessment.

AI fixture uses false answers instead of real models. `instructions` Check whether you enter, whether the original whole and version/limits are ⁇ ined, whether the basic quotes and formats of the results are verified. It is not possible to say that the real model has passed and placed the conditions in a false response and that the conditions are well preserved in all articles.

In this 2026-11-03 setting, 70 AI and 344 backend tests and `check` The backend daily limit check was initially failed from the Korean date and the operating UTC date of the test DB, and the two test preparation dates were matched to UTC after re-evaluation.

```bash
# ai/: 실제 키 대신 시험용 값, 가짜 응답과 로컬 HTTP fixture
OPENAI_API_KEY=test-only-not-a-real-key .venv/bin/python -m pytest

# 저장소 루트: Testcontainers DB와 mock provider를 사용하는 검사
./backend/gradlew -p backend test check
```

The meaningful compliance of the new guidelines is still a comparison of the past real thing. article length, table, unit, counter-experimentary quality assessment and user assessment extended to more complex text remains.

## Check the code and questions.

| Based | to check. |
| --- | --- |
| [AI instructions and output tests.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/ai/app/services/openai_enrichment_service.py) | Where to demand the numbers and conditions and what results are rejected? |
| [The professional fixture.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/ai/tests/test_fulltext_enrichment.py) | What are the boundaries of guidance transmission and real meaning assessment? |
| [Recovery of work.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/article/summary/SummaryJobStore.kt) | Why continue to recognize v2 READY and previous UNKNOWN? |
| [Recovery of](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/article/fulltext/FullTextStore.kt) | If the version changes, you will not re-elect the completed task. |
| [The comparison record.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-11-02-dev-log.md) | How far did you check the cost and conservation observations? |

In this case, there are three questions to re-explain: Why does the summary make a misunderstanding even if there is a basic quotation? When is it necessary to choose to miss the numbers rather than list all the conditions? Why did you not automatically re-work the existing results and unconfirmed costs while improving the guidelines?

Implementation, verification and writing used Codex. the user requested conditions preservation and budget restrictions were reflected in the real code, the record confirmed results and the scope not yet assessed.
