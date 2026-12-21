---
title: How I run ML experiments after a nine-hour training run ended in OOM
date: 2026-09-02
type: debugging
project: lg-aimers-9th-competition
tags:
  - AI
  - Debugging
  - Performance
  - Testing
summary: In Kaggle T4×2, the E3, which ended with memory failure after 33,677.4
  seconds, is recorded as an operating failure, and the time and memory budget
  principles to be applied to the next experiment are fixed.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-09-02-ml-experiment-oom-retrospective.md
sourceRepository: https://github.com/yh4752/lg-aimers-9th-competition
translationLocale: en
translationSource: 0a1c65547520ba273d67b983fa9cf311c8f9f87e04588214f04d83e8b66b5e57
translationAnchors:
  - 문제
  - e3-설계
  - 실제-로그
  - 왜-rejected가-아닌-failed인가
  - 복구한-증거
  - 확인한-원인과-남은-추정
  - 선택지
  - 다음-실험에-적용할-운영-계약
  - 검증한-것과-미검증
  - codex에게-맡긴-것과-내가-검토한-것
  - 코드에서-다시-볼-지점
  - 면접에서-설명할-수-있어야-할-질문
---

> A line summary: The E3 running over nine hours was not a bad performance candidate, but a memory-based experiment before judging the performance.

## Problems

Tree Expert by E2 `977.3809532715` After verifying it, a broader expert designed anamble: the hypothesis was that E2 could get close to 1,000 points by sharing the type of failure missed and season changes.

The remaining GPU time was limited and I wanted to compare as many candidates as possible in one Kaggle run. The model configuration was widespread but the resource calculations were not so stable. I put 63 OOF tasks in a campaign without spending the time and memory needed for one task into a small pilot.

## The E3 Design

The E3 was an anchor of the E2 probability and a structure shared by several CatBoost experts.

- Full period and recent period success patterns
- regular season. `R` and the stars of the game. `F`
- `middle`, `wild`, `reverse` Type of failure.
- Gates to determine how many experts to apply in each row
- Three seed and three hours ago OOF

Previous Failure of Thanksgiving `middle` and `reverse` It was about 7.16 to 7.44% overlap. E3 did not delete this scroll as a labelling error and left it as a signal that both phenomena appeared together. `wild` Success is defined as failure, not middle or reverse.

The structure was wide, but the comparison order was fixed. In screening weak candidates were reduced and confirmation was re-confirmed and then planned to add extra seed. After all OOFs could pass to final decision, full data learning and line independence audit.

## The real log.

The run environment was Kaggle's Tesla T4 GPU 2. `33,677.4초` It was run for about 9 hours and 21 minutes.

After opening the last state file, the progress was as below.

| Stage | Planning | completed |
| --- | ---: | ---: |
| Screening OOF | 14 | 14 |
| Confirmation OOF | 7 | 7 |
| Extra seed OOF | 42 | 32 |
| All of OOF | 63 | 53 |

The remaining OOF tasks were 10; then the runtime memory exceeded the limit and the process was closed. Final decision, full learning, and line independence audits did not begin.

## Why not rejected?

`rejected` This means that the candidate who completed the execution has not passed the performance standards set in advance. `failed` This means that the judgment itself has not ended with code, environment or resource issues.

The E3 had a medium Brier left, but only 53 of the 63 ended values could make a favorable conclusion for the first completed seed and fold. There was no reason to decide whether it was good or bad because it has not yet reached the decision phase.

in the Registry. `failed` Classification of failure. `runtime` The cause. `resource_memory` recorded by. `submission_eligible=false`, `performance_claim_allowed=false` These values prevent E3 from submitting some results or using them in performance claims.

## Recovered evidence

The Kaggle session ended, but the result was ZIP and review, the handoff file was recovered. The original running code and the code in the output were contrasted, 47 of the 47 sources matched. the running time, the number of completed tasks and the last steps were also re-confirmed in the log and state files.

This test did not restore the performance of the model. “which code was running to what extent and why it stopped” recovered, so E3’s performance rankings were left empty and only on the basis of operational failure registered as A-class evidence.

## Confirmed causes and remaining assumptions.

The direct cause confirmed by the log was memory deficiency (OOM, out of memory), but it was not measured how many objects remained and filled the memory. Because there was no timely record of the peak RAM, the memory gap or a specific step cannot be identified as a determined cause.

But the work was executed at the same time in both GPU chapters, and it was possible to verify that several models and OOF output were dealt with in one long campaign. GPU is 2 chapters and the system memory will not be doubled. If the two tasks upload the model and data at the same time, GPU memory can be increased together, as well as CPU RAM and file cache. It was the largest vacuum in operation that did not pre-measure this possibility.

## Choice

| Choice | Benefits | judgment |
| --- | --- | --- |
| Renew the same campaign. | You can expect the remaining work without any additional code modification. | There is no chance that the same memory pattern will be repeated. |
| Reduce the work to half. | Reduce the end risk immediately. | If you don’t know what a disease is, you will be in an accidental downfall. |
| Measure the time and peak RAM by pilot and set a step by step budget. | You can calculate the next scale. | Preparation work increases, but the use of resources can be observed and adopted. |
| Separate all candidates into star sessions. | Reduce the disorder range. | The loading and recovery costs are high, so it is limited to the confirmation phase of strong candidates. |

## Contract for the next experiment.

Based on this failure, the next long-term experiments decided to apply the following conditions first. yet not the rule that has verified its effect with the same scale long-term execution.

1. Run a pilot of representative fold and seed to hit the work time and peak RAM.
2. Add the free width to the measurement value and calculate the number of tasks that will be completed in one session.
3. Screening, confirmation and extra seed boundaries record CPU RAM and make sure the model and data objects are actually disabled.
4. The medium resume keeps only one verified latest file without automatically downloading several.
5. A new work that cannot be completed with the remaining time does not start.
6. Part results stopped before Decision are excluded from performance comparison and submitted packaging.

The number of candidates to experiment at a time is reduced; instead, the risk of no judgment remaining after nine hours is reduced, and you can stop in the middle and see from which stage you will start again.

## Tested and untested.

Verified is running code 47 matching, running time `33,677.4초`, OOF 53/63 completed, last state `extra_seeds` Memory deficiency ends and the subsequent phase is not executed.

What is not verified is the final performance of E3, the optimum gate, the full learning results and line independence. Therefore, we do not express the E3 as better or worse than the existing E2.

## What I have done to Codex and what I have reviewed.

Codex supported the E3 campaign code, resume and handoff structure, log analysis and failure evidence creation. The full Kaggle run and file recovery was done directly by me.

I chose to run E3 within the remaining GPU time, and delivered the Kaggle's end message and the downloaded files to Codex. 47 source contrast and state file analysis were verified as the Codex tool and I did not independently re-calculate. In the conversation I decided to leave it as a running failure without fixing performance with some figures. From the next experiment the judgment that the model idea as well as the resource budget should be placed in the pre-execution approval criteria came from this experience.

## Viewing the code again.

| Data | See it again. |
| --- | --- |
| [E3 failure evidence](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/reports/evidence/failure_regime_e3_20260902.json) | Runtime, number of tasks, failure classification and prohibited claims |
| [The Experimental Registry](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/reports/experiment_registry.json) | `failed`, `runtime`, `repeat_policy=blocked` Recorded |
| [Experimental officer.](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/reports/EXPERIMENT_LEDGER.md) | Difference between E3 and previous experiments |
| [The E3 code.](https://github.com/yh4752/lg-aimers-9th-competition/tree/main/experiments/failure_regime_e3) | Stage and rescue. |
| [Testing of E3 output](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/tests/test_failure_regime_e3_artifacts.py) | Resume, review and handoff integrity test |

## Questions to be explained in the interview.

1. Why did E3 not be classified as a performance failure, but as a running failure?
2. What predictions can you have if you choose a candidate with only 53 OOF results?
3. Why do I need to budget up to CPU RAM separately when using GPU 2?
4. How do you estimate the time and memory of the entire campaign with a pilot task?
5. How do you change the cost of recovery and storage if you keep only one latest resume?
6. What are the resource conditions that users must approve directly in the long-term execution code created by AI?
